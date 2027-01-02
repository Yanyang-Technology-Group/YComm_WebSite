import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { getDb, type Db } from '@ycomm/db';
import { findSessionByToken, revokeSession, toPublicUser } from '@ycomm/identity';
import { errors, getEnv, siteUrl } from '@ycomm/kernel';
import type { AppVariables } from '../context';

type AccountContext = Context<{ Variables: AppVariables }>;
const slots = [0, 1, 2, 3] as const;
type Slot = typeof slots[number];
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'Lax', path: '/' } as const;
const savedCookie = (slot: Slot) => `__Host-ycomm_saved_session_${slot}`;
const slotSchema = z.number().int().min(0).max(slots.length - 1).transform((n) => n as Slot);

function checkMutation(c: AccountContext) {
  const origin = c.req.header('origin');
  if (c.req.header('sec-fetch-site') === 'cross-site' || (origin && origin !== new URL(siteUrl()).origin)) {
    throw errors.forbidden('只允许在社区页面中管理已保存的账号');
  }
  if (c.get('auth')?.viaApiKey) throw errors.forbidden('账号切换只允许使用浏览器会话');
}

async function readSaved(c: AccountContext, db: Db) {
  const saved = await Promise.all(slots.map(async (slot) => {
    const token = getCookie(c, savedCookie(slot));
    const found = token ? await findSessionByToken(db, token) : null;
    if (!token || !found || ['deleting', 'deleted'].includes(found.user.state)) return null;
    return { slot, token, found };
  }));
  return saved.filter((entry) => entry !== null);
}

function summary(user: Parameters<typeof toPublicUser>[0], slot: Slot | 'current') {
  const { id, displayName, username, avatarPath, role } = toPublicUser(user);
  return { slot, id, displayName, username, avatarPath, role };
}

export function accountSwitchRoutes() {
  const router = new Hono<{ Variables: AppVariables }>();
  router.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  });

  router.get('/', async (c) => {
    if (c.get('auth')?.viaApiKey) throw errors.forbidden();
    const token = getCookie(c, getEnv().SESSION_COOKIE_NAME);
    const db = (await getDb()).db;
    const [current, saved] = await Promise.all([token ? findSessionByToken(db, token) : null, readSaved(c, db)]);
    const accounts = current ? [summary(current.user, 'current')] : [];
    const seen = new Set(accounts.map((a) => a.id));
    for (const { slot, found } of saved) {
      if (!seen.has(found.user.id)) accounts.push(summary(found.user, slot));
      seen.add(found.user.id);
    }
    return c.json({ ok: true, data: { accounts } });
  });

  // Save the current session before entering the regular login flow for another account.
  router.post('/save', async (c) => {
    checkMutation(c);
    const auth = c.get('auth');
    const token = getCookie(c, getEnv().SESSION_COOKIE_NAME);
    if (!auth || !token) throw errors.unauthenticated();
    const saved = await readSaved(c, (await getDb()).db);
    const existing = saved.find((entry) => entry.found.user.id === auth.userId);
    const slot = existing?.slot ?? slots.find((candidate) => !saved.some((entry) => entry.slot === candidate));
    if (slot === undefined) throw errors.conflict('已保存的账号已满，请先移除一个');
    setCookie(c, savedCookie(slot), token, cookieOptions);
    return c.json({ ok: true, data: null });
  });

  router.post('/switch', async (c) => {
    checkMutation(c);
    const requested = z.object({ slot: slotSchema, userId: z.uuid() }).safeParse(await c.req.json().catch(() => null));
    if (!requested.success) throw errors.validation();
    const env = getEnv();
    const currentToken = getCookie(c, env.SESSION_COOKIE_NAME);
    const db = (await getDb()).db;
    const [current, saved] = await Promise.all([currentToken ? findSessionByToken(db, currentToken) : null, readSaved(c, db)]);
    const target = saved.find((entry) => entry.slot === requested.data.slot);
    if (!target || target.found.user.id !== requested.data.userId) throw errors.notFound('该会话已失效，请重新登录');
    if (current?.user.id === target.found.user.id) return c.json({ ok: true, data: null });
    const oldSlot = saved.find((entry) => entry.found.user.id === current?.user.id);
    if (currentToken && current && !['deleting', 'deleted'].includes(current.user.state)) {
      if (oldSlot) {
        setCookie(c, savedCookie(oldSlot.slot), currentToken, cookieOptions);
        deleteCookie(c, savedCookie(target.slot), cookieOptions);
      } else {
        setCookie(c, savedCookie(target.slot), currentToken, cookieOptions);
      }
    } else {
      deleteCookie(c, savedCookie(target.slot), cookieOptions);
    }
    setCookie(c, env.SESSION_COOKIE_NAME, target.token, cookieOptions);
    return c.json({ ok: true, data: null });
  });

  router.post('/remove', async (c) => {
    checkMutation(c);
    const requested = z.object({ slot: z.union([slotSchema, z.literal('current')]), userId: z.uuid(), confirmation: z.literal('我已确定') })
      .safeParse(await c.req.json().catch(() => null));
    if (!requested.success) throw errors.validation();
    const env = getEnv();
    const currentToken = getCookie(c, env.SESSION_COOKIE_NAME);
    const db = (await getDb()).db;
    const saved = await readSaved(c, db);
    const { slot } = requested.data;
    if (slot === 'current') {
      const current = currentToken ? await findSessionByToken(db, currentToken) : null;
      if (!current || !currentToken || current.user.id !== requested.data.userId) throw errors.unauthenticated();
      await revokeSession(db, currentToken);
      const alternatives = saved.filter((entry) => entry.found.user.id !== current.user.id);
      for (const entry of saved) {
        if (entry.found.user.id !== current.user.id) continue;
        if (entry.token !== currentToken) await revokeSession(db, entry.token);
        deleteCookie(c, savedCookie(entry.slot), cookieOptions);
      }
      const next = alternatives[0];
      if (next) {
        setCookie(c, env.SESSION_COOKIE_NAME, next.token, cookieOptions);
        deleteCookie(c, savedCookie(next.slot), cookieOptions);
      } else {
        deleteCookie(c, env.SESSION_COOKIE_NAME, cookieOptions);
      }
      return c.json({ ok: true, data: { active: Boolean(next) } });
    }
    const target = saved.find((entry) => entry.slot === slot);
    if (target && target.found.user.id !== requested.data.userId) throw errors.conflict('账号列表已更新，请重新确认');
    if (target && target.token !== currentToken) await revokeSession(db, target.token);
    deleteCookie(c, savedCookie(slot), cookieOptions);
    return c.json({ ok: true, data: { active: Boolean(currentToken) } });
  });

  return router;
}
