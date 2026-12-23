'use client';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyDocument, type DesignDocument, type Format } from '@md/creative-library/shared';
import { api, ApiError } from '@/lib/api';
import {
  historyInit,
  historyPush,
  historyRedo,
  historyUndo,
  setCurrent,
  useAutosave,
  useCurrent,
  type Design,
  type History,
  type TemplateFull,
} from '@/lib/studio';
import { formatOf, useTemplate } from './data';
import type { Msg } from './ui';

/**
 * The design open in the Studio (shared by Canvas Editor, Doodle Tools, Brand Check and Export): its document with a
 * 50-step undo history, autosave every 5 s and on blur, and optimistic versions (a newer copy elsewhere is a 409,
 * which reloads the design and says so instead of overwriting someone's work).
 */
export function useDesign() {
  const t = useTranslations('cs');
  const { id, ready } = useCurrent('design');
  const [design, setDesign] = useState<Design | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [hist, setHist] = useState<History<DesignDocument> | null>(null);
  const [saved, setSaved] = useState<DesignDocument | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const version = useRef(0);

  const load = useCallback(() => {
    if (!id) return Promise.resolve();
    return api<Design>(`/studio/designs/${id}`).then(
      (d) => {
        version.current = d.version;
        setDesign(d);
        setHist(historyInit(d.document));
        setSaved(d.document);
        setError(null);
        if (d.templateCode) setCurrent('template', d.templateCode);
      },
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 404) setCurrent('design', null);
        else setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e)));
      },
    );
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const current = design && design.id === id ? design : null;
  const tpl = useTemplate(current?.templateCode ?? null);
  const doc = current && hist ? hist.present : null;
  const dirty = !!doc && doc !== saved;

  const save = useCallback(
    async (d: DesignDocument | null) => {
      if (!d || !id) return;
      try {
        const out = await api<Design>(`/studio/designs/${id}`, {
          method: 'PUT',
          body: { version: version.current, document: d },
        });
        version.current = out.version;
        setDesign((x) => (x ? { ...out, document: x.document } : out));
        setSaved(d);
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          setMsg({ tone: 'warn', text: t('conflictReloaded') });
          await load();
          return;
        }
        setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
        throw e;
      }
    },
    [id, load, t],
  );
  const auto = useAutosave(doc, dirty, save);

  /** Typing in one field within a second counts as one undo step (`group` names the field). */
  const last = useRef<{ group: string; at: number } | null>(null);
  const update = useCallback((fn: (d: DesignDocument) => DesignDocument, group?: string) => {
    const now = Date.now();
    const merge = !!group && last.current?.group === group && now - last.current.at < 1000;
    last.current = group ? { group, at: now } : null;
    setHist((h) => {
      if (!h) return h;
      const next = fn(h.present);
      return merge && h.past.length ? { ...h, present: next, future: [] } : historyPush(h, next);
    });
  }, []);
  const undo = useCallback(() => setHist((h) => (h ? historyUndo(h) : h)), []);
  const redo = useCallback(() => setHist((h) => (h ? historyRedo(h) : h)), []);

  /** Rename or move to a campaign (saved at once; not part of the undo history). */
  const saveMeta = useCallback(
    async (p: { name?: string; campaign?: string | null }) => {
      if (!id) return;
      await auto.flush();
      const out = await api<Design>(`/studio/designs/${id}`, {
        method: 'PUT',
        body: { version: version.current, ...p },
      });
      version.current = out.version;
      setDesign((x) => (x ? { ...out, document: x.document } : out));
    },
    [id, auto],
  );

  const view = useMemo(() => {
    if (!doc || !tpl.data) return null;
    const format: Format = formatOf(tpl.data, doc.format);
    return { master: applyDocument(tpl.data.master, doc), format };
  }, [doc, tpl.data]);

  return {
    id,
    ready,
    design: current,
    template: tpl.data as TemplateFull | null,
    error: error ?? tpl.error,
    loading: !!id && (!current || tpl.loading || !tpl.data),
    doc,
    view,
    update,
    undo,
    redo,
    canUndo: !!hist?.past.length,
    canRedo: !!hist?.future.length,
    saveState: auto.state,
    flush: auto.flush,
    onBlur: auto.onBlur,
    saveMeta,
    reload: load,
    msg,
    setMsg,
  };
}

/** Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo, while focus is not in a text field. */
export function useUndoKeys(undo: () => void, redo: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
}
