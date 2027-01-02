import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createInMemoryDb, schema, type DatabaseHandle } from '@ycomm/db';
import { createSession, resolveOAuthConfiguration } from '@ycomm/identity';
import { getEnv, resetEnvCache } from '@ycomm/kernel';
import { resolveMailConfig } from '@ycomm/notify';
import { errorHandler } from '../error-handler';
import { adminRoutes } from './admin';
import { authRoutes } from './auth';

const path = '/api/admin/settings/oauth';
const providers = ['github', 'google', 'microsoft'] as const;
const sessionKey = 'test-only-oauth-encryption-key-at-least-32-characters';
const cookies = new Map<string, string>();
let handle: DatabaseHandle;
let app: Hono;

function request(url: string, role = 'owner', method = 'GET', body?: unknown) {
  return app.request(url, { method, headers: { cookie: cookies.get(role) ?? '', 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

beforeAll(async () => {
  vi.stubEnv('SESSION_SECRET', sessionKey);
  vi.stubEnv('SITE_URL', 'https://example.test');
  for (const provider of providers) {
    vi.stubEnv(`OAUTH_${provider.toUpperCase()}_CLIENT_ID`, provider === 'github' ? 'env-github-id' : undefined);
    vi.stubEnv(`OAUTH_${provider.toUpperCase()}_CLIENT_SECRET`, provider === 'github' ? 'env-github-secret' : undefined);
  }
  resetEnvCache();
  handle = await createInMemoryDb({ migrationsFolder: fileURLToPath(new URL('../../../../packages/db/migrations', import.meta.url)) });
  await handle.runMigrations();
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.__ycomm_db_handle__ = Promise.resolve(handle);
  app = new Hono();
  app.onError(errorHandler);
  app.route('/api/auth', authRoutes());
  app.route('/api/admin', adminRoutes());
  for (const role of ['owner', 'admin', 'member'] as const) {
    const [account] = await handle.db.insert(schema.users).values({ username: `site-${role}`, email: `${role}@example.test`, role, state: 'active', birth_date: '2000-01-01' }).returning();
    const session = await createSession(handle.db, { userId: account!.id, ttlDays: 1 });
    cookies.set(role, `${getEnv().SESSION_COOKIE_NAME}=${session.rawToken}`);
  }
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await handle.db.delete(schema.oauthConfiguration);
});
afterAll(async () => {
  await handle?.close();
  vi.unstubAllEnvs();
  resetEnvCache();
});

describe('owner website integrations', () => {
  it('limits OAuth settings to the owner', async () => {
    for (const [role, expected] of [['guest', 401], ['member', 403], ['admin', 403]] as const) {
      expect((await request(path, role)).status).toBe(expected);
      expect((await request(`${path}/google`, role, 'PUT', { clientId: 'x', clientSecret: 'y' })).status).toBe(expected);
    }
    expect((await request(path)).status).toBe(200);
    expect((await request(`${path}/unknown`, 'owner', 'PUT', { clientId: 'x', clientSecret: 'y' })).status).toBe(404);
  });

  it('uses environment credentials until overridden and exposes only provider identifiers publicly', async () => {
    const initial = await request(path);
    expect((await initial.json()).data.providers[0]).toMatchObject({ provider: 'github', clientId: 'env-github-id', source: 'environment' });
    expect((await resolveOAuthConfiguration(handle.db, 'github'))?.clientSecret).toBe('env-github-secret');
    expect((await request('/api/auth/google', 'guest')).status).toBe(404);
    expect((await request(`${path}/google`, 'owner', 'PUT', { clientId: 'site-google-id', clientSecret: 'site-google-secret' })).status).toBe(200);
    const list = await request('/api/auth/oauth/providers', 'guest');
    expect(list.headers.get('Cache-Control')).toBe('no-store');
    expect(await list.json()).toEqual({ ok: true, data: { providers: ['github', 'google'] } });
  });

  it('encrypts and rotates credentials without returning or auditing them', async () => {
    const save = (clientId: string, clientSecret?: string) => request(`${path}/github`, 'owner', 'PUT', { clientId, clientSecret });
    expect((await save('other-id')).status).toBe(400);
    const saved = await save('site-github-id', 'first-site-secret');
    expect(saved.status).toBe(200);
    const summary = await saved.text();
    expect(summary).toContain('site-github-id');
    const [row] = await handle.db.select().from(schema.oauthConfiguration);
    expect(row?.encrypted_secret).toMatch(/^v1\./);
    expect(row?.encrypted_secret).not.toContain('first-site-secret');
    expect(summary).not.toContain(row!.encrypted_secret);
    expect(summary).not.toContain('first-site-secret');
    expect(await (await request('/api/admin/settings')).text()).not.toContain('site-github-id');
    expect((await save('site-github-id', '')).status).toBe(200);
    expect((await resolveOAuthConfiguration(handle.db, 'github'))?.clientSecret).toBe('first-site-secret');
    expect((await save('site-github-id', 'rotated-site-secret')).status).toBe(200);
    expect((await resolveOAuthConfiguration(handle.db, 'github'))?.clientSecret).toBe('rotated-site-secret');
    const audit = JSON.stringify(await handle.db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, 'admin.oauth.settings.updated')));
    expect(audit).toContain('oauth_configuration');
    expect(audit).not.toMatch(/site-github-id|site-secret|encrypted_secret/);
  });

  it.each(providers)('uses the stored %s credential in authorization and callback binding', async (provider) => {
    expect((await request(`${path}/${provider}`, 'owner', 'PUT', { clientId: `test-${provider}-id`, clientSecret: `test-${provider}-secret` })).status).toBe(200);
    const start = await request(`/api/auth/${provider}?bind=1`, 'member');
    expect(start.status).toBe(302);
    const upstream = new URL(start.headers.get('location')!);
    expect(upstream.searchParams.get('client_id')).toBe(`test-${provider}-id`);
    expect(upstream.searchParams.get('redirect_uri')).toBe(`https://example.test/api/auth/${provider}/callback`);
    const profile = { github: { id: 123, login: 'github-test' }, google: { sub: 'google-test' }, microsoft: { id: 'd89c484c-3075-47dc-a06c-eac74d224653' } }[provider];
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ access_token: 'test-access-token' })).mockResolvedValueOnce(Response.json(profile));
    vi.stubGlobal('fetch', fetch);
    const callback = await app.request(`/api/auth/${provider}/callback?code=test-code&state=${upstream.searchParams.get('state')}`, {
      headers: { cookie: [cookies.get('member'), ...start.headers.getSetCookie().map((cookie) => cookie.split(';')[0])].join('; ') },
    });
    expect(callback.headers.get('location')).toBe('/dashboard?bind=done');
    const body = fetch.mock.calls[0]?.[1].body;
    expect(provider === 'github' ? JSON.parse(body).client_secret : body.get('client_secret')).toBe(`test-${provider}-secret`);
  });

  it('reports a Resend environment key as configured without returning it', async () => {
    const previousKey = process.env.RESEND_API_KEY;
    const previousFrom = process.env.MAIL_FROM;
    vi.stubEnv('RESEND_API_KEY', 'resend-env-test-key');
    vi.stubEnv('MAIL_FROM', 'notice@example.com');
    resetEnvCache();
    try {
      const read = await (await request('/api/admin/mail/settings')).text();
      expect(JSON.parse(read).data.config).toMatchObject({ provider: 'environment', effectiveProvider: 'resend', hasSecret: true });
      expect(read).not.toContain('resend-env-test-key');
    } finally {
      vi.stubEnv('RESEND_API_KEY', previousKey);
      vi.stubEnv('MAIL_FROM', previousFrom);
      resetEnvCache();
    }
  });

  it('saves Resend through the existing mail settings endpoint, keeping the key write-only', async () => {
    const mail = '/api/admin/mail/settings';
    const payload = { provider: 'resend', fromAddress: 'notice@example.com', secret: 'resend-test-key' };
    expect((await request(mail, 'admin', 'PUT', payload)).status).toBe(403);
    expect((await request(mail, 'owner', 'PUT', payload)).status).toBe(200);
    const read = await (await request(mail)).text();
    expect(JSON.parse(read).data.config).toMatchObject({ provider: 'resend', effectiveProvider: 'resend', hasSecret: true });
    expect(read).not.toContain(payload.secret);
    expect((await request(mail, 'owner', 'PUT', { provider: 'resend', fromAddress: 'other@example.com' })).status).toBe(200);
    expect(await resolveMailConfig(handle.db)).toMatchObject({ fromAddress: 'other@example.com', secret: payload.secret });
  });
});
