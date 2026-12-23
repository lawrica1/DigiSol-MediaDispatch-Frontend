import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['en', 'fr'],
  defaultLocale: 'en',
  localePrefix: 'always',
  localeCookie: { name: 'md_locale', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' },
});

export type AppLocale = (typeof routing.locales)[number];
/** Narrows a route param to a supported locale (the proxy only routes these two; anything else falls back). */
export function toLocale(value: string): AppLocale {
  return value === 'fr' ? 'fr' : 'en';
}
