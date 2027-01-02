import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { eq, inArray } from 'drizzle-orm';
import { getDb, schema, type Db } from '@ycomm/db';
import { errors } from '@ycomm/kernel';
import { CARD_VISIBILITIES, PERMISSION, parseAccessPolicy } from '@ycomm/config';
import { assertPermission } from '@ycomm/access';
import {
  adminCreateInviteCode,
  assignBadge,
  banUser,
  createApiKey,
  createBadge,
  deleteAccountNow,
  deleteBadge,
  deleteInviteCode,
  listApiKeys,
  listBadges,
  listInviteCodes,
  listOAuthConfigurationViews,
  oauthConfigProviders,
  saveOAuthConfiguration,
  listRuntimeSettings,
  listUserBadges,
  listUsers,
  muteUser,
  resetUserPassword,
  revokeApiKey,
  revokeBadge,
  setRuntimeSetting,
  setUserRole,
  toPublicUser,
  unbanUser,
  unbindInviteCode,
  unmuteUser,
  updateInviteCodeMaxUses,
  type UserRecord,
} from '@ycomm/identity';
import { listAuditLogs, logAudit } from '@ycomm/audit';
import { decide, listQueued } from '@ycomm/moderation';
import { createNotification } from '@ycomm/notify';
import { createCard, deleteCard, insertCardBefore, listAllCards, listAllResources, moveCard, reviewCard, updateCard, type CardRow } from '@ycomm/downloads';
import {
  archiveBoard,
  createBoard,
  listAllBoards,
  restoreBoard,
  updateBoard,
  type BoardView,
} from '@ycomm/forum';
import type { AppVariables } from '../context';
import { sessionAuth, clientIp } from '../middleware/session';
import { requirePermission } from '../middleware/permission';
import { captchaTokenFields, captchaTokenOf, verifyCaptcha } from '../middleware/captcha';
import { parseBody } from './forum';
import { mailRoutes } from './mail';

const roleSchema = z.object({ role: z.enum(['member', 'admin', 'owner']) });
const banSchema = z.object({
  reason: z.string().max(300).optional(),
  /** null / 缺省 = 永久封禁。 */
  until: z.string().datetime().nullable().optional(),
});
const muteSchema = z.object({
  /** null / 缺省 = 永久禁言。 */
  until: z.string().datetime().nullable().optional(),
  reason: z.string().max(300).optional(),
});
const settingSchema = z.object({
  key: z.string().min(1).max(64),
  value: z.unknown(),
});
const decideSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().max(500).optional(),
});

const inviteCreateSchema = z.object({
  name: z.string().min(1).max(60),
  code: z.string().max(10).optional(),
  maxUses: z.number().int().min(1).max(1000).optional(),
});

const boardCreateSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/, 'slug 仅限小写字母/数字/连字符'),
  name: z.string().min(2).max(60),
  description: z.string().max(500).default(''),
  sortOrder: z.number().int().optional(),
  visibility: z.enum(['public', 'login', 'invite']).default('public'),
  /** 谁可以发主题/帖子：all=所有人 / staff=仅管理员与站长。 */
  postingPolicy: z.enum(['all', 'staff']).default('all'),
});

const boardUpdateSchema = z.object({
  name: z.string().min(2).max(60).optional(),
  description: z.string().max(500).optional(),
  sortOrder: z.number().int().optional(),
  visibility: z.enum(['public', 'login', 'invite']).optional(),
  postingPolicy: z.enum(['all', 'staff']).optional(),
});

const cardCreateSchema = z.object({
  parentId: z.string().nullable().optional(),
  /** 非空时：把新卡插到这张卡片前面（同层后面的卡片 position 自动 +1 后移）。 */
  insertBeforeId: z.string().optional(),
  title: z.string().min(1).max(80),
  subtitle: z.string().max(200).optional(),
  subtitleUrl: z.string().max(2000).nullable().optional(),
  kind: z.enum(['container', 'redirect', 'resources']).default('container'),
  redirectUrl: z.string().max(2000).nullable().optional(),
  redirectProxy: z.boolean().default(true),
  oneTimeLinkEnabled: z.boolean().default(false),
  w: z.number().int().min(1).max(6).optional(),
  h: z.number().int().min(1).max(6).optional(),
  visibility: z.enum(CARD_VISIBILITIES).default('public'),
  position: z.number().int().optional(),
});

const cardUpdateSchema = z.object({
  parentId: z.string().nullable().optional(),
  title: z.string().min(1).max(80).optional(),
  subtitle: z.string().max(200).optional(),
  subtitleUrl: z.string().max(2000).nullable().optional(),
  kind: z.enum(['container', 'redirect', 'resources']).optional(),
  redirectUrl: z.string().max(2000).nullable().optional(),
  redirectProxy: z.boolean().optional(),
  oneTimeLinkEnabled: z.boolean().optional(),
  w: z.number().int().min(1).max(6).optional(),
  h: z.number().int().min(1).max(6).optional(),
  visibility: z.enum(CARD_VISIBILITIES).optional(),
  position: z.number().int().optional(),
});

const cardReviewSchema = z.object({
  decision: z.enum(['approve', 'reject']),
});

const cardMoveSchema = z.object({
  direction: z.enum(['up', 'down']),
});

const badgeSchema = z.object({
  name: z.string().min(1).max(20),
  colorFrom: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  colorTo: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

const inviteUpdateSchema = z.object({
  maxUses: z.number().int().min(1).max(100_000),
});

const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** 只读密钥：只允许 GET 类接口。 */
  readOnly: z.boolean().optional(),
  /** 有效期（天）；不传或 0 = 永不过期。 */
  expiresInDays: z.number().int().min(0).max(3650).optional(),
});

const captchaBodySchema = z.object({ ...captchaTokenFields });

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(200),
  ...captchaTokenFields,
});

const adminUser = (user: UserRecord) => ({
  ...toPublicUser(user),
  email: user.email,
  postCount: user.post_count,
  likeReceivedCount: user.like_received_count,
  createdAt: user.created_at,
  // 封禁/禁言到期时间（null = 永久或未生效），前端据此显示剩余时间。
  mutedUntil: user.muted_until,
  bannedUntil: user.banned_until,
  muteReason: user.mute_reason,
  banReason: user.ban_reason,
});

/**
 * 用户详情扩展字段（不用每次同步查，批量一次取完）：
 * - githubUsername  Legacy field: the community username when GitHub is linked
 * - googleLinked / microsoftLinked  Third-party binding status
 * - lastLoginAt      最后登录时间（users.last_seen_at）
 * - inviteCodeUsed   使用的注册码
 */
async function enrichUserDetails(
  db: Db,
  users: UserRecord[],
): Promise<Array<ReturnType<typeof adminUser> & {
  githubUsername: string | null;
  googleLinked: boolean;
  microsoftLinked: boolean;
  lastLoginAt: string | null;
  inviteCodeUsed: string | null;
}>> {
  if (users.length === 0) return [];
  const ids = users.map((user) => user.id);

  const oauthRows = await db
    .select({ userId: schema.oauthAccounts.user_id, provider: schema.oauthAccounts.provider })
    .from(schema.oauthAccounts)
    .where(inArray(schema.oauthAccounts.user_id, ids));
  const providersByUser = new Map<string, Set<string>>();
  for (const { userId, provider } of oauthRows) {
    const providers = providersByUser.get(userId) ?? new Set<string>();
    providers.add(provider);
    providersByUser.set(userId, providers);
  }

  const inviteRows = await db
    .select({ userId: schema.inviteCodeUses.user_id, code: schema.inviteCodes.code })
    .from(schema.inviteCodeUses)
    .innerJoin(schema.inviteCodes, eq(schema.inviteCodeUses.invite_code_id, schema.inviteCodes.id))
    .where(inArray(schema.inviteCodeUses.user_id, ids));
  const inviteByUser = new Map(inviteRows.map((row) => [row.userId, row.code]));

  return users.map((user) => {
    const providers = providersByUser.get(user.id);
    return {
      ...adminUser(user),
      githubUsername: providers?.has('github') ? user.username : null,
      googleLinked: providers?.has('google') ?? false,
      microsoftLinked: providers?.has('microsoft') ?? false,
      lastLoginAt: user.last_seen_at ? user.last_seen_at.toISOString() : null,
      inviteCodeUsed: inviteByUser.get(user.id) ?? null,
    };
  });
}

/** The moderation decision permission depends on what is being decided. */
function permissionForTarget(targetType: string): (typeof PERMISSION)[keyof typeof PERMISSION] {
  if (targetType === 'download_resource') return PERMISSION.DOWNLOAD_RESOURCE_AUDIT;
  if (targetType === 'download_link') return PERMISSION.DOWNLOAD_RESOURCE_DELETE_ANY;
  return PERMISSION.FORUM_CONTENT_AUDIT;
}

/**
 * 统一的管理动作审计：谁（用户名会由日志查询关联出来）、从哪个 IP、做了什么、
 * 对象是谁，全都落 `audit_logs`。管理员在「操作日志」页面能看到完整流水。
 */
async function auditAdmin(
  db: Db,
  c: Context<{ Variables: AppVariables }>,
  entry: {
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  const auth = c.get('auth');
  if (!auth) return;
  await logAudit(db, {
    actorId: auth.userId,
    actorIp: clientIp(c),
    action: entry.action,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    meta: entry.meta ?? {},
  });
}

export function adminRoutes(): Hono<{ Variables: AppVariables }> {
  const router = new Hono<{ Variables: AppVariables }>();
  router.use('*', sessionAuth);
  router.route('/mail', mailRoutes());

  router.get('/users', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const result = await listUsers(handle.db, {
      viewerRole: auth.subject.role,
      q: c.req.query('q') ?? undefined,
      offset: Number.parseInt(c.req.query('offset') ?? '0', 10) || 0,
      limit: Math.min(Number.parseInt(c.req.query('limit') ?? '20', 10) || 20, 100),
    });
    const users = await enrichUserDetails(handle.db, result.users);
    return c.json({ ok: true, data: { users, total: result.total } });
  });

  router.get('/users/:userId', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const [user] = await handle.db.select().from(schema.users)
      .where(eq(schema.users.id, c.req.param('userId')!)).limit(1);
    if (!user || user.state === 'deleted') throw errors.notFound('用户不存在');
    if (auth.subject.role !== 'owner' && user.role !== 'member') {
      throw errors.forbidden('无权查看该账号');
    }
    const [detail] = await enrichUserDetails(handle.db, [user]);
    return c.json({ ok: true, data: { user: { ...detail, birthDate: user.birth_date } } });
  });

  // Apply the same account visibility to direct per-user management requests.
  router.use('/users/:userId/*', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c, next) => {
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    if (auth.subject.role !== 'owner') {
      const handle = await getDb();
      const [target] = await handle.db.select({ role: schema.users.role }).from(schema.users)
        .where(eq(schema.users.id, c.req.param('userId')!)).limit(1);
      if (!target) throw errors.notFound('用户不存在');
      if (target.role !== 'member') throw errors.forbidden('无权查看或管理该账号');
    }
    await next();
  });

  router.patch('/users/:userId/role', requirePermission(PERMISSION.USER_ROLE_ASSIGN), async (c) => {
    const body = await parseBody(c, roleSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const updated = await setUserRole(handle.db, { id: auth.userId, role: auth.subject.role }, c.req.param('userId'), body.role);
    return c.json({ ok: true, data: { user: adminUser(updated) } });
  });

  router.post('/users/:userId/ban', requirePermission(PERMISSION.USER_BAN), async (c) => {
    const body = await parseBody(c, banSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const updated = await banUser(
      handle.db,
      { id: auth.userId, role: auth.subject.role },
      c.req.param('userId'),
      { reason: body.reason, until: body.until ? new Date(body.until) : null },
    );
    // 处罚通知（淡橙）：被封禁的用户也还能看通知（登录态仍有效）。
    await createNotification(handle.db, {
      userId: updated.id,
      kind: 'admin.sanction',
      title: '你的账号已被封禁',
      body: [
        body.reason ? `原因：${body.reason}` : '',
        body.until ? `至 ${new Date(body.until).toLocaleString('zh-CN')}` : '封禁解除前无法使用账号',
      ]
        .filter(Boolean)
        .join('｜'),
      isAdmin: true,
      linkUrl: `/users/${encodeURIComponent(updated.username)}`,
    });
    return c.json({ ok: true, data: { user: adminUser(updated) } });
  });

  router.post('/users/:userId/unban', requirePermission(PERMISSION.USER_BAN), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const updated = await unbanUser(handle.db, { id: auth.userId, role: auth.subject.role }, c.req.param('userId'));
    return c.json({ ok: true, data: { user: adminUser(updated) } });
  });

  router.post('/users/:userId/mute', requirePermission(PERMISSION.USER_MUTE), async (c) => {
    const body = await parseBody(c, muteSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const updated = await muteUser(
      handle.db,
      { id: auth.userId, role: auth.subject.role },
      c.req.param('userId'),
      { until: body.until ? new Date(body.until) : null, reason: body.reason },
    );
    await createNotification(handle.db, {
      userId: updated.id,
      kind: 'admin.sanction',
      title: '你的账号已被禁言',
      body: [
        body.reason ? `原因：${body.reason}` : '',
        body.until ? `至 ${new Date(body.until).toLocaleString('zh-CN')}` : '解除前无法发言',
      ]
        .filter(Boolean)
        .join('｜'),
      isAdmin: true,
      linkUrl: `/users/${encodeURIComponent(updated.username)}`,
    });
    return c.json({ ok: true, data: { user: adminUser(updated) } });
  });

  router.post('/users/:userId/unmute', requirePermission(PERMISSION.USER_MUTE), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const updated = await unmuteUser(handle.db, { id: auth.userId, role: auth.subject.role }, c.req.param('userId'));
    return c.json({ ok: true, data: { user: adminUser(updated) } });
  });

  /** 站长直接注销任意账号：立即生效，无 3 天冷静期；同样要求人机验证。 */
  router.post('/users/:userId/delete', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const body = await parseBody(c, captchaBodySchema);
    await verifyCaptcha(captchaTokenOf(body));
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    if (auth.subject.role !== 'owner') throw errors.forbidden('仅站长可注销账号');
    const targetId = c.req.param('userId');
    await deleteAccountNow(handle.db, targetId);
    await logAudit(handle.db, {
      actorId: auth.userId,
      actorIp: clientIp(c),
      action: 'admin.user.deleted',
      targetType: 'user',
      targetId,
      meta: { via: 'owner', immediate: true },
    });
    return c.json({ ok: true, data: null });
  });

  /** 站长更改任意用户密码（仅 owner）：需人机验证；改完该用户全部会话失效。 */
  router.post('/users/:userId/reset-password', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const body = await parseBody(c, resetPasswordSchema);
    await verifyCaptcha(captchaTokenOf(body));
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const updated = await resetUserPassword(
      handle.db,
      { id: auth.userId, role: auth.subject.role },
      c.req.param('userId'),
      body.newPassword,
    );
    return c.json({ ok: true, data: { user: adminUser(updated) } });
  });

  // ---- 徽章系统（定义 + 分配） --------------------------------------
  router.get('/badges', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const badges = await listBadges(handle.db);
    return c.json({ ok: true, data: { badges } });
  });

  router.post('/badges', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const body = await parseBody(c, badgeSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const badge = await createBadge(
      handle.db,
      { name: body.name, colorFrom: body.colorFrom, colorTo: body.colorTo },
      auth.userId,
    );
    await logAudit(handle.db, {
      actorId: auth.userId,
      actorIp: clientIp(c),
      action: 'admin.badge.created',
      targetType: 'badge',
      targetId: badge.id,
      meta: { name: badge.name },
    });
    return c.json({ ok: true, data: { badge } }, 201);
  });

  router.delete('/badges/:badgeId', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    await deleteBadge(handle.db, c.req.param('badgeId'));
    await logAudit(handle.db, {
      actorId: auth.userId,
      actorIp: clientIp(c),
      action: 'admin.badge.deleted',
      targetType: 'badge',
      targetId: c.req.param('badgeId'),
    });
    return c.json({ ok: true, data: null });
  });

  /** 某个用户挂着的徽章（管理面板/主页详情用）。 */
  router.get('/users/:userId/badges', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const badges = await listUserBadges(handle.db, c.req.param('userId'));
    return c.json({ ok: true, data: { badges } });
  });

  router.post('/users/:userId/badges/:badgeId', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    await assignBadge(handle.db, c.req.param('userId'), c.req.param('badgeId'), auth.userId);
    const badges = await listUserBadges(handle.db, c.req.param('userId'));
    return c.json({ ok: true, data: { badges } });
  });

  router.delete('/users/:userId/badges/:badgeId', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    await revokeBadge(handle.db, c.req.param('userId'), c.req.param('badgeId'));
    const badges = await listUserBadges(handle.db, c.req.param('userId'));
    return c.json({ ok: true, data: { badges } });
  });

  const oauthProvider = z.enum(oauthConfigProviders);
  const oauthCredentials = z.object({
    clientId: z.string().trim().min(1).max(512),
    clientSecret: z.string().trim().max(4096).optional(),
  });
  router.get('/settings/oauth', requirePermission(PERMISSION.SITE_CONFIG_EDIT), async (c) => {
    if (c.get('auth')?.subject.role !== 'owner') throw errors.forbidden();
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, data: { providers: await listOAuthConfigurationViews((await getDb()).db) } });
  });
  router.put('/settings/oauth/:provider', requirePermission(PERMISSION.SITE_CONFIG_EDIT), async (c) => {
    const auth = c.get('auth');
    if (auth?.subject.role !== 'owner') throw errors.forbidden();
    const provider = oauthProvider.safeParse(c.req.param('provider'));
    if (!provider.success) throw errors.notFound();
    const input = await parseBody(c, oauthCredentials);
    const { db } = await getDb();
    await saveOAuthConfiguration(db, auth.userId, provider.data, input);
    await auditAdmin(db, c, { action: 'admin.oauth.settings.updated', targetType: 'oauth_configuration', meta: { provider: provider.data } });
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, data: { providers: await listOAuthConfigurationViews(db) } });
  });

  router.get('/settings', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const settings = await listRuntimeSettings(handle.db);
    return c.json({ ok: true, data: { settings } });
  });

  router.patch('/settings', requirePermission(PERMISSION.SITE_CONFIG_EDIT), async (c) => {
    const body = await parseBody(c, settingSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    await setRuntimeSetting(handle.db, { id: auth.userId, role: auth.subject.role }, body.key, body.value);
    return c.json({ ok: true, data: null });
  });

  router.get('/moderation', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const items = await listQueued(handle.db, {
      offset: Number.parseInt(c.req.query('offset') ?? '0', 10) || 0,
      limit: Math.min(Number.parseInt(c.req.query('limit') ?? '50', 10) || 50, 100),
    });
    return c.json({ ok: true, data: { items } });
  });

  router.post('/moderation/:itemId/decide', async (c) => {
    const body = await parseBody(c, decideSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const items = await listQueued(handle.db, {});
    const item = items.find((entry) => entry.id === c.req.param('itemId'));
    if (!item) throw errors.notFound('审核项不存在');
    assertPermission(auth.subject, permissionForTarget(item.target_type));
    await decide(handle.db, item.id, { decision: body.decision, by: auth.userId, note: body.note });
    await auditAdmin(handle.db, c, {
      action: `moderation.${body.decision}`,
      targetType: item.target_type,
      targetId: item.target_id,
      meta: { itemId: item.id, note: body.note ?? null, reason: item.reason ?? null },
    });
    return c.json({ ok: true, data: null });
  });

  router.get('/resources', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const result = await listAllResources(handle.db, {
      status: c.req.query('status') as never,
      offset: Number.parseInt(c.req.query('offset') ?? '0', 10) || 0,
      limit: Math.min(Number.parseInt(c.req.query('limit') ?? '50', 10) || 50, 200),
    });
    const resources = result.resources.map((resource) => ({
      id: resource.id,
      categoryId: resource.category_id,
      authorId: resource.author_id,
      title: resource.title,
      versionLabel: resource.version_label,
      sourceType: resource.source_type,
      status: resource.status,
      downloadCount: resource.download_count,
      createdAt: resource.created_at,
    }));
    return c.json({ ok: true, data: { resources, total: result.total } });
  });

  router.get('/audit', requirePermission(PERMISSION.SYSTEM_AUDITLOG_VIEW), async (c) => {
    const handle = await getDb();
    const actionPrefix = c.req.query('action') ?? undefined;
    const result = await listAuditLogs(handle.db, {
      actionPrefix,
      offset: Number.parseInt(c.req.query('offset') ?? '0', 10) || 0,
      limit: Math.min(Number.parseInt(c.req.query('limit') ?? '50', 10) || 50, 200),
    });
    return c.json({ ok: true, data: { entries: result.entries, total: result.total } });
  });

  // ---- 注册码管理（管理员可创建/查看/删除） ---------------------------
  router.get('/invites', requirePermission(PERMISSION.INVITE_CREATE), async (c) => {
    const handle = await getDb();
    const inviteCodes = await listInviteCodes(handle.db);
    return c.json({ ok: true, data: { inviteCodes } });
  });

  router.post('/invites', requirePermission(PERMISSION.INVITE_CREATE), async (c) => {
    const body = await parseBody(c, inviteCreateSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const row = await adminCreateInviteCode(handle.db, {
      name: body.name,
      code: body.code,
      maxUses: body.maxUses,
      createdBy: auth.userId,
    });
    await auditAdmin(handle.db, c, {
      action: 'admin.invite.created',
      targetType: 'invite_code',
      targetId: row.id,
      meta: { code: row.code, name: body.name, maxUses: row.maxUses },
    });
    return c.json({ ok: true, data: { inviteCode: row } }, 201);
  });

  router.delete('/invites/:inviteId', requirePermission(PERMISSION.INVITE_CREATE), async (c) => {
    const handle = await getDb();
    const inviteId = c.req.param('inviteId');
    await deleteInviteCode(handle.db, inviteId);
    await auditAdmin(handle.db, c, {
      action: 'admin.invite.deleted',
      targetType: 'invite_code',
      targetId: inviteId,
    });
    return c.json({ ok: true, data: null });
  });

  /** 修改注册码可绑定的账号数（管理员可改，不能小于已绑定数）。 */
  router.patch('/invites/:inviteId', requirePermission(PERMISSION.INVITE_CREATE), async (c) => {
    const body = await parseBody(c, inviteUpdateSchema);
    const handle = await getDb();
    const inviteId = c.req.param('inviteId');
    const updated = await updateInviteCodeMaxUses(handle.db, inviteId, body.maxUses);
    await auditAdmin(handle.db, c, {
      action: 'admin.invite.updated',
      targetType: 'invite_code',
      targetId: inviteId,
      meta: { code: updated.code, maxUses: updated.maxUses },
    });
    return c.json({ ok: true, data: { inviteCode: updated } });
  });

  /** 解绑某个用户绑定的注册码：删掉绑定并把名额还给注册码。 */
  router.delete('/users/:userId/invite-binding', requirePermission(PERMISSION.INVITE_CREATE), async (c) => {
    const handle = await getDb();
    const userId = c.req.param('userId');
    const result = await unbindInviteCode(handle.db, userId);
    await auditAdmin(handle.db, c, {
      action: 'admin.invite.unbound',
      targetType: 'user',
      targetId: userId,
      meta: { code: result.code },
    });
    return c.json({ ok: true, data: { code: result.code } });
  });

  // ---- 开放 API 密钥（仅站长） ---------------------------------------
  router.get('/api-keys', requirePermission(PERMISSION.API_KEY_MANAGE), async (c) => {
    const handle = await getDb();
    const keys = await listApiKeys(handle.db);
    return c.json({ ok: true, data: { keys } });
  });

  /** 创建密钥：明文 key 只在这次响应里返回，之后无法再取。 */
  router.post('/api-keys', requirePermission(PERMISSION.API_KEY_MANAGE), async (c) => {
    const body = await parseBody(c, apiKeyCreateSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const created = await createApiKey(handle.db, { id: auth.userId, role: auth.subject.role }, {
      name: body.name,
      readOnly: body.readOnly,
      expiresInDays: body.expiresInDays ?? null,
    });
    await auditAdmin(handle.db, c, {
      action: 'admin.api_key.created',
      targetType: 'api_key',
      targetId: created.id,
      meta: { name: created.name, prefix: created.prefix, readOnly: created.readOnly, expiresAt: created.expiresAt },
    });
    return c.json({ ok: true, data: { apiKey: created } }, 201);
  });

  /** 撤销密钥（立即失效）。 */
  router.delete('/api-keys/:keyId', requirePermission(PERMISSION.API_KEY_MANAGE), async (c) => {
    const handle = await getDb();
    const keyId = c.req.param('keyId');
    await revokeApiKey(handle.db, keyId);
    await auditAdmin(handle.db, c, {
      action: 'admin.api_key.revoked',
      targetType: 'api_key',
      targetId: keyId,
    });
    return c.json({ ok: true, data: null });
  });

  /** 使用了某个注册码的用户列表（注册码列表点「已用/上限」弹窗看）。 */
  router.get('/invites/:inviteId/uses', requirePermission(PERMISSION.INVITE_CREATE), async (c) => {
    const handle = await getDb();
    const rows = await handle.db
      .select({
        userId: schema.users.id,
        username: schema.users.username,
        displayName: schema.users.display_name,
        avatarPath: schema.users.avatar_path,
        role: schema.users.role,
        state: schema.users.state,
        usedAt: schema.inviteCodeUses.used_at,
      })
      .from(schema.inviteCodeUses)
      .innerJoin(schema.users, eq(schema.inviteCodeUses.user_id, schema.users.id))
      .where(eq(schema.inviteCodeUses.invite_code_id, c.req.param('inviteId')))
      .orderBy(schema.inviteCodeUses.used_at);
    const userList = rows.map((row) => ({
      userId: row.userId,
      username: row.username,
      displayName: row.displayName,
      avatarPath: row.avatarPath,
      role: row.role,
      state: row.state,
      usedAt: row.usedAt?.toISOString() ?? null,
    }));
    return c.json({ ok: true, data: { users: userList } });
  });

  // ---- 下载区卡片门户（管理员增删改） ---------------------------------
  router.get('/cards', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const cards = await listAllCards(handle.db);
    return c.json({ ok: true, data: { cards: cards.map(adminCard) } });
  });

  router.post('/cards', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const body = await parseBody(c, cardCreateSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    if (body.insertBeforeId && auth.subject.role !== 'owner') throw errors.forbidden('只有站长可以指定插入位置');
    const card = body.insertBeforeId
      ? await insertCardBefore(
          handle.db,
          body.insertBeforeId,
          {
            title: body.title,
            subtitle: body.subtitle,
            subtitleUrl: body.subtitleUrl,
            kind: body.kind,
            redirectUrl: body.redirectUrl,
            redirectProxy: body.redirectProxy,
            oneTimeLinkEnabled: body.oneTimeLinkEnabled,
            w: body.w,
            h: body.h,
            visibility: body.visibility,
            createdById: auth.userId,
          },
          auth.subject.role,
        )
      : await createCard(
          handle.db,
          {
            parentId: body.parentId ?? null,
            title: body.title,
            subtitle: body.subtitle,
            subtitleUrl: body.subtitleUrl,
            kind: body.kind,
            redirectUrl: body.redirectUrl,
            redirectProxy: body.redirectProxy,
            oneTimeLinkEnabled: body.oneTimeLinkEnabled,
            w: body.w,
            h: body.h,
            visibility: body.visibility,
            position: body.position,
            createdById: auth.userId,
          },
          auth.subject.role,
        );
    await auditAdmin(handle.db, c, {
      action: 'admin.card.created',
      targetType: 'download_card',
      targetId: card.id,
      meta: {
        title: card.title,
        kind: card.kind,
        parentId: card.parent_id,
        visibility: card.visibility,
        status: card.status,
      },
    });
    return c.json({ ok: true, data: { card: adminCard(card) } }, 201);
  });

  router.patch('/cards/:cardId', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const body = await parseBody(c, cardUpdateSchema);
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    const cardId = c.req.param('cardId');
    if (auth.subject.role !== 'owner') {
      const card = await handle.db.transaction(async (tx) => {
        const [current] = await tx.select().from(schema.downloadCards).where(eq(schema.downloadCards.id, cardId)).for('update');
        if (!current) throw errors.notFound('卡片不存在');
        if (current.pending_edit) throw errors.conflict('这张卡片已有待审核修改');
        const [submitted] = await tx.update(schema.downloadCards).set({
          pending_edit: { patch: body, submittedBy: auth.userId, baseUpdatedAt: current.updated_at?.toISOString() ?? null },
        }).where(eq(schema.downloadCards.id, cardId)).returning();
        if (!submitted) throw errors.notFound('卡片不存在');
        return submitted;
      });
      await auditAdmin(handle.db, c, { action: 'admin.card.edit_submitted', targetType: 'download_card', targetId: cardId });
      return c.json({ ok: true, data: { card: adminCard(card), pendingReview: true } }, 202);
    }
    const card = await updateCard(handle.db, cardId, body);
    await auditAdmin(handle.db, c, {
      action: 'admin.card.updated',
      targetType: 'download_card',
      targetId: card.id,
      meta: { title: card.title, kind: card.kind, parentId: card.parent_id, visibility: card.visibility, ...body },
    });
    return c.json({ ok: true, data: { card: adminCard(card) } });
  });

  /** 只有站长能审核卡片：通过后才会对外可见。 */
  router.post('/cards/:cardId/review', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const auth = c.get('auth');
    if (!auth) throw errors.unauthenticated();
    if (auth.subject.role !== 'owner') throw errors.forbidden('只有站长可以审核下载卡片');
    const body = await parseBody(c, cardReviewSchema);
    const cardId = c.req.param('cardId');
    const { card, submitter } = await handle.db.transaction(async (tx) => {
      const [current] = await tx.select().from(schema.downloadCards).where(eq(schema.downloadCards.id, cardId)).for('update');
      if (!current) throw errors.notFound('卡片不存在');
      const pending = current.pending_edit;
      if (!pending) {
        if (current.status !== 'pending') throw errors.conflict('这张卡片没有待审核的申请');
        return { card: await reviewCard(tx as unknown as Db, cardId, body.decision), submitter: current.created_by };
      }
      let result = current;
      if (body.decision === 'approve') {
        if ((current.updated_at?.toISOString() ?? null) !== pending.baseUpdatedAt) {
          throw errors.conflict('提交后卡片已变更，请驳回旧申请并重新提交');
        }
        result = await updateCard(tx as unknown as Db, cardId, cardUpdateSchema.parse(pending.patch));
        if (result.status !== 'approved') result = await reviewCard(tx as unknown as Db, cardId, 'approve');
      }
      await tx.update(schema.downloadCards).set({ pending_edit: null }).where(eq(schema.downloadCards.id, cardId));
      return { card: { ...result, pending_edit: null }, submitter: pending.submittedBy };
    });
    await auditAdmin(handle.db, c, {
      action: body.decision === 'approve' ? 'admin.card.approved' : 'admin.card.rejected',
      targetType: 'download_card',
      targetId: cardId,
      meta: { title: card.title },
    });
    // 审核结果通知创建者（淡橙）。
    if (submitter && submitter !== auth.userId) {
      await createNotification(handle.db, {
        userId: submitter,
        kind: body.decision === 'approve' ? 'admin.card.approved' : 'admin.card.rejected',
        title:
          body.decision === 'approve'
            ? `你的下载卡片「${card.title}」已通过审核`
            : `你的下载卡片「${card.title}」被拒绝`,
        body: body.decision === 'approve' ? '现在已对外可见。' : '可在卡片编辑器中修改后重新提交。',
        isAdmin: true,
        cardId,
        linkUrl: `/downloads/card/${cardId}`,
      });
    }
    return c.json({ ok: true, data: { card: adminCard(card) } });
  });

  router.delete('/cards/:cardId', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    const handle = await getDb();
    const cardId = c.req.param('cardId');
    await deleteCard(handle.db, cardId);
    await auditAdmin(handle.db, c, {
      action: 'admin.card.deleted',
      targetType: 'download_card',
      targetId: cardId,
    });
    return c.json({ ok: true, data: null });
  });

  /** 卡片排序：上移/下移（同层内交换 position）。 */
  router.post('/cards/:cardId/move', requirePermission(PERMISSION.ADMIN_DASHBOARD_ACCESS), async (c) => {
    if (c.get('auth')?.subject.role !== 'owner') throw errors.forbidden('只有站长可以调整卡片位置');
    const body = await parseBody(c, cardMoveSchema);
    const handle = await getDb();
    const cardId = c.req.param('cardId');
    const moved = await moveCard(handle.db, cardId, body.direction);
    await auditAdmin(handle.db, c, {
      action: `admin.card.moved_${body.direction}`,
      targetType: 'download_card',
      targetId: cardId,
      meta: { title: moved.title, position: moved.position, parentId: moved.parent_id },
    });
    return c.json({ ok: true, data: { card: adminCard(moved) } });
  });

  // ---- 版块管理（新增 / 改名 / 排序 / 访问设置 / 归档删除） ------------
  router.get('/boards', requirePermission(PERMISSION.FORUM_BOARD_MANAGE), async (c) => {
    const handle = await getDb();
    const boards = await listAllBoards(handle.db);
    return c.json({ ok: true, data: { boards: boards.map(adminBoard) } });
  });

  router.post('/boards', requirePermission(PERMISSION.FORUM_BOARD_MANAGE), async (c) => {
    const body = await parseBody(c, boardCreateSchema);
    const handle = await getDb();
    const board = await createBoard(handle.db, {
      slug: body.slug,
      name: body.name,
      description: body.description,
      sortOrder: body.sortOrder,
      policy: parseAccessPolicy({ visibility: body.visibility }),
      postingPolicy: body.postingPolicy,
    });
    const view: BoardView = { ...board, policy: parseAccessPolicy(board.access_policy) };
    await auditAdmin(handle.db, c, {
      action: 'admin.board.created',
      targetType: 'board',
      targetId: board.id,
      meta: { slug: board.slug, name: board.name, visibility: body.visibility, postingPolicy: board.posting_policy },
    });
    return c.json({ ok: true, data: { board: adminBoard(view) } }, 201);
  });

  router.patch('/boards/:boardId', requirePermission(PERMISSION.FORUM_BOARD_MANAGE), async (c) => {
    const body = await parseBody(c, boardUpdateSchema);
    const handle = await getDb();
    const board = await updateBoard(handle.db, c.req.param('boardId'), {
      name: body.name,
      description: body.description,
      sortOrder: body.sortOrder,
      policy: body.visibility !== undefined ? parseAccessPolicy({ visibility: body.visibility }) : undefined,
      postingPolicy: body.postingPolicy,
    });
    const view: BoardView = { ...board, policy: parseAccessPolicy(board.access_policy) };
    await auditAdmin(handle.db, c, {
      action: 'admin.board.updated',
      targetType: 'board',
      targetId: board.id,
      meta: { slug: board.slug, ...body },
    });
    return c.json({ ok: true, data: { board: adminBoard(view) } });
  });

  /** 删除 = 软删除（归档）：主题与回帖数据保留，可随时恢复。 */
  router.delete('/boards/:boardId', requirePermission(PERMISSION.FORUM_BOARD_MANAGE), async (c) => {
    const handle = await getDb();
    const boardId = c.req.param('boardId');
    await archiveBoard(handle.db, boardId);
    await auditAdmin(handle.db, c, {
      action: 'admin.board.archived',
      targetType: 'board',
      targetId: boardId,
    });
    return c.json({ ok: true, data: null });
  });

  router.post('/boards/:boardId/restore', requirePermission(PERMISSION.FORUM_BOARD_MANAGE), async (c) => {
    const handle = await getDb();
    const boardId = c.req.param('boardId');
    await restoreBoard(handle.db, boardId);
    await auditAdmin(handle.db, c, {
      action: 'admin.board.restored',
      targetType: 'board',
      targetId: boardId,
    });
    return c.json({ ok: true, data: null });
  });

  return router;
}

function adminBoard(board: BoardView) {
  return {
    id: board.id,
    slug: board.slug,
    name: board.name,
    description: board.description,
    parentId: board.parent_id,
    sortOrder: board.sort_order,
    visibility: board.policy.visibility,
    minLevel: board.policy.minLevel,
    requireInvite: board.policy.requireInvite,
    postingPolicy: board.posting_policy,
    archivedAt: board.archived_at,
    createdAt: board.created_at,
  };
}

function adminCard(card: CardRow) {
  return {
    id: card.id,
    parentId: card.parent_id,
    title: card.title,
    subtitle: card.subtitle,
    subtitleUrl: card.subtitle_url,
    kind: card.kind,
    redirectUrl: card.redirect_url,
    redirectProxy: card.redirect_proxy,
    oneTimeLinkEnabled: card.one_time_link_enabled,
    w: card.w,
    h: card.h,
    visibility: card.visibility,
    position: card.position,
    status: card.status,
    createdAt: card.created_at.toISOString(),
    pendingEdit: card.pending_edit?.patch ?? null,
  };
}
