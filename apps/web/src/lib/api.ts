'use client';
import { PREF, readCookie, readCsrfCookie } from './cookies';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
let refreshing: Promise<boolean> | null = null;

/** One refresh at a time, shared by every request that hit an expired access token. */
async function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': readCsrfCookie() ?? '' },
    body: '{}',
    credentials: 'same-origin',
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Skip the silent refresh-and-retry on 401 (used by the sign-in pages themselves). */
  noRefresh?: boolean;
  /** extra request headers (e.g. Idempotency-Key for a checkout) */
  headers?: Record<string, string>;
}

/** Same-origin call to the API through the Next rewrite, with CSRF, workspace and language headers. */
export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const send = () => {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'accept-language': document.documentElement.lang || 'en',
    };
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    if (UNSAFE.has(method)) headers['x-csrf-token'] = readCsrfCookie() ?? '';
    const ws = readCookie(PREF.workspace);
    if (ws) headers['x-workspace-id'] = ws;
    Object.assign(headers, opts.headers ?? {});
    return fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  };
  let res = await send();
  if (res.status === 401 && !opts.noRefresh && (await refreshSession())) res = await send();
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const err = (
      data as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | undefined
    )?.error;
    throw new ApiError(res.status, err?.code ?? 'internal', err?.message ?? res.statusText, err?.fields);
  }
  return data as T;
}

export { refreshSession };
