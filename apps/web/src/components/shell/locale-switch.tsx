'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

export function LocaleSwitch() {
  const locale = useLocale();
  const t = useTranslations('shell');
  const router = useRouter();
  const pathname = usePathname();
  const qs = useSearchParams().toString();
  const other = locale === 'en' ? 'fr' : 'en';
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-auto px-2 py-1 tabular-nums text-ink-soft"
      aria-label={`${other.toUpperCase()} · ${t('switchLanguage')}`}
      title={t('switchLanguage')}
      onClick={() => router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { locale: other })}
      lang={other}
    >
      {other.toUpperCase()}
    </Button>
  );
}
