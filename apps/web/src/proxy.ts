import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { contentSecurityPolicy, mediaOrigins } from './lib/csp';

/** S3/R2 origins of presigned media links (MEDIA_ORIGINS, comma separated). */
const MEDIA = mediaOrigins(process.env.MEDIA_ORIGINS);
/** GOOGLE_MAPS_ENABLED=true when the API has a Maps browser key: allows Google's map tiles and API calls. */
const MAPS = process.env.GOOGLE_MAPS_ENABLED === 'true';
const DEV_AUTO_LOGIN = process.env.DEV_AUTO_LOGIN === 'true' && process.env.NODE_ENV !== 'production';

const intl = createMiddleware(routing);

/** Pages that work without a session (sign-in flows and guest review links). */
const PUBLIC_PAGE =
  /^\/(?:auth\/callback|forgot-password|invite|login(?:\/mfa)?|magic-link|magic|reset-password|setup-2fa|signup|verify-email|review\/[^/]+)\/?$/;
/** Any of these means a session may exist (the access token may need a refresh); the app layout then decides. */
const SESSION_HINTS = [
  '__Host-md_at',
  '__Secure-md_at',
  'md_at',
  '__Host-md_csrf',
  '__Secure-md_csrf',
  'md_csrf',
];

/**
 * Sends people without any session cookie straight to sign-in with a bare redirect, before any page renders, so an
 * app page never streams its shell to a visitor who is not signed in.
 */
function earlyRedirect(request: NextRequest): URL | null {
  const m = /^\/(en|fr)(\/.*)?$/.exec(request.nextUrl.pathname);
  if (!m) return null;
  const [, locale, rest = '/'] = m;
  const signedOut = !SESSION_HINTS.some((n) => request.cookies.has(n));
  // Development only: the API's /api/auth/dev-login (DEV_AUTO_LOGIN_EMAIL) signs in without a password.
  if (DEV_AUTO_LOGIN && (rest === '/login' || (signedOut && !PUBLIC_PAGE.test(rest)))) {
    const back =
      rest === '/login' || rest === '/'
        ? (request.nextUrl.searchParams.get('returnTo') ?? '/dashboard')
        : rest + request.nextUrl.search;
    return new URL(`/api/auth/dev-login?returnTo=${encodeURIComponent(`/${locale}${back}`)}`, request.url);
  }
  if (rest === '/' || rest === '')
    return new URL(signedOut ? `/${locale}/login` : `/${locale}/dashboard`, request.url);
  if (!signedOut || PUBLIC_PAGE.test(rest)) return null;
  const back = rest + request.nextUrl.search;
  return new URL(`/${locale}/login?returnTo=${encodeURIComponent(back)}`, request.url);
}

/** Locale routing plus a per-request CSP nonce (Next reads it from the request CSP header and stamps its own scripts). */
export default function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const https =
    (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '')) === 'https';
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === 'development', https, MEDIA, MAPS);
  request.headers.set('x-nonce', nonce);
  request.headers.set('x-md-path', request.nextUrl.pathname + request.nextUrl.search);
  request.headers.set('Content-Security-Policy', csp);
  const early = earlyRedirect(request);
  const response = early ? NextResponse.redirect(early, 307) : intl(request);
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|brand/|fonts/|creative/|demo-media/|.*\\.(?:svg|png|ico|txt|webmanifest)$).*)',
  ],
};
