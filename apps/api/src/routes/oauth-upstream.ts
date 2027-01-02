import { setTimeout as delay } from 'node:timers/promises';
import { logger } from '@ycomm/kernel';

const endpoints = {
  token: 'https://github.com/login/oauth/access_token',
  profile: 'https://api.github.com/user',
  email: 'https://api.github.com/user/emails',
} as const;
type Step = keyof typeof endpoints;

export class OAuthUpstreamError extends Error {
  constructor(readonly step: Step, readonly kind: 'network' | 'response') {
    super(`OAuth ${step}: ${kind}`);
  }
}

const preConnectCodes = new Set(['EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
const readRetryCodes = new Set([...preConnectCodes, 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);
const retryableStatuses = new Set([500, 502, 503, 504]);

function errorCodes(error: unknown): string[] {
  if (!(error instanceof Error)) return [];
  if (error instanceof AggregateError) return error.errors.flatMap(errorCodes);
  if ('code' in error && typeof error.code === 'string') return [error.code];
  return errorCodes(error.cause);
}

export async function githubOAuthJson(step: Step, init: RequestInit, budget: AbortSignal): Promise<unknown> {
  return oauthJson('github', step, endpoints[step], init, budget);
}

export async function oauthJson(provider: string, step: Step, endpoint: string, init: RequestInit, budget: AbortSignal): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const startedAt = Date.now();
    const timeout = AbortSignal.timeout(step === 'token' ? 20_000 : attempt === 1 ? 8_000 : 15_000);
    let receivedResponse = false;
    let retryable = false;
    let diagnosis: Record<string, unknown>;
    let kind: OAuthUpstreamError['kind'] = 'network';
    try {
      const response = await fetch(endpoint, {
        ...init,
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.any([budget, timeout]),
      });
      receivedResponse = true;
      if (response.ok) return await response.json();
      void response.body?.cancel().catch(() => {});
      kind = 'response';
      diagnosis = { status: response.status };
      // Do not replay an authorization code if GitHub may already have consumed it.
      retryable = step !== 'token' && retryableStatuses.has(response.status);
    } catch (error) {
      const codes = errorCodes(error);
      const timedOut = timeout.aborted || budget.aborted;
      const invalidJson = error instanceof SyntaxError;
      kind = invalidJson ? 'response' : 'network';
      diagnosis = { codes, reason: timedOut ? 'timeout' : invalidJson ? 'invalid_json' : 'transport' };
      retryable = step === 'token'
        ? !receivedResponse && !timedOut && codes.length > 0 && codes.every((code) => preConnectCodes.has(code))
        : timedOut || codes.some((code) => readRetryCodes.has(code));
    }

    const willRetry = retryable && attempt === 1 && !budget.aborted;
    // Never log authorization codes, secrets, tokens, or GitHub response bodies.
    logger.warn('oauth upstream request failed', { provider, step, attempt, ms: Date.now() - startedAt, willRetry, ...diagnosis });
    if (!willRetry) throw new OAuthUpstreamError(step, kind);
    await delay(250, undefined, { signal: budget }).catch(() => {
      throw new OAuthUpstreamError(step, 'network');
    });
  }
}
