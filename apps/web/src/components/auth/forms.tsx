'use client';
import { PASSWORD_MAX, PASSWORD_MIN } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import type { SessionResult } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { pathForStep, safeReturnTo } from './after-sign-in';
import { AUTH_FIELD, PasswordInput } from './password-input';
import { Turnstile } from './turnstile';
import { useSubmit } from './use-submit';

const linkCls = 'font-medium text-info underline-offset-4 hover:underline';

function useBot() {
  const [bot, setBot] = useState<string | undefined>();
  const onBot = useCallback((tok: string | undefined) => setBot(tok), []);
  return { bot, onBot };
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | undefined;
}) {
  const t = useTranslations('auth');
  return (
    <Field label={label} htmlFor={id} hint={t('passwordRule', { min: PASSWORD_MIN })} error={error}>
      <PasswordInput
        id={id}
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
      />
    </Field>
  );
}

export function SignupForm() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const params = useSearchParams();
  const { busy, error, run } = useSubmit();
  const { bot, onBot } = useBot();
  const [f, setF] = useState({
    name: params.get('name') ?? '',
    email: params.get('email') ?? '',
    organisation: '',
    password: '',
  });
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  if (sent) return <Alert tone="ok">{t('checkEmailVerify', { email: f.email })}</Alert>;
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api('/auth/signup', {
            method: 'POST',
            body: { ...f, locale, turnstileToken: bot },
            noRefresh: true,
          });
          setSent(true);
        });
      }}
    >
      {error ? <Alert tone="bad">{error.message}</Alert> : null}
      <Field label={t('fullName')} htmlFor="name">
        <Input
          id="name"
          className={AUTH_FIELD}
          autoComplete="name"
          required
          value={f.name}
          onChange={set('name')}
        />
      </Field>
      <Field label={t('email')} htmlFor="email" error={error?.fields?.email}>
        <Input
          className={AUTH_FIELD}
          id="email"
          type="email"
          autoComplete="email"
          required
          value={f.email}
          onChange={set('email')}
        />
      </Field>
      <Field label={t('organisation')} htmlFor="organisation" hint={t('organisationHint')}>
        <Input
          className={AUTH_FIELD}
          id="organisation"
          autoComplete="organization"
          required
          value={f.organisation}
          onChange={set('organisation')}
        />
      </Field>
      <PasswordField
        id="password"
        label={t('password')}
        value={f.password}
        onChange={(v) => setF({ ...f, password: v })}
        error={error?.fields?.password}
      />
      <Turnstile onToken={onBot} locale={locale} />
      <Button
        type="submit"
        size="lg"
        className="h-11 w-full"
        disabled={
          busy || f.password.length < PASSWORD_MIN || !f.email || !f.name || f.organisation.length < 2
        }
      >
        {t('createAccount')}
      </Button>
    </form>
  );
}

/** Request form shared by "forgot password" and "email me a sign-in link": both always answer 202. */
export function EmailRequestForm({ kind }: { kind: 'reset' | 'magic' }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const { busy, error, run } = useSubmit();
  const { bot, onBot } = useBot();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  if (sent)
    return <Alert tone="ok">{t(kind === 'reset' ? 'checkEmailReset' : 'checkEmailMagic', { email })}</Alert>;
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(kind === 'reset' ? '/auth/password/forgot' : '/auth/magic-link', {
            method: 'POST',
            body: { email, turnstileToken: bot },
            noRefresh: true,
          });
          setSent(true);
        });
      }}
    >
      {error ? <Alert tone="bad">{error.message}</Alert> : null}
      <Field label={t('email')} htmlFor="email">
        <Input
          className={AUTH_FIELD}
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Turnstile onToken={onBot} locale={locale} />
      <Button type="submit" size="lg" className="h-11 w-full" disabled={busy || !email}>
        {t(kind === 'reset' ? 'sendResetLink' : 'sendSignInLink')}
      </Button>
      <Link href="/login" className={linkCls}>
        {t('backToSignIn')}
      </Link>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const token = useSearchParams().get('token') ?? '';
  const { busy, error, run } = useSubmit();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  if (!token) return <Alert tone="bad">{t('linkInvalid')}</Alert>;
  if (done)
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="ok">{t('passwordReset')}</Alert>
        <Link href="/login" className={linkCls}>
          {t('signIn')}
        </Link>
      </div>
    );
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api('/auth/password/reset', { method: 'POST', body: { token, password }, noRefresh: true });
          setDone(true);
        });
      }}
    >
      {error ? <Alert tone="bad">{error.message}</Alert> : null}
      <PasswordField
        id="password"
        label={t('newPassword')}
        value={password}
        onChange={setPassword}
        error={error?.fields?.password}
      />
      <Button
        type="submit"
        size="lg"
        className="h-11 w-full"
        disabled={busy || password.length < PASSWORD_MIN}
      >
        {t('setPassword')}
      </Button>
    </form>
  );
}

/** Consumes a one-time token from an email link once, then routes on. Used by verify-email and magic links. */
export function TokenLanding({ kind }: { kind: 'verify' | 'magic' }) {
  const t = useTranslations('auth');
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const { error, run } = useSubmit();
  const [ok, setOk] = useState(false);
  const once = useRef(false);
  useEffect(() => {
    if (!token || once.current) return;
    once.current = true;
    void run(async () => {
      if (kind === 'magic') {
        const r = await api<SessionResult>('/auth/magic-link/consume', {
          method: 'POST',
          body: { token },
          noRefresh: true,
        });
        router.replace(pathForStep(r.next, '/dashboard'));
      } else {
        await api('/auth/verify-email', { method: 'POST', body: { token }, noRefresh: true });
        setOk(true);
      }
    });
  }, [token, kind, run, router]);
  if (!token) return <Alert tone="bad">{t('linkInvalid')}</Alert>;
  if (error)
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="bad">{error.message}</Alert>
        <Link href="/login" className={linkCls}>
          {t('backToSignIn')}
        </Link>
      </div>
    );
  if (ok)
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="ok">{t('emailVerified')}</Alert>
        <Link href="/login" className={linkCls}>
          {t('signIn')}
        </Link>
      </div>
    );
  return (
    <p className="text-sm text-ink-soft" role="status">
      {t('working')}
    </p>
  );
}

export function InviteForm() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const { busy, error, run } = useSubmit();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  if (!token) return <Alert tone="bad">{t('linkInvalid')}</Alert>;
  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert tone="bad">{error.message}</Alert> : null}
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const r = await api<SessionResult>('/invitations/signup', {
              method: 'POST',
              body: { token, name, password, locale },
              noRefresh: true,
            });
            router.replace(pathForStep(r.next, '/dashboard'));
          });
        }}
      >
        <Field label={t('fullName')} htmlFor="name">
          <Input
            className={AUTH_FIELD}
            id="name"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <PasswordField
          id="password"
          label={t('password')}
          value={password}
          onChange={setPassword}
          error={error?.fields?.password}
        />
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full"
          disabled={busy || !name || password.length < PASSWORD_MIN}
        >
          {t('acceptAndCreate')}
        </Button>
      </form>
      <div className="border-t border-line pt-4 text-sm">
        <p className="mb-2 text-ink-soft">{t('haveAccount')}</p>
        <Button
          variant="outline"
          className="w-full"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              try {
                await api('/invitations/accept', { method: 'POST', body: { token } });
                router.replace('/dashboard');
              } catch (e) {
                if ((e as { status?: number }).status === 401)
                  router.replace(`/login?returnTo=${encodeURIComponent(`/invite?token=${token}`)}`);
                else throw e;
              }
            })
          }
        >
          {t('acceptSignedIn')}
        </Button>
      </div>
    </div>
  );
}

export function OAuthCallback() {
  const router = useRouter();
  const t = useTranslations('auth');
  const next = useSearchParams().get('next');
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    router.replace(pathForStep(next === 'mfa' || next === 'mfa_setup' ? next : 'done', safeReturnTo(null)));
  }, [next, router]);
  return (
    <p className="text-sm text-ink-soft" role="status">
      {t('working')}
    </p>
  );
}
