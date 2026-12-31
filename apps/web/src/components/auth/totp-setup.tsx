'use client';
import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { NextStep } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { AUTH_FIELD } from './password-input';
import { useSubmit } from './use-submit';

/** Authenticator-app setup: QR + secret, confirm one code, then show the 10 recovery codes once. */
export function TotpSetup({ onDone }: { onDone: (next: NextStep) => void }) {
  const t = useTranslations('auth');
  const { busy, error, run } = useSubmit();
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<{ list: string[]; next: NextStep } | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    void run(async () => {
      const s = await api<{ secret: string; uri: string }>('/auth/totp/setup', { method: 'POST' });
      setSetup({
        ...s,
        qr: await QRCode.toDataURL(s.uri, { margin: 1, width: 192, errorCorrectionLevel: 'M' }),
      });
    });
  }, [run]);

  if (codes)
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="warn">{t('recoveryCodesIntro')}</Alert>
        <ol
          className="grid grid-cols-2 gap-2 rounded-md border border-line bg-panel p-3 tabular-nums text-sm"
          aria-label={t('recoveryCodes')}
        >
          {codes.list.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <Button
          variant="outline"
          type="button"
          onClick={() => {
            const blob = new Blob([`DigiSol MediaDispatch recovery codes\n\n${codes.list.join('\n')}\n`], {
              type: 'text/plain',
            });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'mediadispatch-recovery-codes.txt';
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          {t('downloadCodes')}
        </Button>
        <Button type="button" size="lg" className="h-11 w-full" onClick={() => onDone(codes.next)}>
          {t('savedCodesContinue')}
        </Button>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert tone="bad">{error.message}</Alert> : null}
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
        <li>{t('totpStep1')}</li>
        <li>{t('totpStep2')}</li>
        <li>{t('totpStep3')}</li>
      </ol>
      {setup ? (
        <div className="flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={setup.qr}
            alt={t('qrAlt')}
            width={192}
            height={192}
            className="rounded-md border border-line bg-white p-1"
          />
          <p className="text-xs text-ink-faint">{t('cantScan')}</p>
          <code
            className="break-all rounded bg-panel px-2 py-1 font-mono text-sm tracking-wider"
            data-testid="totp-secret"
          >
            {setup.secret}
          </code>
        </div>
      ) : (
        <p role="status" className="text-sm text-ink-soft">
          {t('working')}
        </p>
      )}
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const r = await api<{ recoveryCodes: string[]; next: NextStep }>('/auth/totp/enable', {
              method: 'POST',
              body: { code },
            });
            setCodes({ list: r.recoveryCodes, next: r.next });
          });
        }}
      >
        <Field label={t('authCode')} htmlFor="totp-code" hint={t('totpCodeHint')}>
          <Input
            id="totp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className={cn(AUTH_FIELD, 'font-mono tracking-widest')}
          />
        </Field>
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full"
          disabled={busy || code.length !== 6 || !setup}
        >
          {t('turnOn2fa')}
        </Button>
      </form>
    </div>
  );
}
