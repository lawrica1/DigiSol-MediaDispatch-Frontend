import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LocaleSwitch } from '@/components/shell/locale-switch';

/** Every sign-in page: the form on the right, the brand panel on the left (desktop only). */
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
  const ta = useTranslations('auth');
  return (
    // Reversed: the form sits on the right but stays first for keyboard and screen-reader users.
    <div className="flex min-h-dvh flex-row-reverse bg-background lg:h-dvh">
      <main id="main" className="flex w-full flex-col overflow-y-auto px-6 py-12 lg:w-1/2 lg:px-16">
        <div className="mx-auto my-auto w-full max-w-[400px]">
          <div className="mb-10 flex items-center justify-between gap-3">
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
              <span className="border-l pl-2 text-sm font-semibold text-primary">MediaDispatch</span>
            </Link>
            <LocaleSwitch />
          </div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
          <div className="mt-8">{children}</div>
          {footer ? <p className="mt-8 text-center text-sm text-muted-foreground">{footer}</p> : null}
        </div>
      </main>

      <aside className="hidden w-1/2 p-4 lg:block">
        <div className="relative h-full overflow-hidden rounded-xl bg-[#23264a]">
          {/* Served from /public: the CSP blocks remote images. Left out in low-bandwidth mode. */}
          <div
            aria-hidden
            className="lb-hide absolute inset-0 bg-[url('/brand/login-bg.webp')] bg-cover bg-center"
          />
          {/* Neutral shade so the white text stays readable over the photo. */}
          <div
            aria-hidden
            className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-black/10"
          />
          <div className="absolute inset-x-0 bottom-0 p-10">
            <h2 className="text-2xl font-semibold text-white">{ta('panelTitle')}</h2>
            <p className="mt-2 max-w-md text-white/85">{ta('panelText')}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
