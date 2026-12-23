import 'server-only';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { PREF } from './cookies';
import type { Me, Workspace } from './types';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

/** Server-side GET to the API with the caller's cookies. Returns null on 401 so the layout can send them to sign-in. */
export async function serverGet<T>(path: string): Promise<{ status: number; data: T | null }> {
  const jar = await cookies();
  const h = await headers();
  const ws = jar.get(PREF.workspace)?.value;
  const res = await fetch(`${API}/api${path}`, {
    headers: {
      cookie: jar.toString(),
      accept: 'application/json',
      'accept-language': h.get('accept-language') ?? 'en',
      ...(ws ? { 'x-workspace-id': ws } : {}),
      ...(h.get('x-forwarded-for') ? { 'x-forwarded-for': h.get('x-forwarded-for')! } : {}),
    },
    cache: 'no-store',
  });
  if (!res.ok) return { status: res.status, data: null };
  return { status: res.status, data: (await res.json()) as T };
}

// cache(): the layout and the page share one call per request.
export const getMe = cache(() => serverGet<Me>('/me'));
export const getWorkspaces = cache(() => serverGet<Workspace[]>('/workspaces'));
