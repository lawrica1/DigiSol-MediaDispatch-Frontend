import type { NextRequest } from 'next/server';
import { clientIpHeaders, SPOOFABLE } from '@/lib/gateway';

/**
 * Same-origin gateway to the API, read at runtime so one web image serves every environment.
 * In production the edge proxy (Caddy / Cloudflare Tunnel ingress) routes /api/* straight to the API and this handler is not hit;
 * it keeps cookies first-party in development, tests and single-host installs.
 */
export const dynamic = 'force-dynamic';

const HOP = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-connection',
  'te',
  'trailer',
  'host',
  'content-length',
]);

async function forward(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const base = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
  const { path } = await ctx.params;
  // Only plain segments: no dot segments that a URL parser would collapse to escape /api.
  if (path.some((p) => p === '.' || p === '..' || p.includes('/') || p.includes('\\'))) {
    return Response.json({ error: { code: 'not_found', message: 'Not found' } }, { status: 404 });
  }
  const url = `${base}/api/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const headers = new Headers();
  req.headers.forEach((v, k) => {
    if (!HOP.has(k) && !SPOOFABLE.has(k)) headers.set(k, v);
  });
  for (const [k, v] of Object.entries(clientIpHeaders(req.headers))) headers.set(k, v);
  headers.set('x-forwarded-host', req.headers.get('host') ?? '');
  headers.set('x-forwarded-proto', req.nextUrl.protocol.replace(':', ''));
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: req.method,
      headers,
      body: hasBody ? req.body : undefined,
      redirect: 'manual',
      cache: 'no-store',
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);
  } catch {
    return Response.json(
      {
        error: {
          code: 'provider_unavailable',
          message: 'The service is unavailable. Please try again shortly.',
        },
      },
      { status: 503 },
    );
  }
  const out = new Headers();
  upstream.headers.forEach((v, k) => {
    // fetch() already decoded the body, so the encoding and length headers no longer apply.
    if (!HOP.has(k) && k !== 'content-encoding' && k !== 'set-cookie') out.set(k, v);
  });
  for (const c of upstream.headers.getSetCookie()) out.append('set-cookie', c);
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  });
}

export {
  forward as GET,
  forward as POST,
  forward as PUT,
  forward as PATCH,
  forward as DELETE,
  forward as HEAD,
};
