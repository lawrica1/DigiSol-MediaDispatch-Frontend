import type { NextStep } from '@/lib/types';

/** Only same-app paths are allowed as a return target (no open redirects). */
export function safeReturnTo(raw: string | null | undefined): string {
  if (
    !raw ||
    !raw.startsWith('/') ||
    raw.startsWith('//') ||
    raw.includes('\\') ||
    /^\/(en|fr)?\/?(login|signup)/.test(raw)
  )
    return '/dashboard';
  return raw.replace(/^\/(en|fr)(?=\/|$)/, '') || '/dashboard';
}

export function pathForStep(next: NextStep, returnTo: string): string {
  const q = returnTo !== '/dashboard' ? `?returnTo=${encodeURIComponent(returnTo)}` : '';
  if (next === 'mfa') return `/login/mfa${q}`;
  if (next === 'mfa_setup') return `/setup-2fa${q}`;
  return returnTo;
}
