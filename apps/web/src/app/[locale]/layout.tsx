import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { HydrationMark } from '@/components/hydration-mark';
import { routing } from '@/i18n/routing';
import { PREF } from '@/lib/cookies';
import '../globals.css';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: hasLocale(routing.locales, locale) ? locale : 'en',
    namespace: 'app',
  });
  return {
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('tagline'),
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#3d3d7b' };

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const jar = await cookies();
  const theme = jar.get(PREF.theme)?.value === 'dark' ? 'dark' : 'light';
  const lb = jar.get(PREF.lowBandwidth)?.value === '1' ? '1' : '0';
  return (
    <html lang={locale} data-theme={theme} data-lb={lb} suppressHydrationWarning>
      <head>
        {/* A plain link (not a CSS import) so low-bandwidth mode can leave web fonts out entirely. */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        {lb === '1' ? null : <link id="md-fonts" rel="stylesheet" href="/fonts/plex.css" />}
      </head>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <HydrationMark />
      </body>
    </html>
  );
}
