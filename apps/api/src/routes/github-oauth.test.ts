import { afterEach, describe, expect, it, vi } from 'vitest';
import { githubOAuthJson } from './oauth-upstream';

const budget = () => AbortSignal.timeout(5_000);
const tokenRequest = { method: 'POST', body: 'authorization-code' };
const transportError = (code: string) => new TypeError('fetch failed', { cause: Object.assign(new Error(), { code }) });

afterEach(() => vi.unstubAllGlobals());

describe('GitHub OAuth upstream requests', () => {
  it('retries the token exchange after a pre-connection DNS failure', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(transportError('EAI_AGAIN'))
      .mockResolvedValueOnce(Response.json({ access_token: 'test-token' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(githubOAuthJson('token', tokenRequest, budget())).resolves.toEqual({ access_token: 'test-token' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['ECONNRESET', 'UND_ERR_HEADERS_TIMEOUT'])('does not replay a token exchange after %s', async (code) => {
    const fetchMock = vi.fn().mockRejectedValue(transportError(code));
    vi.stubGlobal('fetch', fetchMock);
    await expect(githubOAuthJson('token', tokenRequest, budget())).rejects.toMatchObject({ step: 'token', kind: 'network' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a profile read once after a reset while reading the response', async () => {
    const droppedBody = new Response(new ReadableStream({ start(stream) { stream.error(transportError('ECONNRESET')); } }));
    const fetchMock = vi.fn().mockResolvedValueOnce(droppedBody).mockResolvedValueOnce(Response.json({ id: 123 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(githubOAuthJson('profile', {}, budget())).resolves.toEqual({ id: 123 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('bounds retries of a transient upstream HTTP response', async () => {
    const fetchMock = vi.fn().mockImplementation(() => new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(githubOAuthJson('email', {}, budget())).rejects.toMatchObject({ step: 'email', kind: 'response' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([401, 429])('does not retry an upstream HTTP %d', async (status) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(githubOAuthJson('profile', {}, budget())).rejects.toMatchObject({ step: 'profile', kind: 'response' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry when the callback time budget is exhausted', async () => {
    const fetchMock = vi.fn().mockImplementation((_url: string, init: RequestInit) => init.signal?.throwIfAborted());
    vi.stubGlobal('fetch', fetchMock);
    await expect(githubOAuthJson('profile', {}, AbortSignal.abort())).rejects.toMatchObject({ step: 'profile', kind: 'network' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
