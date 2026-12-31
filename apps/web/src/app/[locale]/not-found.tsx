import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('errors');
  return (
    <main className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-2xl font-semibold text-foreground">{t('notFoundTitle')}</h1>
      <p className="mt-2 text-ink-soft">{t('notFoundBody')}</p>
      <Link className="mt-6 inline-block font-semibold text-info underline" href="/dashboard">
        {t('backHome')}
      </Link>
    </main>
  );
}
