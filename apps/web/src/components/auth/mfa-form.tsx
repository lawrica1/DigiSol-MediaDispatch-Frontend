'use client';
import { startAuthentication } from '@simplewebauthn/browser';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import type { SessionResult } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { pathForStep, safeReturnTo } from './after-sign-in';
import { AUTH_FIELD } from './password-input';
import { useSubmit } from './use-submit';

export function MfaForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const returnTo = safeReturnTo(useSearchParams().get('returnTo'));
  const { busy, error, run } = useSubmit();
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const done = (r: SessionResult) => router.replace(pathForStep(r.next, returnTo));
  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert tone="bad">{error.message}</Alert> : null}
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () =>
            done(
              await api<SessionResult>('/auth/mfa/verify', {
                method: 'POST',
                body: { code: code.replace(/\s/g, '') },
                noRefresh: true,
              }),
            ),
          );
        }}
      >
        <Field
          label={recovery ? t('recoveryCode') : t('authCode')}
          htmlFor="code"
          hint={recovery ? t('recoveryHint') : t('authCodeHint')}
        >
          <Input
            id="code"
            name="code"
            autoComplete="one-time-code"
            inputMode={recovery ? 'text' : 'numeric'}
            maxLength={recovery ? 20 : 6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className={cn(AUTH_FIELD, 'font-mono tracking-widest')}
          />
        </Field>
        <Button type="submit" size="lg" className="h-11 w-full" disabled={busy || code.length < 6}>
          {t('verify')}
        </Button>
      </form>
      <Button
        variant="link"
        type="button"
        onClick={() => {
          setRecovery(!recovery);
          setCode('');
        }}
      >
        {recovery ? t('useAuthApp') : t('useRecoveryCode')}
      </Button>
      <div className="border-t border-line pt-4">
        <Button
          variant="outline"
          className="w-full"
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const options = await api<Record<string, unknown>>('/auth/webauthn/login/options', {
                method: 'POST',
                noRefresh: true,
              });
              const response = await startAuthentication({ optionsJSON: options as never });
              done(
                await api<SessionResult>('/auth/webauthn/login/verify', {
                  method: 'POST',
                  body: { response },
                  noRefresh: true,
                }),
              );
            })
          }
        >
          {t('useSecurityKey')}
        </Button>
      </div>
    </div>
  );
}
