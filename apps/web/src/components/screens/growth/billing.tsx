'use client';
/**
 * Billing & Subscriptions (3.5): plan and usage with credit purchase (MTN MoMo, Orange Money, cards), saved numbers,
 * invoices and receipts with billing details, the credit ledger and payment history. Organisation level, owner only.
 */
import { can } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Me } from '@/lib/types';
import { api } from '@/lib/api';
import { useQueryValue } from '@/lib/use-query-value';
import { Alert } from '@/components/ui/alert';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, Progress, useAction, useFmt, useSelected } from '../engage/shared';
import {
  CREDIT_KINDS,
  kindLabel,
  newIdempotencyKey,
  payTone,
  SandboxBanner,
  StatusBadge,
  CREDIT_ICONS,
} from './shared';

type Method = 'mtn_momo' | 'orange_money' | 'card';
interface Meter {
  used: number;
  limit: number | null;
  ratio: number | null;
}
interface Overview {
  plan: {
    code: string;
    name: string;
    status: string;
    interval: string;
    periodStart: string | null;
    periodEnd: string | null;
    pricesSet: boolean;
  } | null;
  usage: Record<'workspaces' | 'channels' | 'users' | 'scheduledPosts' | 'aiCredits', Meter>;
  balances: Record<string, number>;
  lowBalance: string[];
  methods: Method[];
  mode: { payments: 'sandbox' | 'live'; taxRate: number };
}
interface Price {
  currency: string;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
}
interface Pack {
  id: string;
  code: string;
  kind: string;
  credits: number;
  sample: boolean;
  purchasable: boolean;
  taxRate: number;
  xaf: Price | null;
  usd: Price | null;
}
interface Payment {
  id: string;
  provider: string;
  method: Method;
  status: string;
  amountMinor: number;
  currency: string;
  payerPhone: string | null;
  checkoutUrl: string | null;
  ussdCode: string | null;
  operator: string | null;
  failureReason: string | null;
  reviewReason: string | null;
  expiresAt: string | null;
  settledAt: string | null;
  createdAt: string;
  invoiceId: string | null;
  sandbox: boolean;
  pack: string | null;
  kind: string | null;
  credits: number | null;
  reference: string | null;
}
interface Saved {
  id: string;
  method: Method;
  label: string;
  phone: string;
  isDefault: boolean;
}
interface Methods {
  saved: Saved[];
  available: Method[];
  cardsVia: string | null;
}
interface Invoice {
  id: string;
  number: string;
  status: string;
  kind: string;
  currency: string;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  issuedAt: string;
  paidAt: string | null;
  pdfReady: boolean;
  sandbox: boolean;
}
interface Profile {
  legalName: string;
  address: string;
  email: string;
  taxId: string;
  locale: 'en' | 'fr';
  lowBalanceAlerts: boolean;
}
interface Ledger {
  balances: Record<string, number>;
  summary: Record<string, { balance: number; added?: number; used?: number }>;
  lines: {
    id: string;
    kind: string;
    delta: number;
    balanceAfter: number;
    reason: string;
    refType: string | null;
    at: string;
  }[];
}

const OPEN = new Set(['initiated', 'pending']);

function useStamp() {
  const f = useFmt();
  return (d: string | null | undefined) =>
    d
      ? new Intl.DateTimeFormat(f.tag, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Africa/Douala',
        }).format(new Date(d))
      : '–';
}

/** Follows an open payment: asks the provider every few seconds until it settles (about 3 minutes at most). */
function usePaymentWatch(id: string | null, onSettled: () => void) {
  const [p, setP] = useState<Payment | null>(null);
  const done = useRef(onSettled);
  useEffect(() => {
    done.current = onSettled;
  });
  useEffect(() => {
    if (!id) return;
    let alive = true;
    let n = 0;
    const tick = async () => {
      try {
        const r = await api<Payment>(`/billing/payments/${id}/refresh`, { method: 'POST' });
        if (!alive) return;
        setP(r);
        if (!OPEN.has(r.status)) return done.current();
      } catch {
        /* keep trying until the window ends */
      }
      if (alive && ++n < 45) timer = setTimeout(() => void tick(), 4000);
    };
    let timer = setTimeout(() => void tick(), 1500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);
  return p;
}

function PaymentState({ p }: { p: Payment }) {
  const t = useTranslations('grw');
  const f = useFmt();
  if (p.status === 'succeeded')
    return (
      <Alert tone="ok">
        {t('paidOk', { credits: f.num(p.credits ?? 0), kind: kindLabel(t, p.kind ?? '') })}
      </Alert>
    );
  if (p.status === 'failed' || p.status === 'expired')
    return (
      <Alert tone="bad">
        {t(p.status === 'failed' ? 'payFailed' : 'payExpired')}
        {p.failureReason ? ` (${p.failureReason})` : ''}
      </Alert>
    );
  if (p.reviewReason) return <Alert tone="warn">{t('payReview')}</Alert>;
  return (
    <Alert tone="info">
      {p.method === 'card' ? t('payCardWaiting') : t('payPushWaiting', { phone: p.payerPhone ?? '' })}
      {p.ussdCode ? (
        <>
          {' '}
          {t('payUssd')} <b className="font-mono">{p.ussdCode}</b>
        </>
      ) : null}
    </Alert>
  );
}

/** Billing › Plan & Usage: plan, usage against limits, balances and buying credits. */
export function PlanUsage({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const locale = useLocale();
  const f = useFmt();
  const res = useResource<Overview>('/billing/overview');
  const packs = useResource<Pack[]>('/billing/packs');
  const methods = useResource<Methods>('/billing/payment-methods');
  const manage = can(me.roles, 'billing:manage');
  const act = useAction();
  const [packCode, setPackCode] = useState('');
  const [method, setMethod] = useState<Method>('mtn_momo');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState('');
  const [watch, setWatch] = useState<string | null>(null);
  const [current, setCurrent] = useState<Payment | null>(null);
  const keyRef = useRef<string>(newIdempotencyKey());
  const live = usePaymentWatch(watch, () => {
    void res.reload();
  });
  const shown = live ?? current;

  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="split" />;
  const o = res.data;
  const pack = packs.data?.find((p) => p.code === packCode) ?? null;
  const price = pack ? (method === 'card' ? (pack.usd ?? pack.xaf) : pack.xaf) : null;

  const buy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pack) return;
    const body = {
      packCode: pack.code,
      method,
      locale: locale === 'fr' ? 'fr' : 'en',
      ...(method === 'card' ? {} : saved ? { savedMethodId: saved } : { phone }),
    };
    const p = await act.run<Payment>('/billing/checkout', {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': keyRef.current },
    });
    if (!p) return;
    keyRef.current = newIdempotencyKey();
    setCurrent(p);
    if (p.method === 'card' && p.checkoutUrl) {
      window.location.assign(p.checkoutUrl);
      return;
    }
    if (OPEN.has(p.status)) setWatch(p.id);
  };

  const meters: [keyof Overview['usage'], string][] = [
    ['workspaces', t('usage.workspaces')],
    ['channels', t('usage.channels')],
    ['users', t('usage.users')],
    ['scheduledPosts', t('usage.scheduledPosts')],
    ['aiCredits', t('usage.aiCredits')],
  ];
  const savedForMethod = (methods.data?.saved ?? []).filter((s) => s.method === method);
  return (
    <div className="mt-4 flex flex-col gap-4">
      <SandboxBanner show={o.mode.payments === 'sandbox'} kind="payments" />
      {o.lowBalance.length ? (
        <Alert tone="warn">
          {t('lowBalance', { kinds: o.lowBalance.map((k) => kindLabel(t, k)).join(', ') })}
        </Alert>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card>
          <CardTitle>{t('yourPlan')}</CardTitle>
          {o.plan ? (
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-ink-soft">{t('plan')}</dt>
              <dd className="font-semibold">{o.plan.name}</dd>
              <dt className="text-ink-soft">{t('statusLabel')}</dt>
              <dd>
                <StatusBadge status={o.plan.status} tone={o.plan.status === 'active' ? 'ok' : 'warn'} />
              </dd>
              <dt className="text-ink-soft">{t('period')}</dt>
              <dd>
                {f.day(o.plan.periodStart)} – {f.day(o.plan.periodEnd)}
              </dd>
            </dl>
          ) : (
            <Empty>{t('noPlan')}</Empty>
          )}
          {o.plan && !o.plan.pricesSet ? (
            <p className="mt-2 text-xs text-ink-faint">{t('pricesPending')}</p>
          ) : null}
        </Card>
        <Card>
          <CardTitle>{t('usageTitle')}</CardTitle>
          <ul className="mt-2 flex flex-col gap-3">
            {meters.map(([k, label]) => {
              const m = o.usage[k];
              return (
                <li key={k} className="text-sm">
                  <div className="flex justify-between">
                    <span>{label}</span>
                    <span className="tabular-nums text-xs text-ink-soft">
                      {f.num(m.used)} / {m.limit === null ? t('unlimited') : f.num(m.limit)}
                    </span>
                  </div>
                  {m.ratio !== null ? <Progress value={m.ratio} label={label} /> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {CREDIT_KINDS.map((k) => (
          <Kpi
            icon={CREDIT_ICONS[k]}
            key={k}
            label={t('balanceOf', { kind: kindLabel(t, k) })}
            value={o.balances[k] ?? 0}
            href={`/billing/credits?kind=${k}`}
          />
        ))}
      </div>
      <Card>
        <CardTitle>{t('buyCredits')}</CardTitle>
        {!manage ? (
          <p className="mt-2 text-sm text-ink-soft">{t('ownerOnly')}</p>
        ) : packs.error ? (
          <Failed error={packs.error} />
        ) : !packs.data ? (
          <Loading />
        ) : (
          <form method="post" className="mt-3 flex flex-col gap-4" onSubmit={(e) => void buy(e)}>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t('choosePack')}</legend>
              <RadioGroup
                name="pack"
                value={packCode}
                onValueChange={setPackCode}
                aria-label={t('choosePack')}
                className="gap-2 sm:grid-cols-2 lg:grid-cols-3"
              >
                {packs.data.map((p) => (
                  <Card
                    as="label"
                    variant="item"
                    key={p.code}
                    className={cn(
                      'flex cursor-pointer flex-col gap-1',
                      packCode === p.code && 'border-navy ring-1 ring-navy',
                      !p.purchasable && 'opacity-60',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <RadioGroupItem value={p.code} disabled={!p.purchasable} />
                      <b>
                        {f.num(p.credits)} {kindLabel(t, p.kind)}
                      </b>
                      {p.sample ? <Badge tone="warn">{t('samplePrice')}</Badge> : null}
                    </span>
                    <span className="tabular-nums text-xs text-ink-soft">
                      {p.xaf ? f.money(p.xaf.totalMinor, 'XAF') : '–'}
                      {p.usd ? ` · ${f.money(p.usd.totalMinor, 'USD')}` : ''}
                    </span>
                  </Card>
                ))}
              </RadioGroup>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t('payWith')} htmlFor="pay-method">
                <SelectField
                  id="pay-method"
                  value={method}
                  onChange={(e) => {
                    setMethod(e.target.value as Method);
                    setSaved('');
                  }}
                >
                  {o.methods.map((m) => (
                    <option key={m} value={m}>
                      {t(`method.${m}` as never)}
                    </option>
                  ))}
                </SelectField>
              </Field>
              {method !== 'card' ? (
                <>
                  {savedForMethod.length ? (
                    <Field label={t('savedNumber')} htmlFor="pay-saved">
                      <SelectField id="pay-saved" value={saved} onChange={(e) => setSaved(e.target.value)}>
                        <option value="">{t('typeNumber')}</option>
                        {savedForMethod.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label} · {s.phone}
                          </option>
                        ))}
                      </SelectField>
                    </Field>
                  ) : null}
                  {!saved ? (
                    <Field
                      label={t('phone')}
                      htmlFor="pay-phone"
                      hint={t('phoneHint')}
                      error={
                        act.error?.fields?.phone ? t(`reason.${act.error.fields.phone}` as never) : undefined
                      }
                    >
                      <Input
                        id="pay-phone"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="6XX XX XX XX"
                        required
                      />
                    </Field>
                  ) : null}
                </>
              ) : (
                <p className="self-end text-xs text-ink-soft">{t('cardNote')}</p>
              )}
            </div>
            {price ? (
              <p className="text-sm">
                {t('total')}: <b>{f.money(price.totalMinor, price.currency)}</b>
                {price.taxMinor ? (
                  <span className="text-xs text-ink-soft">
                    {' '}
                    ({t('inclTax', { tax: f.money(price.taxMinor, price.currency) })})
                  </span>
                ) : null}
              </p>
            ) : null}
            <div>
              <Button type="submit" disabled={!pack || act.busy || (!!shown && OPEN.has(shown.status))}>
                {method === 'card' ? t('payByCard') : t('sendPush')}
              </Button>
            </div>
            <ActionResult error={act.error} />
            {shown ? <PaymentState p={shown} /> : null}
          </form>
        )}
      </Card>
    </div>
  );
}

/** Billing › Payment Methods: saved mobile money numbers and the methods on offer. */
export function PaymentMethods({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const res = useResource<Methods>('/billing/payment-methods');
  const manage = can(me.roles, 'billing:manage');
  const act = useAction();
  const [label, setLabel] = useState('');
  const [phone, setPhone] = useState('');
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="split" />;
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      await act.run(
        '/billing/payment-methods',
        { method: 'POST', body: { label, phone, isDefault: !res.data?.saved.length } },
        t('numberSaved'),
      )
    ) {
      setLabel('');
      setPhone('');
      void res.reload();
    }
  };
  const call = async (path: string, method: 'POST' | 'DELETE', msg: string) => {
    if ((await act.run(path, { method }, msg)) !== null) void res.reload();
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Card>
        <CardTitle>{t('savedNumbers')}</CardTitle>
        {res.data.saved.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('label')}</TableHead>
                <TableHead>{t('method.title')}</TableHead>
                <TableHead>{t('phone')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.saved.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    {s.label} {s.isDefault ? <Badge tone="ok">{t('default')}</Badge> : null}
                  </TableCell>
                  <TableCell>{t(`method.${s.method}` as never)}</TableCell>
                  <TableCell className="tabular-nums">{s.phone}</TableCell>
                  <TableCell className="text-right">
                    {manage ? (
                      <span className="flex justify-end gap-2">
                        {!s.isDefault ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={act.busy}
                            onClick={() =>
                              void call(`/billing/payment-methods/${s.id}/default`, 'POST', t('defaultSet'))
                            }
                          >
                            {t('makeDefault')}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={act.busy}
                          onClick={() =>
                            void call(`/billing/payment-methods/${s.id}`, 'DELETE', t('numberRemoved'))
                          }
                          aria-label={t('removeNamed', { name: s.label })}
                        >
                          {t('remove')}
                        </Button>
                      </span>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noSaved')}</Empty>
        )}
        <ActionResult error={act.error} />
      </Card>
      <div className="flex flex-col gap-4">
        {manage ? (
          <Card>
            <CardTitle>{t('addNumber')}</CardTitle>
            <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void add(e)}>
              <Field label={t('label')} htmlFor="pm-label">
                <Input
                  id="pm-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={60}
                  required
                />
              </Field>
              <Field label={t('phone')} htmlFor="pm-phone" hint={t('phoneHint')}>
                <Input
                  id="pm-phone"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </Field>
              <div>
                <Button type="submit" disabled={act.busy}>
                  {t('save')}
                </Button>
              </div>
            </form>
          </Card>
        ) : null}
        <Card>
          <CardTitle>{t('methodsOffered')}</CardTitle>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {(['mtn_momo', 'orange_money', 'card'] as const).map((m) => (
              <li key={m} className="flex items-center justify-between">
                <span>{t(`method.${m}` as never)}</span>
                {res.data!.available.includes(m) ? (
                  <Badge tone="ok">{t('available')}</Badge>
                ) : (
                  <Badge tone="navy">{t('notYet')}</Badge>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-faint">{t('noAutoDebit')}</p>
        </Card>
      </div>
    </div>
  );
}

/** Billing › Invoices & Receipts: numbered invoices with PDF download, and the details printed on them. */
export function InvoicesReceipts({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const res = useResource<Invoice[]>('/billing/invoices');
  const prof = useResource<Profile>('/billing/profile');
  const manage = can(me.roles, 'billing:manage');
  const act = useAction();
  const [edited, setForm] = useState<Profile | null>(null);
  const form = edited ?? prof.data ?? null;
  const download = async (inv: Invoice) => {
    const r = await act.run<{ ready: boolean; url: string | null }>(`/billing/invoices/${inv.id}/pdf`, {});
    if (!r) return;
    if (r.ready && r.url) window.open(r.url, '_blank', 'noopener');
    else toast(t('pdfPreparing'), 'info');
  };
  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form && (await act.run('/billing/profile', { method: 'PUT', body: form }, t('profileSaved'))))
      void prof.reload();
  };
  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-[3fr_2fr]">
      <Card>
        <CardTitle>{t('invoices')}</CardTitle>
        {res.error ? (
          <Failed error={res.error} />
        ) : !res.data ? (
          <Loading as="table" />
        ) : res.data.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('number')}</TableHead>
                <TableHead>{t('issued')}</TableHead>
                <TableHead>{t('statusLabel')}</TableHead>
                <TableHead className="text-right">{t('total')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="tabular-nums">
                    {i.number} {i.sandbox ? <Badge tone="warn">{t('test')}</Badge> : null}
                  </TableCell>
                  <TableCell>{f.day(i.issuedAt)}</TableCell>
                  <TableCell>
                    <StatusBadge
                      status={i.status}
                      tone={i.status === 'paid' ? 'ok' : i.status === 'void' ? 'bad' : 'warn'}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(i.totalMinor, i.currency)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={act.busy}
                      onClick={() => void download(i)}
                      aria-label={`${t(i.status === 'paid' ? 'downloadReceipt' : 'downloadInvoice')} ${i.number}`}
                    >
                      {t(i.status === 'paid' ? 'downloadReceipt' : 'downloadInvoice')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noInvoices')}</Empty>
        )}
        <ActionResult error={act.error} />
      </Card>
      <Card>
        <CardTitle>{t('billingDetails')}</CardTitle>
        <p className="text-xs text-ink-soft">{t('billingDetailsHelp')}</p>
        {!form ? (
          prof.error ? (
            <Failed error={prof.error} />
          ) : (
            <Loading />
          )
        ) : (
          <form method="post" className="mt-3 flex flex-col gap-3" onSubmit={(e) => void saveProfile(e)}>
            <Field label={t('legalName')} htmlFor="bp-name">
              <Input
                id="bp-name"
                value={form.legalName}
                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                required
                disabled={!manage}
              />
            </Field>
            <Field label={t('address')} htmlFor="bp-address">
              <Input
                id="bp-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                disabled={!manage}
              />
            </Field>
            <Field label={t('billingEmail')} htmlFor="bp-email">
              <Input
                id="bp-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                disabled={!manage}
              />
            </Field>
            <Field label={t('taxId')} htmlFor="bp-tax" hint={t('taxIdHint')}>
              <Input
                id="bp-tax"
                value={form.taxId}
                onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                disabled={!manage}
              />
            </Field>
            <Field label={t('invoiceLanguage')} htmlFor="bp-locale">
              <SelectField
                id="bp-locale"
                value={form.locale}
                onChange={(e) => setForm({ ...form, locale: e.target.value as 'en' | 'fr' })}
                disabled={!manage}
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </SelectField>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.lowBalanceAlerts}
                onCheckedChange={(checked) => setForm({ ...form, lowBalanceAlerts: checked === true })}
                disabled={!manage}
              />
              {t('lowBalanceAlerts')}
            </label>
            {manage ? (
              <div>
                <Button type="submit" disabled={act.busy}>
                  {t('save')}
                </Button>
              </div>
            ) : null}
          </form>
        )}
      </Card>
    </div>
  );
}

/** Billing › Credits: balances by kind and every movement in the ledger. */
export function Credits() {
  const t = useTranslations('grw');
  const f = useFmt();
  const stamp = useStamp();
  const [kind, setKind] = useState<string>(useQueryValue('kind', ['', ...CREDIT_KINDS], ''));
  const res = useResource<Ledger>(`/billing/credits${kind ? `?kind=${kind}` : ''}`);
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="dashboard" />;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {CREDIT_KINDS.map((k) => (
          <Kpi
            icon={CREDIT_ICONS[k]}
            key={k}
            label={t('balanceOf', { kind: kindLabel(t, k) })}
            value={res.data!.balances[k] ?? 0}
            onClick={() => setKind(kind === k ? '' : k)}
            active={kind === k}
            target="ledger"
          />
        ))}
      </div>
      <Card id="ledger">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{t('ledger')}</CardTitle>
          <div className="flex items-center gap-2">
            <Label htmlFor="ledger-kind">{t('kindLabel')}</Label>
            <SelectField
              id="ledger-kind"
              className="h-9 w-auto"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="">{t('all')}</option>
              {CREDIT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kindLabel(t, k)}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
        {res.data.lines.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('kindLabel')}</TableHead>
                <TableHead>{t('reasonLabel')}</TableHead>
                <TableHead className="text-right">{t('change')}</TableHead>
                <TableHead className="text-right">{t('balance')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.lines.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>{stamp(l.at)}</TableCell>
                  <TableCell>{kindLabel(t, l.kind)}</TableCell>
                  <TableCell>
                    {t.has(`ledgerReason.${l.reason}` as never)
                      ? t(`ledgerReason.${l.reason}` as never)
                      : l.reason}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${l.delta < 0 ? 'text-bad' : 'text-ok'}`}>
                    {l.delta > 0 ? '+' : ''}
                    {f.num(l.delta)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(l.balanceAfter)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noLedger')}</Empty>
        )}
      </Card>
    </div>
  );
}

/** Billing › Payment History: every payment, with a refresh for open ones. */
export function PaymentHistory() {
  const t = useTranslations('grw');
  const f = useFmt();
  const stamp = useStamp();
  const [status, setStatus] = useState('');
  const [selected] = useSelected('payment');
  const res = useResource<Payment[]>(`/billing/payments${status ? `?status=${status}` : ''}`);
  const act = useAction();
  const refresh = async (id: string) => {
    if (await act.run(`/billing/payments/${id}/refresh`, { method: 'POST' }, t('statusChecked')))
      void res.reload();
  };
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="table" />;
  const focus = selected ? res.data.find((p) => p.id === selected) : null;
  return (
    <div className="mt-4 flex flex-col gap-4">
      {focus ? <PaymentState p={focus} /> : null}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{t('payments')}</CardTitle>
          <div className="flex items-center gap-2">
            <Label htmlFor="pay-status">{t('statusLabel')}</Label>
            <SelectField
              id="pay-status"
              className="h-9 w-auto"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">{t('all')}</option>
              {['pending', 'succeeded', 'failed', 'expired', 'refunded'].map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}` as never)}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
        {res.data.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('pack')}</TableHead>
                <TableHead>{t('method.title')}</TableHead>
                <TableHead className="text-right">{t('amount')}</TableHead>
                <TableHead>{t('statusLabel')}</TableHead>
                <TableHead>{t('reference')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{stamp(p.createdAt)}</TableCell>
                  <TableCell>
                    {p.credits ? `${f.num(p.credits)} ${kindLabel(t, p.kind ?? '')}` : '–'}{' '}
                    {p.sandbox ? <Badge tone="warn">{t('test')}</Badge> : null}
                  </TableCell>
                  <TableCell>
                    {t(`method.${p.method}` as never)}
                    <span className="block text-xs text-ink-faint">
                      {t(`provider.${p.provider}` as never)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(p.amountMinor, p.currency)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={p.reviewReason ? 'review' : p.status}
                      tone={p.reviewReason ? 'warn' : payTone(p.status)}
                    />
                  </TableCell>
                  <TableCell
                    className="max-w-[12rem] truncate tabular-nums text-xs"
                    title={p.reference ?? ''}
                  >
                    {p.reference ?? '–'}
                  </TableCell>
                  <TableCell className="text-right">
                    {OPEN.has(p.status) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={act.busy}
                        onClick={() => void refresh(p.id)}
                      >
                        {t('checkStatus')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noPayments')}</Empty>
        )}
        <ActionResult error={act.error} />
      </Card>
    </div>
  );
}

/** The sandbox payment page that hosted checkouts (Stripe, Fapshi links) send the payer to. Sandbox only. */
export function SandboxCheckout() {
  const t = useTranslations('grw');
  const locale = useLocale();
  const f = useFmt();
  const raw = useSearchParams().get('ref');
  const ref = raw && /^[A-Za-z0-9_-]{6,80}$/.test(raw) ? raw : '';
  const res = useResource<{
    provider: string;
    paymentId: string;
    amountMinor: number;
    currency: string;
    status: string;
    description: string;
    expiresAt: string;
  }>(ref ? `/billing/sandbox/${ref}` : null);
  const act = useAction();
  const [result, setResult] = useState<Payment | null>(null);
  if (ref === '') return <Alert tone="bad">{t('sandboxBadLink')}</Alert>;
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="cards" />;
  const r = res.data;
  const decide = async (pay: boolean) => {
    const p = await act.run<Payment>(`/billing/sandbox/${ref}`, { method: 'POST', body: { pay } });
    if (p) setResult(p);
  };
  return (
    <div className="mx-auto mt-6 max-w-md">
      <Card>
        <CardTitle>{t('sandboxCheckout')}</CardTitle>
        <SandboxBanner show kind="payments" />
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <dt className="text-ink-soft">{t('providerLabel')}</dt>
          <dd>{t(`provider.${r.provider}` as never)}</dd>
          <dt className="text-ink-soft">{t('amount')}</dt>
          <dd className="tabular-nums">{f.money(r.amountMinor, r.currency)}</dd>
          <dt className="text-ink-soft">{t('description')}</dt>
          <dd>{r.description}</dd>
        </dl>
        {result ? (
          <div className="mt-3 flex flex-col gap-2">
            <PaymentState p={result} />
            <a
              className="text-sm text-info underline"
              href={`/${locale}/billing/payment-history?payment=${result.id}`}
            >
              {t('backToHistory')}
            </a>
          </div>
        ) : (
          <div className="mt-4 flex gap-2">
            <Button disabled={act.busy} onClick={() => void decide(true)}>
              {t('sandboxPay')}
            </Button>
            <Button variant="outline" disabled={act.busy} onClick={() => void decide(false)}>
              {t('sandboxDecline')}
            </Button>
          </div>
        )}
        <ActionResult error={act.error} />
      </Card>
    </div>
  );
}
