'use client';
import { startRegistration } from '@simplewebauthn/browser';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { pathForStep, safeReturnTo } from '@/components/auth/after-sign-in';
import { TotpSetup } from '@/components/auth/totp-setup';
import { useSubmit } from '@/components/auth/use-submit';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import type { NextStep, SessionResult } from '@/lib/types';

export function SetupTwoFactor() {
  const t = useTranslations('auth');
  const router = useRouter();
  const returnTo = safeReturnTo(useSearchParams().get('returnTo'));
  const { busy, error, run } = useSubmit();
  const done = (next: NextStep) => router.replace(pathForStep(next, returnTo));
  return (
    <div className="flex flex-col gap-4">
      <TotpSetup onDone={done} />
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        {error ? (
          // The browser reports a closed, refused or timed-out prompt as NotAllowedError, in technical English.
          <Alert tone="bad">{error.code === 'network' ? t('keySetupFailed') : error.message}</Alert>
        ) : null}
        <Button
          variant="outline"
          className="w-full"
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const options = await api<Record<string, unknown>>('/auth/webauthn/register/options', {
                method: 'POST',
              });
              const response = await startRegistration({ optionsJSON: options as never });
              const r = await api<SessionResult>('/auth/webauthn/register/verify', {
                method: 'POST',
                body: { name: t('keyDefaultName'), response },
              });
              done(r.next);
            })
          }
        >
          {t('setupWithKey')}
        </Button>
        <p className="text-xs text-ink-faint">{t('setupWithKeyHint')}</p>
      </div>
    </div>
  );
}
