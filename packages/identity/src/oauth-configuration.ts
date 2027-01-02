import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { schema, type Db } from '@ycomm/db';
import { enabledOAuthProviders, errors, getEnv, siteUrl } from '@ycomm/kernel';

export const oauthConfigProviders = ['github', 'google', 'microsoft'] as const;
export type OAuthConfigProvider = (typeof oauthConfigProviders)[number];
const envKeys = {
  github: ['OAUTH_GITHUB_CLIENT_ID', 'OAUTH_GITHUB_CLIENT_SECRET'],
  google: ['OAUTH_GOOGLE_CLIENT_ID', 'OAUTH_GOOGLE_CLIENT_SECRET'],
  microsoft: ['OAUTH_MICROSOFT_CLIENT_ID', 'OAUTH_MICROSOFT_CLIENT_SECRET'],
} as const;

function credentialError(message: string) {
  return errors.validation({ issues: [{ path: 'clientSecret', message }] });
}

function credentialKey() {
  const secret = getEnv().SESSION_SECRET;
  if (!secret || secret.length < 32) throw credentialError('请先配置至少 32 位的 SESSION_SECRET');
  return createHash('sha256').update('ycomm-oauth-credentials-v1:' + secret).digest();
}

function encryptSecret(provider: OAuthConfigProvider, clientId: string, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', credentialKey(), iv);
  cipher.setAAD(Buffer.from(JSON.stringify([provider, clientId])));
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.');
}

function decryptSecret(row: typeof schema.oauthConfiguration.$inferSelect) {
  try {
    const [version, iv, tag, data] = row.encrypted_secret.split('.');
    if (version !== 'v1' || !iv || !tag || !data) throw new Error('Invalid credential');
    const decipher = createDecipheriv('aes-256-gcm', credentialKey(), Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(JSON.stringify([row.provider, row.client_id])));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    throw credentialError('OAuth 密钥无法解密，请让站长重新填写密钥');
  }
}

function environmentCredentials(provider: OAuthConfigProvider) {
  const env = getEnv();
  const [id, secret] = envKeys[provider];
  return { clientId: env[id] ?? '', clientSecret: env[secret] ?? '' };
}

function callbackUrl(provider: OAuthConfigProvider) {
  return `${siteUrl()}/api/auth/${provider}/callback`;
}

async function storedCredentials(db: Db, provider: OAuthConfigProvider) {
  const [row] = await db.select().from(schema.oauthConfiguration).where(eq(schema.oauthConfiguration.provider, provider));
  return row;
}

export async function resolveOAuthConfiguration(db: Db, provider: OAuthConfigProvider) {
  const row = await storedCredentials(db, provider);
  const credentials = row ? { clientId: row.client_id, clientSecret: decryptSecret(row) } : environmentCredentials(provider);
  return credentials.clientId && credentials.clientSecret ? { ...credentials, redirectUri: callbackUrl(provider) } : null;
}

export async function listConfiguredOAuthProviders(db: Db) {
  const rows = await db.select({ provider: schema.oauthConfiguration.provider }).from(schema.oauthConfiguration);
  const configured = new Set([...enabledOAuthProviders(), ...rows.map(({ provider }) => provider)]);
  return oauthConfigProviders.filter((provider) => configured.has(provider));
}

export async function listOAuthConfigurationViews(db: Db) {
  const rows = await db.select({ provider: schema.oauthConfiguration.provider, clientId: schema.oauthConfiguration.client_id })
    .from(schema.oauthConfiguration);
  return oauthConfigProviders.map((provider) => {
    const stored = rows.find((row) => row.provider === provider);
    const env = environmentCredentials(provider);
    const configured = Boolean(stored || (env.clientId && env.clientSecret));
    return { provider, clientId: stored?.clientId ?? env.clientId, configured, redirectUri: callbackUrl(provider),
      source: stored ? 'site' as const : configured ? 'environment' as const : 'none' as const };
  });
}

export async function saveOAuthConfiguration(db: Db, actorId: string, provider: OAuthConfigProvider,
  input: { clientId: string; clientSecret?: string }) {
  if (!input.clientSecret) {
    const current = await resolveOAuthConfiguration(db, provider);
    if (current?.clientId !== input.clientId) throw credentialError('首次配置或修改 Client ID 时，请填写对应的新密钥');
    return;
  }
  const values = { client_id: input.clientId, encrypted_secret: encryptSecret(provider, input.clientId, input.clientSecret),
    updated_by: actorId, updated_at: new Date() };
  try {
    await db.insert(schema.oauthConfiguration).values({ provider, ...values })
      .onConflictDoUpdate({ target: schema.oauthConfiguration.provider, set: values });
  } catch {
    // Drizzle may include bound parameters in the error message logged by the API.
    throw new Error('Unable to persist OAuth configuration');
  }
}
