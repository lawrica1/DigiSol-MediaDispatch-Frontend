/**
 * Browser entry: installs the audited renderer and the Brand Check audit into the page once, then draws frames with
 * renderFrame(). The approved logo is passed in as a URL (the web app serves it from /creative/logo.svg).
 */
import { install as installR4 } from './generated/r4.js';
import { install as installAudit } from './generated/audit.js';

export { renderFrame, type FrameArgs, type FrameResult } from '../frame.js';

let installed = false;
export function ensureRenderer(logoUrl: string): void {
  if (installed || typeof window === 'undefined') return;
  const w = window as unknown as Window & Record<string, unknown>;
  w.CS4_LOGO = logoUrl;
  installR4(w);
  installAudit(w);
  installed = true;
}
