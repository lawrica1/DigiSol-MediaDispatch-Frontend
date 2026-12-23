'use client';
import { useEffect, useRef, useState } from 'react';
import type { AuditResult, Format, Master } from '@md/creative-library/shared';
import { overlaySvg, type OverlayNode } from '@md/creative-library/shared';

/**
 * Loads the audited Phase 4 renderer once per page: its stylesheet and font files from /creative (made by
 * scripts/creative-assets.mjs from the library package), then the renderer and the Brand Check audit themselves.
 * The same code renders in the export worker, so the editor shows exactly what is exported.
 */
let loading: Promise<typeof import('@md/creative-library/browser')> | null = null;
export function loadRenderer() {
  loading ??= (async () => {
    if (!document.getElementById('md-creative-css')) {
      const link = document.createElement('link');
      link.id = 'md-creative-css';
      link.rel = 'stylesheet';
      link.href = '/creative/renderer.css';
      await new Promise<void>((ok, fail) => {
        link.onload = () => ok();
        link.onerror = () => fail(new Error('renderer styles did not load'));
        document.head.appendChild(link);
      });
    }
    await Promise.all(
      [
        "400 20px 'CS Plex Sans'",
        "700 20px 'CS Plex Sans'",
        "500 20px 'CS Plex Mono'",
        "600 20px 'CS Plex Mono'",
      ].map((f) => document.fonts.load(f)),
    );
    const mod = await import('@md/creative-library/browser');
    mod.ensureRenderer('/creative/logo.svg');
    return mod;
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

export interface FrameViewProps {
  /** the master with the design applied (applyDocument) */
  master: Master;
  format: Format;
  frame: number;
  lang: string;
  variant: string;
  photos?: Record<string, string>;
  logoUrl?: string | null;
  overlay?: OverlayNode[];
  /** display width in CSS pixels; the frame keeps its aspect */
  width: number;
  audit?: boolean;
  onAudit?: (r: AuditResult | null, size: { W: number; H: number }) => void;
  label: string;
  className?: string;
  children?: React.ReactNode;
}

/** One frame of a design at its native size, scaled to `width`. Children are laid over it (Doodle Tools). */
export function FrameView(p: FrameViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const frameDef = p.format.frames[p.frame] ?? p.format.frames[0];
  const W = (frameDef?.W as number | undefined) ?? p.format.W;
  const H = (frameDef?.H as number | undefined) ?? p.format.H;
  const scale = p.width / W;
  const onAudit = useRef(p.onAudit);
  useEffect(() => {
    onAudit.current = p.onAudit;
  });
  const photosKey = JSON.stringify(p.photos ?? {});
  const overlayKey = JSON.stringify(p.overlay ?? []);
  useEffect(() => {
    let alive = true;
    loadRenderer()
      .then((mod) => {
        if (!alive || !host.current) return;
        const r = mod.renderFrame(host.current, {
          master: p.master,
          format: p.format,
          frame: p.frame,
          lang: p.lang,
          variant: p.variant,
          photos: JSON.parse(photosKey) as Record<string, string>,
          logoUrl: p.logoUrl ?? null,
          overlay: overlayKey === '[]' ? null : overlaySvg(JSON.parse(overlayKey) as OverlayNode[], W, H),
          audit: !!p.audit,
        });
        setReady(true);
        setErr(null);
        onAudit.current?.(r.audit, { W: r.W, H: r.H });
      })
      .catch((e: unknown) => alive && setErr(String(e)));
    return () => {
      alive = false;
    };
  }, [p.master, p.format, p.frame, p.lang, p.variant, photosKey, overlayKey, p.logoUrl, p.audit, W, H]);
  return (
    <div
      className={`relative overflow-hidden rounded-md border border-line bg-panel ${p.className ?? ''}`}
      style={{ width: Math.round(W * scale), height: Math.round(H * scale) }}
    >
      <div
        ref={host}
        role="img"
        aria-label={p.label}
        aria-busy={!ready}
        style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: W, height: H }}
      />
      {p.children ? (
        <div
          className="absolute inset-0"
          style={{ width: Math.round(W * scale), height: Math.round(H * scale) }}
        >
          {p.children}
        </div>
      ) : null}
      {err ? <p className="absolute inset-x-0 bottom-0 bg-bad-soft p-2 text-xs text-bad">{err}</p> : null}
    </div>
  );
}

/** Width of an element, tracked (for fitting frames into the screen). */
export function useWidth<T extends HTMLElement>(fallback = 480) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Display size that fits a W×H frame inside a box. */
export function fit(W: number, H: number, maxW: number, maxH: number): number {
  return Math.max(60, Math.floor(Math.min(maxW, (maxH * W) / H)));
}
