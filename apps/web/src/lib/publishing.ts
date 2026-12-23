'use client';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { PREF, readCookie } from './cookies';

export type Severity = 'blocker' | 'warning' | 'tip';
export type FixId =
  | 'truncate_body'
  | 'trim_hashtags'
  | 'trim_mentions'
  | 'drop_extra_media'
  | 'title_from_body'
  | 'remove_link'
  | 'switch_to_inbox';

export interface Issue {
  code: string;
  severity: Severity;
  field: string;
  message: { en: string; fr: string };
  params?: Record<string, string | number>;
  fix?: { id: FixId };
}

export interface Channel {
  id: string;
  platform: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  health: string;
  healthDetail: string | null;
  tokenExpiresAt: string | null;
  expiresInDays: number | null;
  lastHealthAt: string | null;
  postingRules: {
    signature?: string;
    defaultHashtags?: string[];
    boardId?: string;
    language?: 'en' | 'fr';
  } | null;
  createdAt: string;
}

export interface PlatformInfo {
  platform: string;
  name: string;
  connectFlow: 'oauth' | 'manual';
  configured: boolean;
  capabilities: { formats: string[]; maxMedia: number; altText: boolean; auditGated?: boolean };
  limits: {
    checked: string;
    sources: string[];
    text: { max: number; measure?: 'x' | 'codepoints'; maxWithMedia?: number };
    title?: { max: number; required: boolean };
    hashtags?: number;
    mentions?: number;
    media: {
      min: number;
      max: number;
      mixed: boolean;
      image?: { maxBytes: number };
      video?: { maxBytes: number; minSec: number; maxSec: number };
    };
    rates: { max: number; window: string; scope: string; budget?: number; note: string }[];
    costNote?: string;
    notes: string[];
  };
}

export interface MediaItem {
  id: string;
  kind: 'image' | 'video' | 'document';
  mime: string;
  url: string;
  bytes: number;
  width?: number;
  height?: number;
  durationMs?: number;
  altText?: string;
  isPlaceholder?: boolean;
}

export interface Version {
  id: string;
  channelId: string;
  channelName: string;
  channelHandle: string | null;
  channelHealth: string;
  platform: string;
  format: string;
  title: string | null;
  link: string | null;
  body: string;
  settings: Record<string, unknown>;
  alt: Record<string, string>;
  linked: boolean;
  status: string;
  issues: Issue[];
  externalId: string | null;
  externalUrl: string | null;
  publishedAt: string | null;
  lastError: { kind?: string; code?: string; message?: string } | null;
  media: string[];
  job: { status: string; attempt: number; nextRunAt: string } | null;
}

export interface Post {
  id: string;
  workspaceId: string;
  title: string | null;
  body: string;
  link: string | null;
  hashtags: string[];
  status: string;
  aiAssisted: boolean;
  createdAt: string;
  updatedAt: string;
  runAt: string | null;
  timezone: string | null;
  media: (MediaItem & { position: number })[];
  versions: Version[];
  events: {
    id: string;
    type: string;
    fromStatus: string | null;
    toStatus: string | null;
    actorType: string;
    createdAt: string;
    postVersionId: string | null;
  }[];
}

export interface PostSummary {
  id: string;
  title: string | null;
  excerpt: string;
  status: string;
  runAt: string | null;
  updatedAt: string;
  platforms: { platform: string; status: string }[];
}

export interface Dashboard {
  kpis: {
    scheduledToday: number;
    scheduled: number;
    published7d: number;
    needsAction: number;
    channelsNeedingAttention: number;
    channels: number;
  };
  today: {
    postId: string;
    runAt: string;
    title: string;
    status: string;
    platforms: { platform: string; status: string }[];
  }[];
  failed: {
    postId: string;
    versionId: string;
    platform: string;
    channelName: string;
    title: string;
    error: { message?: string; kind?: string } | null;
    updatedAt: string;
  }[];
  channels: {
    id: string;
    platform: string;
    name: string;
    health: string;
    healthDetail: string | null;
    tokenExpiresAt: string | null;
  }[];
}

export const PLATFORM_LABEL: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  threads: 'Threads',
  x: 'X',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  google_business: 'Google Business Profile',
  pinterest: 'Pinterest',
  telegram: 'Telegram',
};

type Tone = 'ok' | 'warn' | 'bad' | 'navy' | 'info';
export function statusTone(status: string): Tone {
  if (['published', 'connected', 'ready', 'succeeded'].includes(status)) return 'ok';
  if (['failed', 'blocked', 'reconnect_needed', 'permission_missing', 'cancelled'].includes(status))
    return 'bad';
  if (
    [
      'partially_published',
      'expiring',
      'platform_outage',
      'handoff_pending',
      'rate_limited',
      'held',
    ].includes(status)
  )
    return 'warn';
  if (['queued', 'publishing', 'scheduled'].includes(status)) return 'info';
  return 'navy';
}

/** The post being composed, remembered per workspace so moving between Compose tabs keeps it. */
export const composeKey = () => `md_compose_${readCookie(PREF.workspace) ?? 'none'}`;
export function currentPostId(): string | null {
  if (typeof window === 'undefined') return null;
  const fromUrl = new URLSearchParams(window.location.search).get('post');
  if (fromUrl && /^[0-9a-f-]{36}$/i.test(fromUrl)) {
    sessionStorage.setItem(composeKey(), fromUrl);
    return fromUrl;
  }
  return sessionStorage.getItem(composeKey());
}
const listeners = new Set<() => void>();
export function setCurrentPostId(id: string | null) {
  if (id) sessionStorage.setItem(composeKey(), id);
  else sessionStorage.removeItem(composeKey());
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** The open post id: null while server-rendering, then the stored id once hydrated. */
export function useCurrentPostId(): { id: string | null; ready: boolean } {
  const id = useSyncExternalStore(subscribe, currentPostId, () => null);
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return { id, ready };
}

/**
 * Live status: one EventSource per screen for the active workspace. Calls `onChange` (debounced) when a post or
 * channel changes; the screen then re-fetches through the normal API. Falls back to a 30-second refresh.
 */
export function useLiveStatus(
  onChange: (e: { type: string; id: string; status: string | null }) => void,
  types: readonly string[] = ['post.updated', 'channel.updated'],
) {
  const key = types.join(',');
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    const ws = readCookie(PREF.workspace);
    if (!ws || typeof EventSource === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const es = new EventSource(`/api/events?workspace=${encodeURIComponent(ws)}`, { withCredentials: true });
    const handle = (type: string) => (ev: MessageEvent<string>) => {
      try {
        const d = JSON.parse(ev.data) as { id: string; status: string | null };
        clearTimeout(timer);
        timer = setTimeout(() => cb.current({ type, ...d }), 250);
      } catch {
        /* ignore malformed notices */
      }
    };
    for (const t of key.split(',')) es.addEventListener(t, handle(t));
    const poll = setInterval(() => cb.current({ type: 'poll', id: '', status: null }), 30_000);
    return () => {
      es.close();
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, [key]);
}
