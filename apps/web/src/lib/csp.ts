/**
 * Origins that serve workspace media (presigned S3/R2 links): images, video and audio are shown from there and
 * uploads are PUT there directly. Only clean http(s) origins are accepted; anything else is dropped.
 */
export function mediaOrigins(raw: string | undefined): string[] {
  const out = new Set<string>();
  for (const part of (raw ?? '').split(',')) {
    const s = part.trim();
    if (!s) continue;
    try {
      const u = new URL(s);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password)
        out.add(u.origin);
    } catch {
      /* not a URL: ignored */
    }
  }
  return [...out];
}

/**
 * Strict CSP: nonce scripts only, Cloudflare Turnstile allowed, no inline event handlers, no framing. The Maps JavaScript
 * API is loaded by our own (nonced) code, which 'strict-dynamic' permits.
 */
export function contentSecurityPolicy(
  nonce: string,
  dev: boolean,
  https = !dev,
  media: readonly string[] = [],
  maps = false,
): string {
  const m = media.length ? ` ${media.join(' ')}` : '';
  // Google Maps (Audience & Geo) only when a browser key is configured: tiles and API calls come from Google.
  const g = maps ? ' https://maps.googleapis.com https://maps.gstatic.com' : '';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ''}`,
    // Next and React inject style attributes for layout; style-src stays same-origin plus inline attributes only.
    "style-src 'self' 'unsafe-inline'",
    // Pexels: previews in the stock photo search
    `img-src 'self' blob: data:${m}${g} https://images.pexels.com`,
    `media-src 'self' blob:${m}`,
    "font-src 'self'",
    `connect-src 'self'${m}${g}`,
    'frame-src https://challenges.cloudflare.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
