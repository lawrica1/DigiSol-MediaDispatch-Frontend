'use client';
import { startRegistration } from '@simplewebauthn/browser';
import { PASSWORD_MIN } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { TotpSetup } from '@/components/auth/totp-setup';
import { useRouter } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import { toast } from '@/lib/toast';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Field } from '@/components/ui/label';

type Msg = { tone: 'bad'; text: string } | null;

function useAction() {
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      toast(ok);
      return true;
    } catch (e) {
      setMsg({
        tone: 'bad',
        text: e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e),
      });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { msg, busy, run };
}

export function Profile({ me }: { me: Me }) {
  const t = useTranslations('screens');
  const ta = useTranslations('auth');
  const router = useRouter();
  const details = useAction();
  const key = useAction();
  const pw = useAction();
  const [name, setName] = useState(me.name);
  const [locale, setLocale] = useState(me.locale === 'fr' ? 'fr' : 'en');
  const [setup, setSetup] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [pwf, setPwf] = useState({ current: '', next: '' });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('yourDetails')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void details
              .run(() => api('/me', { method: 'PATCH', body: { name, locale } }), t('saved'))
              .then((ok) => ok && router.refresh());
          }}
        >
          {details.msg ? <Alert tone={details.msg.tone}>{details.msg.text}</Alert> : null}
          <Field label={ta('fullName')} htmlFor="p-name">
            <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={ta('email')} htmlFor="p-email">
            <Input id="p-email" value={me.email} readOnly disabled />
          </Field>
          <Field label={t('emailLanguage')} htmlFor="p-locale" hint={t('emailLanguageHint')}>
            <SelectField
              id="p-locale"
              value={locale}
              onChange={(e) => setLocale(e.target.value as 'en' | 'fr')}
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
            </SelectField>
          </Field>
          <Button type="submit" className="self-start" disabled={details.busy || !name.trim()}>
            {t('save')}
          </Button>
        </form>
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <CardTitle>{t('twoFactor')}</CardTitle>
          {me.mfaEnabled ? <Badge tone="ok">{t('on')}</Badge> : <Badge tone="warn">{t('off')}</Badge>}
        </div>
        {me.mfaEnabled ? (
          <p className="mt-2 text-sm text-ink-soft">{t('twoFactorOn')}</p>
        ) : setup ? (
          <div className="mt-3">
            <TotpSetup
              onDone={() => {
                setSetup(false);
                router.refresh();
              }}
            />
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-ink-soft">{t('twoFactorOff')}</p>
            <Button className="mt-3" onClick={() => setSetup(true)}>
              {ta('turnOn2fa')}
            </Button>
          </>
        )}
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="text-sm font-semibold text-foreground">{t('securityKeys')}</h4>
          <p className="mt-1 text-sm text-ink-soft">{t('securityKeysIntro')}</p>
          {key.msg ? (
            <Alert tone={key.msg.tone} className="mt-2">
              {key.msg.text}
            </Alert>
          ) : null}
          <form
            method="post"
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void key.run(async () => {
                const options = await api<Record<string, unknown>>('/auth/webauthn/register/options', {
                  method: 'POST',
                });
                const response = await startRegistration({ optionsJSON: options as never });
                await api('/auth/webauthn/register/verify', {
                  method: 'POST',
                  body: { name: keyName.trim() || t('securityKey'), response },
                });
              }, t('keyAdded'));
            }}
          >
            <div className="min-w-[12rem] flex-1">
              <Field label={t('keyName')} htmlFor="k-name">
                <Input
                  id="k-name"
                  maxLength={60}
                  placeholder={t('keyNamePlaceholder')}
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                />
              </Field>
            </div>
            <Button className="ml-auto" type="submit" variant="outline" disabled={key.busy}>
              {t('addSecurityKey')}
            </Button>
          </form>
        </div>
      </Card>

      <Card className="lg:col-span-2">
        <CardTitle>{t('changePassword')}</CardTitle>
        <form
          method="post"
          className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void pw
              .run(
                () =>
                  api('/auth/password/change', {
                    method: 'POST',
                    body: { currentPassword: pwf.current, newPassword: pwf.next },
                  }),
                t('passwordChanged'),
              )
              .then((ok) => ok && setPwf({ current: '', next: '' }));
          }}
        >
          {pw.msg ? (
            <Alert tone={pw.msg.tone} className="sm:col-span-3">
              {pw.msg.text}
            </Alert>
          ) : null}
          <Field label={t('currentPassword')} htmlFor="pw-cur">
            <Input
              id="pw-cur"
              type="password"
              autoComplete="current-password"
              value={pwf.current}
              onChange={(e) => setPwf({ ...pwf, current: e.target.value })}
            />
          </Field>
          <Field label={ta('newPassword')} htmlFor="pw-new" hint={ta('passwordRule', { min: PASSWORD_MIN })}>
            <Input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              value={pwf.next}
              onChange={(e) => setPwf({ ...pwf, next: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={pw.busy || !pwf.current || pwf.next.length < PASSWORD_MIN}>
            {t('changePassword')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
