/** Readable preference cookies shared by the server layout and client components. None of them is a secret. */
export const PREF = {
  theme: 'md_theme',
  lowBandwidth: 'md_lb',
  workspace: 'md_ws',
  sidebar: 'md_sb',
} as const;
/** The CSRF cookie: `__Host-md_csrf` over HTTPS (or `__Secure-md_csrf` when shared across subdomains), `md_csrf` on http://localhost. */
export const CSRF_COOKIE_NAMES = ['__Host-md_csrf', '__Secure-md_csrf', 'md_csrf'] as const;

export function readCsrfCookie(): string | undefined {
  for (const n of CSRF_COOKIE_NAMES) {
    const v = readCookie(n);
    if (v) return v;
  }
  return undefined;
}

export function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}

export function writeCookie(name: string, value: string, maxAgeDays = 365): void {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeDays * 86400}; SameSite=Lax${secure}`;
}
