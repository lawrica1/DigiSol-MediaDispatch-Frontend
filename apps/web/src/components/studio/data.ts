'use client';
import { useEffect, useState } from 'react';
import type { Format, Master } from '@md/creative-library/shared';
import { api, ApiError } from '@/lib/api';
import { PREF, readCookie } from '@/lib/cookies';
import type { MediaAsset, StudioMeta, TemplateFull } from '@/lib/studio';

/** Masters never change at runtime (released library), so one copy per page load is kept per workspace. */
const templates = new Map<string, Promise<TemplateFull>>();
const ws = () => readCookie(PREF.workspace) ?? 'none';

export function getTemplate(code: string): Promise<TemplateFull> {
  const key = `${ws()}:${code}`;
  let p = templates.get(key);
  if (!p) {
    p = api<TemplateFull>(`/studio/templates/${encodeURIComponent(code)}`);
    p.catch(() => templates.delete(key));
    templates.set(key, p);
  }
  return p;
}

export function useTemplate(code: string | null) {
  const [state, setState] = useState<{
    code: string | null;
    data: TemplateFull | null;
    error: ApiError | null;
  }>({
    code: null,
    data: null,
    error: null,
  });
  useEffect(() => {
    if (!code) return;
    let alive = true;
    getTemplate(code).then(
      (data) => alive && setState({ code, data, error: null }),
      (e: unknown) =>
        alive &&
        setState({
          code,
          data: null,
          error: e instanceof ApiError ? e : new ApiError(0, 'network', String(e)),
        }),
    );
    return () => {
      alive = false;
    };
  }, [code]);
  const current = state.code === code;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: !!code && !current,
  };
}

let meta: { ws: string; p: Promise<StudioMeta> } | null = null;
export function getMeta(): Promise<StudioMeta> {
  if (!meta || meta.ws !== ws()) {
    const p = api<StudioMeta>('/studio/meta');
    p.catch(() => (meta = null));
    meta = { ws: ws(), p };
  }
  return meta.p;
}
export function useMeta() {
  const [m, setM] = useState<StudioMeta | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    let alive = true;
    getMeta().then(
      (x) => alive && setM(x),
      (e: unknown) => alive && setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e))),
    );
    return () => {
      alive = false;
    };
  }, []);
  return { meta: m, error };
}

export function formatOf(t: TemplateFull, id: string): Format {
  return t.formats.find((f) => f.id === id) ?? t.formats[0]!;
}
export type { Master };

/** Presigned links of the photos placed in a design (slot -> url). Unknown or unusable files are left out. */
export function usePhotoUrls(photos: Record<string, string>, refresh = 0) {
  const ids = JSON.stringify(photos);
  const key = `${refresh}|${ids}`;
  const [urls, setUrls] = useState<{
    key: string;
    map: Record<string, string>;
    assets: Record<string, MediaAsset>;
  }>({
    key: '',
    map: {},
    assets: {},
  });
  useEffect(() => {
    const entries = Object.entries(JSON.parse(key.slice(key.indexOf('|') + 1)) as Record<string, string>);
    if (!entries.length) return;
    let alive = true;
    Promise.all(
      entries.map(([slot, id]) =>
        api<MediaAsset>(`/media/library/${id}`).then(
          (a) => [slot, a] as const,
          () => [slot, null] as const,
        ),
      ),
    ).then((res) => {
      if (!alive) return;
      const map: Record<string, string> = {};
      const assets: Record<string, MediaAsset> = {};
      for (const [slot, a] of res)
        if (a?.url) {
          map[slot] = a.url;
          assets[slot] = a;
        }
      setUrls({ key, map, assets });
    });
    return () => {
      alive = false;
    };
  }, [key]);
  const empty: { map: Record<string, string>; assets: Record<string, MediaAsset> } = { map: {}, assets: {} };
  if (ids === '{}') return empty;
  return urls.key.slice(urls.key.indexOf('|') + 1) === ids ? urls : empty;
}

/** Uploads one file: presigned PUT straight to storage, then the API queues the virus scan. */
export async function uploadFile(
  file: File,
  folderId?: string,
  onProgress?: (pct: number) => void,
): Promise<{ id: string }> {
  const start = await api<{ id: string; uploadUrl: string; method: 'PUT'; headers: Record<string, string> }>(
    '/media/uploads',
    {
      method: 'POST',
      body: {
        name: file.name,
        mime: file.type || 'application/octet-stream',
        bytes: file.size,
        ...(folderId ? { folderId } : {}),
      },
    },
  );
  await new Promise<void>((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open('PUT', start.uploadUrl);
    for (const [k, v] of Object.entries(start.headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    x.onload = () =>
      x.status >= 200 && x.status < 300
        ? ok()
        : fail(new ApiError(x.status, 'upload_failed', 'The file could not be uploaded.'));
    x.onerror = () =>
      fail(new ApiError(0, 'network', 'The file could not be uploaded. Check the connection and try again.'));
    x.send(file);
  });
  await api(`/media/uploads/${start.id}/complete`, { method: 'POST' });
  return { id: start.id };
}
