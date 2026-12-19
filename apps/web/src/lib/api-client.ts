import { ERROR_CODE_MESSAGES } from './constants';

export interface ApiErrorPayload {
  code?: string;
  messageKey?: string;
  message?: string;
  meta?: Record<string, unknown>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly meta?: Record<string, unknown>;

  constructor(status: number, payload: ApiErrorPayload) {
    const code = payload.code ?? 'HTTP_ERROR';
    const fallback = ERROR_CODE_MESSAGES[code] ?? '请求失败，请稍后重试';
    super(payload.message || fallback);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.meta = payload.meta;
  }
}

interface EnvelopeOk<T> {
  ok: true;
  data: T;
}

interface EnvelopeErr {
  ok: false;
  error?: ApiErrorPayload;
}

type Envelope<T> = EnvelopeOk<T> | EnvelopeErr;

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { body, headers: rawHeaders, ...rest } = options;
  const headers = new Headers(rawHeaders);

  let serializedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    serializedBody = body;
  } else if (body !== undefined) {
    if (!headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }
    serializedBody = JSON.stringify(body);
  }

  const response = await fetch(path, {
    credentials: 'same-origin',
    ...rest,
    headers,
    body: serializedBody,
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiError(response.status, { code: 'HTTP_ERROR', message: `请求失败 (${response.status})` });
    }
    return undefined as T;
  }

  const json = (await response.json()) as Envelope<T>;
  if (!response.ok || json.ok === false) {
    const errPayload = 'error' in json && json.error ? json.error : { code: 'HTTP_ERROR' };
    // Append first validation issue if present for friendlier feedback.
    const issues = Array.isArray(errPayload.meta?.issues)
      ? (errPayload.meta.issues as Array<{ message?: string }>)
      : [];
    const issueMessage = issues.find((item) => typeof item?.message === 'string')?.message;
    throw new ApiError(response.status, {
      ...errPayload,
      message: issueMessage || errPayload.message,
    });
  }

  return json.data;
}

export async function apiUpload<T>(path: string, file: File, fieldName = 'file'): Promise<T> {
  const form = new FormData();
  form.set(fieldName, file);
  return apiFetch<T>(path, { method: 'POST', body: form });
}

export function getErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
