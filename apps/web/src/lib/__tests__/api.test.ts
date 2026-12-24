// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../api';
import { currentWorkspace, readCookie, setTabWorkspace, switchWorkspace, writeCookie } from '../cookies';
import { cn } from '../utils';

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('api client', () => {
  let calls: { url: string; init: RequestInit }[];
  beforeEach(() => {
    calls = [];
    document.cookie = 'md_csrf=tok123; path=/';
    document.cookie = 'md_ws=ws-1; path=/';
    document.documentElement.lang = 'fr';
  });
  afterEach(() => vi.unstubAllGlobals());

  const stub = (...responses: Response[]) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return responses.shift() ?? json(500);
      }),
    );

  it('sends CSRF, workspace and language headers on unsafe requests only', async () => {
    stub(json(200, { ok: 1 }), json(200, []));
    await api('/members/1', { method: 'PATCH', body: { role: 'analyst' } });
    const h = calls[0]!.init.headers as Record<string, string>;
    expect(calls[0]!.url).toBe('/api/members/1');
    expect(h['x-csrf-token']).toBe('tok123');
    expect(h['x-workspace-id']).toBe('ws-1');
    expect(h['accept-language']).toBe('fr');
    expect(h['content-type']).toBe('application/json');
    await api('/members');
    expect((calls[1]!.init.headers as Record<string, string>)['x-csrf-token']).toBeUndefined();
  });

  it('keeps sending the workspace this tab shows after another tab switches the shared cookie', async () => {
    stub(json(200, {}), json(200, {}), json(200, {}));
    setTabWorkspace('ws-a');
    document.cookie = 'md_ws=ws-b; path=/'; // another tab switched
    await api('/posts', { method: 'POST', body: {} });
    expect((calls[0]!.init.headers as Record<string, string>)['x-workspace-id']).toBe('ws-a');
    expect(currentWorkspace()).toBe('ws-a');
    switchWorkspace('ws-c'); // this tab switches
    await api('/posts');
    expect((calls[1]!.init.headers as Record<string, string>)['x-workspace-id']).toBe('ws-c');
    expect(readCookie('md_ws')).toBe('ws-c');
    setTabWorkspace(undefined); // organisation switch: back to the cookie
    document.cookie = 'md_ws=ws-1; path=/';
    await api('/posts');
    expect((calls[2]!.init.headers as Record<string, string>)['x-workspace-id']).toBe('ws-1');
  });

  it('refreshes once on 401 and retries', async () => {
    stub(
      json(401, { error: { code: 'unauthenticated', message: 'x' } }),
      json(200, { next: 'done' }),
      json(200, [1]),
    );
    await expect(api('/sessions')).resolves.toEqual([1]);
    expect(calls.map((c) => c.url)).toEqual(['/api/sessions', '/api/auth/refresh', '/api/sessions']);
  });

  it('does not refresh when asked not to, and surfaces the API error', async () => {
    stub(
      json(401, {
        error: { code: 'unauthenticated', message: 'Veuillez vous reconnecter.', fields: { a: 'b' } },
      }),
    );
    const e = await api('/auth/login', { method: 'POST', body: {}, noRefresh: true }).catch(
      (x: unknown) => x,
    );
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({
      status: 401,
      code: 'unauthenticated',
      message: 'Veuillez vous reconnecter.',
      fields: { a: 'b' },
    });
    expect(calls).toHaveLength(1);
  });

  it('returns undefined for 204 and handles non-JSON errors', async () => {
    stub(new Response(null, { status: 204 }), new Response('', { status: 502, statusText: 'Bad Gateway' }));
    await expect(api('/x', { method: 'DELETE' })).resolves.toBeUndefined();
    await expect(api('/y')).rejects.toMatchObject({ status: 502, code: 'internal' });
  });

  it('failed refresh gives up with the original 401', async () => {
    stub(json(401), json(401), json(200));
    await expect(api('/me')).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(2);
  });
});

describe('cookies and utils', () => {
  it('reads and writes preference cookies', () => {
    writeCookie('md_theme', 'dark');
    expect(readCookie('md_theme')).toBe('dark');
    expect(readCookie('missing')).toBeUndefined();
  });
  it('merges Tailwind classes', () => {
    expect(cn('px-2 text-sm', false && 'hidden', 'px-4')).toBe('text-sm px-4');
  });
});
