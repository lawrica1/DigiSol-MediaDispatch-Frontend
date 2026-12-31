'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/** The other language, and a function that reopens the current page in it. */
export function useLocaleSwitch() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const qs = useSearchParams().toString();
  const other = locale === 'en' ? 'fr' : 'en';
  return {
    other,
    change: () => router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { locale: other }),
  };
}

export function LocaleSwitch() {
  const t = useTranslations('shell');
  const { other, change } = useLocaleSwitch();
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-auto px-2 py-1 tabular-nums text-ink-soft"
      aria-label={`${other.toUpperCase()} · ${t('switchLanguage')}`}
      title={t('switchLanguage')}
      onClick={change}
      lang={other}
    >
      {other.toUpperCase()}
    </Button>
  );
}
