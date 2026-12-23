'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DesignDocument, Format, Master } from '@md/creative-library/shared';
import { PREF, readCookie } from './cookies';

/** Shapes returned by the 3.3 API (see docs/openapi/openapi.json: Creative Studio, Media Library, Brand Kits, Video). */

export type Lang = 'en' | 'fr' | 'pcm';
export type PresetId = 'standard' | 'lite' | 'ultra';

export interface Bilingual {
  en: string;
  fr: string;
}
export interface Check {
  rule: string;
  status: string;
  detail: Bilingual;
  blocks: boolean;
  lang?: string;
}

export interface TemplateSummary {
  id: string;
  name: string;
  unit: string;
  act: string;
  funnel: string;
  offer: string;
  langs: Lang[];
  formats: string[];
  thumbFormat: string;
  headline: string;
  kit: boolean;
  version: string;
}
export interface TemplateDetail extends TemplateSummary {
  master: Master;
  formats: never;
  activityName: string;
  unitName: string;
}
/** getTemplate returns the full formats; the summary's string ids are replaced. */
export type TemplateFull = Omit<TemplateDetail, 'formats'> & { formats: Format[] };

export interface StudioMeta {
  kind: 'internal' | 'client';
  total: number;
  units: { id: string; name: string }[];
  activities: { id: string; name: string }[];
  families: { id: string; name: string }[];
  offers: string[];
  funnels: string[];
  formats: { id: string; family: string; W: number; H: number; frames: number; label: string }[];
  presets: PresetId[];
  kits: {
    id: string;
    name: string;
    unit: string;
    offer: string;
    goal: string;
    weeks: number;
    budget: string;
    kpis: string[];
    flights: { when: string; stage: string; templates: string[] }[];
  }[];
  stats: Record<string, number>;
}

export interface Design {
  id: string;
  name: string;
  templateCode: string | null;
  format: string;
  document: DesignDocument;
  version: number;
  status: string;
  campaign: string | null;
  brandCheck: Check[];
  createdAt: string;
  updatedAt: string;
}

export interface MediaAsset {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'document';
  mime: string;
  name: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  altText: string | null;
  source: string;
  aiGenerated: boolean;
  c2pa: boolean;
  isPlaceholder: boolean;
  scanStatus: 'pending' | 'clean' | 'infected' | 'failed';
  scanDetail: string | null;
  rights: {
    consent: boolean | null;
    holder: string | null;
    source: string | null;
    licence: string | null;
    note: string | null;
  };
  rightsExpireAt: string | null;
  expiring: boolean;
  expired: boolean;
  usable: boolean;
  folderId: string | null;
  designId: string | null;
  tags: string[];
  url: string | null;
  thumbUrl: string | null;
  downloadUrl: string | null;
  createdAt: string;
  deletedAt: string | null;
}
export interface MediaPage {
  items: MediaAsset[];
  nextCursor: string | null;
  counts: Record<string, number>;
}
export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  count: number;
  createdAt: string;
}

export interface RenderOutput {
  assetId: string;
  name: string;
  bytes: number;
  ext: string;
  preset: PresetId | null;
  url: string | null;
  downloadUrl: string | null;
  thumbUrl: string | null;
  warning: string | null;
  format?: string;
  lang?: string;
  frame?: number | null;
}
export interface RenderJob {
  id: string;
  kind: 'design' | 'video' | 'ai_image' | 'voice';
  designId: string | null;
  videoId: string | null;
  status: 'queued' | 'running' | 'done' | 'failed' | 'blocked';
  progress: number;
  checks: (Check | { rule: string; status: string; message: string })[];
  error: { code: string; message: string } | null;
  outputs: RenderOutput[];
  request: Record<string, unknown>;
  createdAt: string;
  finishedAt: string | null;
}
export interface RenderSummary {
  id: string;
  kind: RenderJob['kind'];
  designId: string | null;
  videoId: string | null;
  status: RenderJob['status'];
  progress: number;
  outputs: number;
  createdAt: string;
  finishedAt: string | null;
}

export interface KitColour {
  name: string;
  hex: string;
  role: 'primary' | 'secondary' | 'accent' | 'text' | 'background' | 'neutral';
}
export interface KitFont {
  family: string;
  role: 'heading' | 'body' | 'accent';
  weights: number[];
}
export interface BrandKit {
  id: string;
  name: string;
  isDefault: boolean;
  colours: KitColour[];
  pairs: { fg: string; bg: string; ratio: number; aa: boolean; aaLarge: boolean }[];
  fonts: KitFont[];
  voice: { tone: string[]; doList: string[]; dontList: string[]; sample: string };
  rules: { logoMinPx?: number; clearSpace?: number; photoStyle?: string; notes?: string };
  bannedWords: string[];
  assets: {
    id: string;
    role: string;
    minSizePx: number | null;
    clearSpace: number | null;
    media: MediaAsset | null;
  }[];
  hasLogo: boolean;
  updatedAt: string;
}

export type SceneRole = 'hook' | 'problem' | 'guide' | 'plan' | 'success' | 'cta';
export type SceneProvider = 'template' | 'ltx' | 'wan' | 'seedance' | 'sandbox';
export interface Scene {
  id: string;
  role: SceneRole;
  line: string;
  caption: string;
  visual: string;
  provider: SceneProvider;
  seconds: number;
  clipKey: string | null;
  clipFor: string | null;
  clipUrl: string | null;
}
export interface VideoSettings {
  voice: 'none' | 'local' | 'elevenlabs' | 'sandbox';
  voiceName: string;
  music: 'none' | 'calm' | 'upbeat';
  burnCaptions: boolean;
  transition: 'fade' | 'cut';
  variant: 'light' | 'navy' | 'kit-light' | 'kit-dark';
  photos: Record<string, string>;
}
export interface Brief {
  templateCode: string;
  lang: Lang;
  aspect: '9:16' | '16:9' | '1:1';
  seconds: number;
  goal: string;
}
export interface Cost {
  xaf: number;
  credits: number;
}
export interface VideoProject {
  id: string;
  name: string;
  status: 'draft' | 'generating' | 'ready' | 'rendering' | 'rendered' | string;
  brief: Brief;
  script: { scenes: Scene[] };
  settings: VideoSettings;
  templateName: string;
  langs: Lang[];
  estimate: { total: Cost; scenes: (Cost & { id: string })[]; voice: Cost };
  budget: { ok: boolean; leftXaf: number; budgetXaf: number; spentXaf: number };
  checks: Check[];
  blocked: boolean;
  spentXaf: number;
  createdAt: string;
  updatedAt: string;
}
export interface VideoSummary {
  id: string;
  name: string;
  status: string;
  templateCode: string | null;
  aspect: string | null;
  seconds: number;
  spentXaf: number;
  updatedAt: string;
}
export interface ProviderInfo {
  id: string;
  name: string;
  usd: number;
  unit: 'second' | 'kchar' | 'image';
  paid: boolean;
  kind: 'none' | 'open' | 'paid' | 'sandbox';
  live: boolean;
}
export interface JobStart {
  status: 'queued' | 'blocked';
  jobId: string | null;
  checks: Check[];
}

/** Text of a bilingual check message in the interface language (Pidgin screens read English). */
export const say = (b: Bilingual | undefined, locale: string) => (b ? (locale === 'fr' ? b.fr : b.en) : '');

export const LANG_LABEL: Record<Lang, string> = { en: 'English', fr: 'Français', pcm: 'Pidgin' };

/** Formats people share by messaging (WhatsApp status, chats): exported with the Lite preset by default. */
export const MESSAGING_FAMILIES = new Set(['messaging', 'wa', 'whatsapp']);
export function isMessagingFormat(id: string, family?: string): boolean {
  return id.startsWith('wa-') || (family ? MESSAGING_FAMILIES.has(family) : false);
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
export const xaf = (n: number, locale: string) =>
  `${new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB').format(Math.round(n))} XAF`;

// ── Current design / template / video, remembered per workspace across Studio tabs ─────────────────────────────
type Slot = 'design' | 'template' | 'video';
const PARAM: Record<Slot, string> = { design: 'design', template: 'template', video: 'video' };
const VALID: Record<Slot, RegExp> = {
  design: /^[0-9a-f-]{36}$/i,
  video: /^[0-9a-f-]{36}$/i,
  template: /^TPL-[A-Z]{3}-A\d{1,2}-\d{3}$/,
};
const keyOf = (s: Slot) => `md_studio_${s}_${readCookie(PREF.workspace) ?? 'none'}`;
const listeners = new Set<() => void>();
function current(s: Slot): string | null {
  if (typeof window === 'undefined') return null;
  const fromUrl = new URLSearchParams(window.location.search).get(PARAM[s]);
  if (fromUrl && VALID[s].test(fromUrl)) {
    sessionStorage.setItem(keyOf(s), fromUrl);
    return fromUrl;
  }
  return sessionStorage.getItem(keyOf(s));
}
export function setCurrent(s: Slot, id: string | null) {
  if (id) sessionStorage.setItem(keyOf(s), id);
  else sessionStorage.removeItem(keyOf(s));
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** The open design, template or video: null while server-rendering, then the stored id once hydrated. */
export function useCurrent(s: Slot): { id: string | null; ready: boolean } {
  const id = useSyncExternalStore(
    subscribe,
    () => current(s),
    () => null,
  );
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return { id, ready };
}

// ── Undo history (50 steps) ─────────────────────────────────────────────────────────────────────────────────────
export const UNDO_STEPS = 50;
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}
export function historyInit<T>(v: T): History<T> {
  return { past: [], present: v, future: [] };
}
export function historyPush<T>(h: History<T>, v: T, limit = UNDO_STEPS): History<T> {
  if (Object.is(v, h.present)) return h;
  return { past: [...h.past, h.present].slice(-limit), present: v, future: [] };
}
export function historyUndo<T>(h: History<T>): History<T> {
  const prev = h.past.at(-1);
  return prev === undefined
    ? h
    : { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] };
}
export function historyRedo<T>(h: History<T>): History<T> {
  const [next, ...rest] = h.future;
  return next === undefined ? h : { past: [...h.past, h.present], present: next, future: rest };
}

/**
 * Autosave: saves `value` 5 seconds after the last change and immediately on blur (focus leaving the editor or the
 * page being hidden). `save` gets the latest value; one save runs at a time and a change during a save is saved next.
 */
export const AUTOSAVE_MS = 5_000;
export function useAutosave<T>(value: T, dirty: boolean, save: (v: T) => Promise<void>) {
  const latest = useRef(value);
  const saving = useRef<Promise<void> | null>(null);
  const pending = useRef(false);
  const saveRef = useRef(save);
  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const dirtyRef = useRef(dirty);
  const lastSaved = useRef<T | null>(null);
  const [phase, setPhase] = useState<'idle' | 'saving' | 'error'>('idle');
  useEffect(() => {
    latest.current = value;
    dirtyRef.current = dirty;
    saveRef.current = save;
    flushRef.current = () => {
      if (saving.current) {
        pending.current = true;
        return saving.current;
      }
      // Nothing to save: no request (a flush before Brand Check or export must not bump the version).
      if (!dirtyRef.current || Object.is(latest.current, lastSaved.current)) return Promise.resolve();
      setPhase('saving');
      const snapshot = latest.current;
      const run = saveRef
        .current(snapshot)
        .then(
          () => {
            lastSaved.current = snapshot;
            setPhase('idle');
          },
          () => setPhase('error'),
        )
        .finally(() => {
          saving.current = null;
          if (pending.current) {
            pending.current = false;
            void flushRef.current();
          }
        });
      saving.current = run;
      return run;
    };
  });
  const flush = useCallback(() => flushRef.current(), []);
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [value, dirty, flush]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && dirtyRef.current) void flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [flush]);
  /** Call from onBlur of the editor area. */
  const onBlur = useCallback(() => {
    if (dirtyRef.current) void flush();
  }, [flush]);
  const state: 'saved' | 'dirty' | 'saving' | 'error' =
    phase === 'saving' ? 'saving' : phase === 'error' ? 'error' : dirty ? 'dirty' : 'saved';
  return { state, flush, onBlur };
}
