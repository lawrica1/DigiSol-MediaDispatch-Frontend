import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LocaleSwitch } from '@/components/shell/locale-switch';

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const t = useTranslations('app');
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center bg-panel px-4 py-10">
      <div className="w-full max-w-[420px] rounded-xl border border-line border-t-4 border-t-navy bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link href="/login" aria-label={t('title')} className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/DigiSol-Group-logo.svg"
              alt="DigiSol Group"
              width={92}
              height={47}
              className="h-10 w-auto dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/DigiSol-Group-logo-mono-white.svg"
              alt="DigiSol Group"
              width={92}
              height={47}
              className="hidden h-10 w-auto dark:block"
            />
            <span className="border-l border-line pl-2 text-sm font-semibold text-navy">MediaDispatch</span>
          </Link>
          <LocaleSwitch />
        </div>
        <h1 className="text-xl font-semibold text-navy">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-ink-soft">{subtitle}</p> : null}
        <div className="mt-5">{children}</div>
      </div>
      {footer ? <div className="mt-4 text-sm text-ink-soft">{footer}</div> : null}
    </main>
  );
}
