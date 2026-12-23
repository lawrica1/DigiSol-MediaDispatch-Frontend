import { toLocale } from '@/i18n/routing';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { GuestReview } from '@/components/screens/engage/guest-review';

/** Public client review page: no account; the link token is the only key (hashed, 7 days, one decision). */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'eng' });
  return {
    title: t('guest.title'),
    referrer: 'no-referrer' as const,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const p = await params;
  setRequestLocale(toLocale(p.locale));
  return <GuestReview token={p.token} />;
}
