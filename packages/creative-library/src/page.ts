import { readFileSync } from 'node:fs';

/**
 * The standalone page the export worker loads in headless Chromium: fonts, renderer styles, the approved logo,
 * the audited renderer and the Brand Check audit, all inline. The page makes no network requests; every image is
 * passed in as a data: URL. Rendering itself is done by renderFrame() through page.evaluate.
 */
let cached: string | null = null;

const asset = (f: string) => readFileSync(new URL(`../assets/${f}`, import.meta.url), 'utf8');

export function logoDataUrl(): string {
  return `data:image/svg+xml;base64,${Buffer.from(asset('logo.svg')).toString('base64')}`;
}

export function exportPageHtml(): string {
  if (cached) return cached;
  const css = `${asset('fonts.css')}\n${asset('r4.css')}\nhtml,body{margin:0;padding:0;background:transparent}#host{display:inline-block}`;
  // JSON.stringify gives a safe JS string literal; "</" is broken up so no asset can close the script element.
  const logo = JSON.stringify(logoDataUrl()).replace(/<\//g, '<\\/');
  cached = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div id="host"></div>
<script>window.CS4_LOGO=${logo};</script>
<script>${asset('r4.js').replace(/<\/script/gi, '<\\/script')}</script>
<script>${asset('brand-audit.js').replace(/<\/script/gi, '<\\/script')}</script>
</body></html>`;
  return cached;
}

export function rendererCss(): string {
  return asset('r4.css');
}
