import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { OAuthUpstreamError, oauthJson } from './oauth-upstream';

export const externalOAuthProviders = ['google', 'microsoft'] as const;
type Provider = typeof externalOAuthProviders[number];
const endpoints = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    profile: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid',
  },
  microsoft: {
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    profile: 'https://graph.microsoft.com/v1.0/me?$select=id',
    scope: 'https://graph.microsoft.com/User.Read',
  },
} as const;

export function externalOAuthConfig(provider: Provider, credentials: { clientId: string; clientSecret: string; redirectUri: string }) {
  return { provider, ...credentials, ...endpoints[provider] };
}

type Config = ReturnType<typeof externalOAuthConfig>;

export function beginExternalOAuth(config: Config) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const url = new URL(config.authorize);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: config.scope,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { url: url.toString(), state, verifier };
}

export async function readExternalOAuthAccount(config: Config, code: string, verifier: string): Promise<string> {
  const budget = AbortSignal.timeout(40_000);
  const token = z.object({ access_token: z.string().min(1) }).safeParse(await oauthJson(config.provider, 'token', config.token, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      code,
      code_verifier: verifier,
    }),
  }, budget));
  if (!token.success) throw new OAuthUpstreamError('token', 'response');

  // Read the stable account identifier directly from the provider over TLS. No
  // browser-supplied identity, unvalidated ID token, or email is used for linking.
  const profile = await oauthJson(config.provider, 'profile', config.profile, {
    headers: { authorization: `Bearer ${token.data.access_token}`, accept: 'application/json' },
  }, budget);
  const account = (config.provider === 'google'
    ? z.object({ sub: z.string().min(1).max(255) }).transform(({ sub }) => sub)
    : z.object({ id: z.uuid() }).transform(({ id }) => id.toLowerCase())
  ).safeParse(profile);
  if (!account.success) throw new OAuthUpstreamError('profile', 'response');
  return account.data;
}
