'use client';
import { useTranslations, useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { api, refreshSession } from '@/lib/api';
import { readCsrfCookie } from '@/lib/cookies';
import type { SessionResult } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { AUTH_FIELD, PasswordInput } from './password-input';
import { pathForStep, safeReturnTo } from './after-sign-in';
import { Turnstile } from './turnstile';
import { useSubmit } from './use-submit';

const PROVIDER_LABEL: Record<string, string> = {
  google: 'Google',
  microsoft: 'Microsoft',
  facebook: 'Facebook',
};

export function LoginForm() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const { busy, error, run } = useSubmit();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [needBot, setNeedBot] = useState(false);
  const [bot, setBot] = useState<string | undefined>();
  const [providers, setProviders] = useState<string[]>([]);
  const onBot = useCallback((tok: string | undefined) => setBot(tok), []);

  const started = useRef(false);
  useEffect(() => {
    // Runs once: next-intl's router is a new object on each render, so it cannot drive this effect.
    if (started.current) return;
    started.current = true;
    // A live refresh cookie means the access token only expired: renew silently and go back.
    if (readCsrfCookie()) void refreshSession().then((ok) => ok && router.replace(returnTo));
    api<string[]>('/auth/oauth/providers', { noRefresh: true })
      .then((r) => setProviders(Array.isArray(r) ? r : []))
      .catch(() => setProviders([]));
  }, [router, returnTo]);

  const oauthError = params.get('error');
  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const r = await api<SessionResult>('/auth/login', {
            method: 'POST',
            body: { email, password, turnstileToken: bot },
            noRefresh: true,
          }).catch((err: unknown) => {
            if ((err as { code?: string }).code === 'bot_check_failed') setNeedBot(true);
            throw err;
          });
          router.replace(pathForStep(r.next, returnTo));
        });
      }}
      className="flex flex-col gap-5"
    >
      {params.get('signedOut') ? <Alert tone="ok">{t('signedOut')}</Alert> : null}
      {oauthError ? (
        <Alert tone="bad">
          {t(oauthError === 'oauth_link_required' ? 'oauthLinkRequired' : 'oauthFailed')}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="bad">{error.code === 'unauthenticated' ? t('wrongCredentials') : error.message}</Alert>
      ) : null}
      <Field label={t('email')} htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder={t('emailPlaceholder')}
          required
          className={AUTH_FIELD}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="password">{t('password')}</Label>
          <Link
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            href="/forgot-password"
          >
            {t('forgot')}
          </Link>
        </div>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          placeholder={t('passwordPlaceholder')}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {needBot ? <Turnstile onToken={onBot} locale={locale} /> : null}
      <Button type="submit" size="lg" className="h-11 w-full" disabled={busy || !email || !password}>
        {busy ? t('signingIn') : t('signIn')}
      </Button>
      <Button variant="outline" size="lg" className="h-11 w-full" asChild>
        <Link href="/magic-link">{t('emailMeLink')}</Link>
      </Button>
      {providers.length ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
            <Separator className="flex-1" />
            {t('orContinueWith')}
            <Separator className="flex-1" />
          </div>
          {providers.map((p) => (
            <Button key={p} variant="outline" size="lg" className="h-11 w-full" asChild>
              <a href={`/api/auth/oauth/${p}/start`}>
                {t('continueWith', { provider: PROVIDER_LABEL[p] ?? p })}
              </a>
            </Button>
          ))}
        </div>
      ) : null}
    </form>
  );
}
