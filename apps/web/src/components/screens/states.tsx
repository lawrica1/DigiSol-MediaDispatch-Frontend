'use client';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/alert';
import type { ApiError } from '@/lib/api';

export function Loading() {
  const t = useTranslations('screens');
  return (
    <p role="status" className="py-6 text-sm text-ink-soft">
      {t('loading')}
    </p>
  );
}
export function Failed({ error }: { error: ApiError }) {
  return <Alert tone="bad">{error.message}</Alert>;
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-ink-soft">
      {children}
    </p>
  );
}

export function useDate() {
  const t = useTranslations('screens');
  return (d: string | null | undefined) =>
    d
      ? new Intl.DateTimeFormat(document.documentElement.lang || 'en', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Africa/Douala',
        }).format(new Date(d))
      : t('never');
}
