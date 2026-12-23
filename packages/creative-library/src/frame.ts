import type { AuditResult } from './checks.js';
import type { Format, Master } from './types.js';

export interface FrameArgs {
  master: Master;
  format: Format;
  frame: number;
  lang: string;
  variant: string;
  /** slot key -> image URL (data: URL in the export worker) */
  photos: Record<string, string>;
  /** client logo URL for Ad Studio masters */
  logoUrl: string | null;
  /** overlay SVG markup produced by overlaySvg() (escaped, palette colours only) */
  overlay: string | null;
  audit: boolean;
}

export interface FrameResult {
  W: number;
  H: number;
  audit: AuditResult | null;
  log: string;
}

/**
 * Draws one frame into `host` with the audited renderer (window.CS4), places real photos and the client logo,
 * adds the doodle overlay and optionally runs the Brand Check audit (window.CS4Audit).
 *
 * Self-contained on purpose: the export worker passes this function to Chromium (page.evaluate), so it must not
 * reference anything outside its own body.
 */
export function renderFrame(host: HTMLElement, a: FrameArgs): FrameResult {
  const w = window as unknown as {
    CS4: { build: (h: HTMLElement, M: Master, f: Format, i: number, l: string, v: string) => HTMLElement };
    CS4Audit?: (cv: HTMLElement) => AuditResult;
  };
  host.textContent = '';
  const cv = w.CS4.build(host, a.master, a.format, a.frame, a.lang, a.variant);
  cv.dataset.lang = a.lang;
  for (const [slot, url] of Object.entries(a.photos)) {
    cv.querySelectorAll<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`).forEach((ph) => {
      ph.querySelectorAll('.ph-plate').forEach((p) => p.remove());
      ph.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`;
      ph.style.backgroundSize = 'cover';
      ph.style.backgroundPosition = 'center';
      ph.classList.add('ph-real');
    });
  }
  if (a.logoUrl) {
    cv.querySelectorAll<HTMLElement>('.k-logo').forEach((k) => {
      const svg = k.querySelector('svg');
      const img = document.createElement('img');
      img.src = a.logoUrl!;
      img.alt = 'Client logo';
      img.style.height = svg ? `${svg.getAttribute('height')}px` : '48px';
      img.style.width = 'auto';
      img.style.display = 'block';
      k.textContent = '';
      k.appendChild(img);
      delete k.dataset.placeholder;
    });
  }
  if (a.overlay) {
    const box = document.createElement('div');
    box.className = 'md-overlay-host';
    box.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
    // nosemgrep -- reviewed: overlaySvg output: numbers, palette colours and escaped text only
    box.innerHTML = a.overlay;
    cv.appendChild(box);
  }
  return {
    W: cv.offsetWidth,
    H: cv.offsetHeight,
    audit: a.audit && w.CS4Audit ? w.CS4Audit(cv) : null,
    log: cv.dataset.log ?? '',
  };
}
