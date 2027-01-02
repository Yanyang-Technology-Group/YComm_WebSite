import { and, eq, sql } from 'drizzle-orm';
import { schema, type Db } from '@ycomm/db';
import { errors } from '@ycomm/kernel';
import { releaseDeletedIdentity, releaseIdentityIfDeletionDone } from './account-deletion';
import type { UserRecord } from './types';

export interface OAuthProfile {
  provider: 'github' | 'google' | 'microsoft';
  providerAccountId: string;
  username: string;
  /** Resolve the verified provider email only if the account is not already linked. */
  email: string | null | (() => Promise<string | null>);
  displayName: string | null;
  avatarUrl: string | null;
}

/**
 * OAuth 登录的 find-or-create：
 * 1) 该 provider 账号已关联 → 直接返回其用户；
 * 2) 邮箱匹配到既有账号 → 关联上去；
 * 3) 否则新建用户（OAuth 视为已验证，state=active）。
 *
 * 已注销的账号按「不存在」处理：释放它占用的用户名/邮箱并断开 OAuth 关联，
 * 这样用户注销之后还能用同一个 GitHub 账号重新注册。
 */
export async function findOrCreateOAuthUser(db: Db, profile: OAuthProfile): Promise<UserRecord> {
  const linked = await db
    .select({ user_id: schema.oauthAccounts.user_id })
    .from(schema.oauthAccounts)
    .where(
      and(
        eq(schema.oauthAccounts.provider, profile.provider),
        eq(schema.oauthAccounts.provider_account_id, profile.providerAccountId),
      ),
    )
    .limit(1);

  let staleLinkUserId: string | null = null;
  if (linked[0]) {
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, linked[0].user_id)).limit(1);
    if (user && !(await releaseIdentityIfDeletionDone(db, user))) return user;
    if (user) staleLinkUserId = user.id;
  }

  let user: UserRecord | null = null;
  const providerEmail = typeof profile.email === 'function' ? await profile.email() : profile.email;
  if (providerEmail) {
    const email = providerEmail.toLowerCase();
    const [byEmail] = await db
      .select()
      .from(schema.users)
      .where(eq(sql`lower(${schema.users.email})`, email))
      .limit(1);
    if (byEmail && !(await releaseIdentityIfDeletionDone(db, byEmail))) {
      user = byEmail;
    }
  }

  if (staleLinkUserId) {
    await releaseDeletedIdentity(db, staleLinkUserId);
    // 断开指向已注销账号的关联，否则每次登录都会再建一个新号。
    await db
      .delete(schema.oauthAccounts)
      .where(
        and(
          eq(schema.oauthAccounts.provider, profile.provider),
          eq(schema.oauthAccounts.provider_account_id, profile.providerAccountId),
          eq(schema.oauthAccounts.user_id, staleLinkUserId),
        ),
      );
  }

  if (!user) {
    // New accounts must go through the explicit registration form, which
    // records terms acceptance and collects birth/guardian consent details.
    throw errors.validation({
      reason: 'oauth_registration_required',
      issues: [{ path: 'oauth', message: '请先通过邮箱完成注册，再绑定第三方登录' }],
    });
  }

  await db
    .insert(schema.oauthAccounts)
    .values({
      provider: profile.provider,
      provider_account_id: profile.providerAccountId,
      user_id: user.id,
    })
    .onConflictDoNothing();

  return user;
}

/**
 * 把第三方账号绑定到当前登录用户（控制台「绑定 GitHub」）。
 * - 该 provider 账号已经绑给本人 → 幂等成功；
 * - 已经绑给别人的**有效**账号 → 冲突；
 * - 绑给的账号已注销（或那行用户数据已经不在了）→ 让位：释放旧关联再绑到当前账号。
 *   历史数据里注销时没断开关联的账号，会让同一个 GitHub 永远绑不上新账号。
 * - 绑给的账号还在注销冷静期内 → 仍是冲突：冷静期内登录可以复活，它还占着这个 GitHub。
 */
export async function linkOAuthAccount(
  db: Db,
  userId: string,
  provider: string,
  providerAccountId: string,
): Promise<void> {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || user.state === 'deleted') throw errors.notFound('用户不存在');

  const links = await db
    .select({ id: schema.oauthAccounts.id, user_id: schema.oauthAccounts.user_id })
    .from(schema.oauthAccounts)
    .where(
      and(
        eq(schema.oauthAccounts.provider, provider),
        eq(schema.oauthAccounts.provider_account_id, providerAccountId),
      ),
    )
    .limit(1);
  const link = links[0];
  if (link && link.user_id !== userId) {
    const [holder] = await db.select().from(schema.users).where(eq(schema.users.id, link.user_id)).limit(1);
    // 用户行没了（脏数据）也算注销完成，直接释放；否则按注销进度判断。
    const released = holder ? await releaseIdentityIfDeletionDone(db, holder) : true;
    if (!released) {
      throw errors.conflict(
        holder?.state === 'deleting'
          ? '这个第三方账号绑定在一个正在注销冷静期的账号上：冷静期结束，或原账号重新登录取消注销后，才能绑到别的账号'
          : '这个第三方账号已经绑定到其他用户了',
        { field: 'providerAccountId' },
      );
    }
    await db.delete(schema.oauthAccounts).where(eq(schema.oauthAccounts.id, link.id));
  }

  const [inserted] = await db
    .insert(schema.oauthAccounts)
    .values({ provider, provider_account_id: providerAccountId, user_id: userId })
    .onConflictDoNothing()
    .returning({ id: schema.oauthAccounts.id });
  if (inserted) return;

  // Ignore only an identical link, not a different account on the same provider.
  const [existing] = await db.select({ providerAccountId: schema.oauthAccounts.provider_account_id })
    .from(schema.oauthAccounts)
    .where(and(eq(schema.oauthAccounts.provider, provider), eq(schema.oauthAccounts.user_id, userId)))
    .limit(1);
  if (existing?.providerAccountId !== providerAccountId) {
    throw errors.conflict('该登录来源已有其他绑定，请先解绑后重试', { reason: 'oauth_link_conflict' });
  }
}

/** 某用户绑定过的第三方登录来源（provider 名列表）。 */
export async function listOAuthProviders(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select({ provider: schema.oauthAccounts.provider })
    .from(schema.oauthAccounts)
    .where(eq(schema.oauthAccounts.user_id, userId));
  return rows.map((row) => row.provider);
}

/**
 * 解绑第三方登录（如 GitHub）。
 *
 * 护栏：没设置过密码的账号不能解绑 —— 该用户平时只靠 GitHub 登录，
 * 解绑后就再也没有任何登录方式。先在「账号安全」创建密码再解绑。
 * 没绑过 = 幂等成功。
 */
export async function unlinkOAuthAccount(db: Db, userId: string, provider: string): Promise<void> {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user || user.state === 'deleted') throw errors.notFound('用户不存在');

  const links = await db
    .select({ id: schema.oauthAccounts.id })
    .from(schema.oauthAccounts)
    .where(and(eq(schema.oauthAccounts.user_id, userId), eq(schema.oauthAccounts.provider, provider)))
    .limit(1);
  const link = links[0];
  if (!link) return; // 没绑过

  if (!user.password_hash) {
    throw errors.forbidden('解绑前请先在「账号安全」创建密码，否则你将没有任何登录方式');
  }
  await db.delete(schema.oauthAccounts).where(eq(schema.oauthAccounts.id, link.id));
}
