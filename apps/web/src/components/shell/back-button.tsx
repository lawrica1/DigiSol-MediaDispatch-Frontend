'use client';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { BACK_FALLBACK } from '@/lib/nav';

/**
 * Returns to the page that linked here with ?from=/module/tab, else to the screen's fallback. The origin is kept in
 * sessionStorage so it survives redirects that come back with their own query (a platform's consent page); a visit
 * with no query at all starts fresh.
 */
export function BackButton({ screen }: { screen: string }) {
  const t = useTranslations('pub');
  const router = useRouter();
  const key = `md.back.${screen}`;
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const from = q.get('from');
    if (from && /^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(from)) sessionStorage.setItem(key, from);
    else if (!q.size) sessionStorage.removeItem(key);
  }, [key]);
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
