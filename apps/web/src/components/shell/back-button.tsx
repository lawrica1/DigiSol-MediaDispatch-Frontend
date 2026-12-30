'use client';
import { ArrowLeft } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useSyncExternalStore } from 'react';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { BACK_FALLBACK, BACK_ONLY_FROM } from '@/lib/nav';

/** Where Back goes for a screen, remembered for the tab session. */
export const backKey = (screen: string) => `md.back.${screen}`;
const noSubscribe = () => () => {};

/**
 * Returns to the page that linked here with ?from=/module/tab, else to the screen's fallback. The origin is kept in
 * sessionStorage so it survives redirects that come back with their own query (a platform's consent page); a visit
 * with no query at all starts fresh.
 */
export function BackButton({ screen }: { screen: string }) {
  const t = useTranslations('pub');
  const router = useRouter();
  const params = useSearchParams();
  const key = backKey(screen);
  const stored = useSyncExternalStore(
    noSubscribe,
    () => sessionStorage.getItem(key),
    () => null,
  );
  // linked here now, or back from a consent page (its own query, no ?from=) after being linked here
  const linked = params.has('from') || (params.size > 0 && !!stored);
  useEffect(() => {
    const from = params.get('from');
    if (from && /^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(from)) sessionStorage.setItem(key, from);
    else if (!params.size) sessionStorage.removeItem(key);
  }, [key, params]);
  if (BACK_ONLY_FROM.has(screen) && !linked) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      className="mb-3"
      onClick={() =>
        router.push(sessionStorage.getItem(key) ?? BACK_FALLBACK[screen] ?? '/dashboard/overview')
      }
    >
      <ArrowLeft aria-hidden />
      {t('back')}
    </Button>
  );
}
