'use client';
/**
 * Clients & Portfolio (3.4): internal and client work side by side, never mixed in totals.
 * Contracts, time and ad spend (append-only), and the report files of client workspaces.
 */
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { switchWorkspace } from '@/lib/cookies';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Field, Label } from '@/components/ui/label';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, isoDay, PLATFORMS, toMinor, useAction, useFmt } from './shared';

type Money = { currency: string; amountMinor: number };
interface Side {
  workspaces: number;
  published30d: number;
  pendingApprovals: number;
  openConversations: number;
  hoursThisMonth: number;
}
interface WsRow {
  id: string;
  name: string;
  type: 'internal' | 'client';
  division: string | null;
  costCentre: string | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  published30d: number;
  scheduled: number;
  pendingApprovals: number;
  openConversations: number;
  spendThisMonth: Money[];
  hoursThisMonth: number;
  contract: { name: string; hoursIncluded: number; retainerMinor: number; currency: string } | null;
}
interface Portfolio {
  internal: Side;
  client: Side;
  workspaces: WsRow[];
}
interface Contract {
  id: string;
  workspaceId: string;
  workspaceName: string;
  clientName: string | null;
  name: string;
  startDate: string;
  endDate: string | null;
  retainerMinor: number;
  currency: 'XAF' | 'USD' | 'EUR';
  cycle: 'monthly' | 'quarterly' | 'one_off';
  hoursIncluded: number;
  hoursUsedThisMonth: number;
  overHours: number;
  status: 'draft' | 'active' | 'ended';
  notes: string | null;
}
interface TimeRow {
  id: string;
  workspaceId: string;
  workspaceName: string;
  userName: string;
  date: string;
  minutes: number;
  activity: string;
  billable: boolean;
  mine: boolean;
}
interface SpendRow {
  id: string;
  workspaceId: string;
  workspaceName: string;
  date: string;
  platform: string;
  amountMinor: number;
  currency: string;
  source: string;
  note: string | null;
}
interface TimeSpend {
  month: string;
  time: TimeRow[];
  spend: SpendRow[];
  byWorkspace: {
    id: string;
    name: string;
    type: string;
    minutes: number;
    billableMinutes: number;
    spend: Money[];
  }[];
}

const hours = (m: number) => Math.round((m / 60) * 10) / 10;
const CURRENCIES = ['XAF', 'USD', 'EUR'] as const;

function useMoneyList() {
  const f = useFmt();
  return (list: Money[]) =>
    list.length ? list.map((m) => f.money(m.amountMinor, m.currency)).join(' · ') : '–';
}

function Guard({ me, children }: { me: Me; children: React.ReactNode }) {
  const t = useTranslations('eng');
  return can(me.roles, 'client:manage') ? <>{children}</> : <Empty>{t('noPermission')}</Empty>;
}

function TypeBadge({ type }: { type: string }) {
  const t = useTranslations('eng');
  return <Badge tone={type === 'client' ? 'client' : 'internal'}>{t(`wtype.${type}` as never)}</Badge>;
}

function SideKpis({ title, s }: { title: string; s: Side }) {
  const t = useTranslations('eng');
  const f = useFmt();
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label={t('workspaces')} value={f.num(s.workspaces)} />
        <Kpi label={t('published30')} value={f.num(s.published30d)} />
        <Kpi label={t('pendingApprovals')} value={f.num(s.pendingApprovals)} />
        <Kpi label={t('openConversations')} value={f.num(s.openConversations)} />
        <Kpi label={t('hoursMonth')} value={f.num(s.hoursThisMonth)} />
      </div>
    </Card>
  );
}

function WorkspaceTable({ rows }: { rows: WsRow[] }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const money = useMoneyList();
  if (!rows.length) return <Empty>{t('noWorkspaces')}</Empty>;
  return (
    <Table className="mt-3">
      <thead>
        <tr>
          <Th>{t('workspace')}</Th>
          <Th>{t('published30')}</Th>
          <Th>{t('scheduledCol')}</Th>
          <Th>{t('pendingApprovals')}</Th>
          <Th>{t('openConversations')}</Th>
          <Th>{t('hoursMonth')}</Th>
          <Th>{t('spendMonth')}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((w) => (
          <Tr key={w.id}>
            <Td>
              <span className="font-medium">{w.name}</span> <TypeBadge type={w.type} />
              <p className="text-xs text-ink-soft">
                {w.type === 'client'
                  ? (w.clientName ?? '–')
                  : [w.division, w.costCentre].filter(Boolean).join(' · ') || '–'}
              </p>
            </Td>
            <Td className="font-mono">{f.num(w.published30d)}</Td>
            <Td className="font-mono">{f.num(w.scheduled)}</Td>
            <Td className="font-mono">{f.num(w.pendingApprovals)}</Td>
            <Td className="font-mono">{f.num(w.openConversations)}</Td>
            <Td className="font-mono">
              {f.num(w.hoursThisMonth)}
              {w.contract ? (
                <span className="text-ink-soft"> / {f.num(w.contract.hoursIncluded)}</span>
              ) : null}
            </Td>
            <Td className="font-mono text-xs">{money(w.spendThisMonth)}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Clients › Portfolio Overview: internal and client work in separate totals. */
export function PortfolioOverview({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const res = useResource<Portfolio>(can(me.roles, 'client:manage') ? '/clients/portfolio' : null);
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">{t('portfolioIntro')}</p>
          <SideKpis title={t('internalWork')} s={res.data.internal} />
          <SideKpis title={t('clientWork')} s={res.data.client} />
          <Card>
            <CardTitle>{t('allWorkspacesTitle')}</CardTitle>
            <WorkspaceTable rows={res.data.workspaces} />
          </Card>
        </div>
      ) : null}
    </Guard>
  );
}

/** Clients › Internal Work: DigiSol's own workspaces by division and cost centre. */
export function InternalWork({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const res = useResource<Portfolio>(can(me.roles, 'client:manage') ? '/clients/portfolio' : null);
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data ? (
        <div className="flex flex-col gap-4">
          <SideKpis title={t('internalWork')} s={res.data.internal} />
          <Card>
            <CardTitle>{t('internalWorkspaces')}</CardTitle>
            <WorkspaceTable rows={res.data.workspaces.filter((w) => w.type === 'internal')} />
          </Card>
        </div>
      ) : null}
    </Guard>
  );
}

/** Clients › Client Accounts: client workspaces with their active contract and use this month. */
export function ClientAccounts({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const money = useMoneyList();
  const router = useRouter();
  const res = useResource<Portfolio>(can(me.roles, 'client:manage') ? '/clients/portfolio' : null);
  const open = (id: string) => {
    switchWorkspace(id);
    router.push('/dashboard');
    router.refresh();
  };
  const rows = res.data?.workspaces.filter((w) => w.type === 'client') ?? [];
  const act = useAction();
  type ClientForm = {
    id: string;
    clientName: string;
    name: string;
    email: string;
    phone: string;
    address: string;
  };
  const [form, setForm] = useState<ClientForm | null>(null);
  const save = async () => {
    if (!form) return;
    const body = {
      clientName: form.clientName.trim(),
      name: form.name.trim(),
      clientEmail: form.email.trim() || null,
      clientPhone: form.phone.trim() || null,
      clientAddress: form.address.trim() || null,
    };
    if ((await act.run(`/workspaces/${form.id}`, { method: 'PATCH', body }, t('saved'))) !== null) {
      setForm(null);
      res.reload();
    }
  };
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data && !rows.length ? <Empty>{t('noClients')}</Empty> : null}
      <ActionResult error={act.error} done={act.done} />
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((w) => (
          <Card key={w.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>{w.clientName ?? w.name}</CardTitle>
                <p className="text-xs text-ink-soft">{w.name}</p>
              </div>
              <TypeBadge type="client" />
            </div>
            {form?.id === w.id ? (
              <form
                method="post"
                aria-label={t('editClient')}
                className="mt-3 grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save();
                }}
              >
                <Field label={t('clientName')} htmlFor={`c-client-${w.id}`}>
                  <Input
                    id={`c-client-${w.id}`}
                    required
                    maxLength={160}
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                  />
                </Field>
                <Field label={t('workspace')} htmlFor={`c-name-${w.id}`}>
                  <Input
                    id={`c-name-${w.id}`}
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
                <Field label={t('contactEmail')} htmlFor={`c-email-${w.id}`} hint={t('optional')}>
                  <Input
                    id={`c-email-${w.id}`}
                    type="email"
                    autoComplete="off"
                    maxLength={254}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </Field>
                <Field label={t('phone')} htmlFor={`c-phone-${w.id}`} hint={t('optional')}>
                  <Input
                    id={`c-phone-${w.id}`}
                    type="tel"
                    autoComplete="off"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </Field>
                <Field label={t('address')} htmlFor={`c-address-${w.id}`} hint={t('optional')}>
                  <Input
                    id={`c-address-${w.id}`}
                    autoComplete="off"
                    maxLength={500}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={act.busy}>
                    {t('save')}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setForm(null)}>
                    {t('cancel')}
                  </Button>
                </div>
              </form>
            ) : null}
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {w.clientEmail ? (
                <>
                  <dt className="text-ink-soft">{t('contactEmail')}</dt>
                  <dd className="break-all">
                    <a className="text-info underline" href={`mailto:${w.clientEmail}`}>
                      {w.clientEmail}
                    </a>
                  </dd>
                </>
              ) : null}
              {w.clientPhone ? (
                <>
                  <dt className="text-ink-soft">{t('phone')}</dt>
                  <dd>
                    <a className="text-info underline" href={`tel:${w.clientPhone.replace(/[^+0-9]/g, '')}`}>
                      {w.clientPhone}
                    </a>
                  </dd>
                </>
              ) : null}
              {w.clientAddress ? (
                <>
                  <dt className="text-ink-soft">{t('address')}</dt>
                  <dd className="whitespace-pre-line">{w.clientAddress}</dd>
                </>
              ) : null}
              <dt className="text-ink-soft">{t('contract')}</dt>
              <dd>{w.contract ? w.contract.name : t('noContract')}</dd>
              {w.contract ? (
                <>
                  <dt className="text-ink-soft">{t('retainer')}</dt>
                  <dd className="font-mono">{f.money(w.contract.retainerMinor, w.contract.currency)}</dd>
                </>
              ) : null}
              <dt className="text-ink-soft">{t('hoursMonth')}</dt>
              <dd className="font-mono">
                {f.num(w.hoursThisMonth)}
                {w.contract ? ` / ${f.num(w.contract.hoursIncluded)}` : ''}
              </dd>
              <dt className="text-ink-soft">{t('spendMonth')}</dt>
              <dd className="font-mono text-xs">{money(w.spendThisMonth)}</dd>
              <dt className="text-ink-soft">{t('published30')}</dt>
              <dd className="font-mono">{f.num(w.published30d)}</dd>
              <dt className="text-ink-soft">{t('pendingApprovals')}</dt>
              <dd className="font-mono">{f.num(w.pendingApprovals)}</dd>
            </dl>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => open(w.id)}>
                {t('openWorkspace')}
              </Button>
              {form?.id === w.id ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setForm({
                      id: w.id,
                      clientName: w.clientName ?? '',
                      name: w.name,
                      email: w.clientEmail ?? '',
                      phone: w.clientPhone ?? '',
                      address: w.clientAddress ?? '',
                    })
                  }
                >
                  {t('edit')}
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </Guard>
  );
}

/** Clients › Contracts & Billing: retainers, hours included and used this month. */
export function ContractsBilling({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const allowed = can(me.roles, 'client:manage');
  const res = useResource<Contract[]>(allowed ? '/clients/contracts' : null);
  const port = useResource<Portfolio>(allowed ? '/clients/portfolio' : null);
  const act = useAction();
  const blank = {
    id: null as string | null,
    workspaceId: '',
    name: '',
    startDate: isoDay(new Date()),
    endDate: '',
    retainer: '',
    currency: 'XAF' as Contract['currency'],
    cycle: 'monthly' as Contract['cycle'],
    hoursIncluded: '0',
    status: 'draft' as Contract['status'],
    notes: '',
  };
  const [form, setForm] = useState(blank);
  const clientsWs = port.data?.workspaces.filter((w) => w.type === 'client') ?? [];
  const save = async () => {
    const body = {
      workspaceId: form.workspaceId,
      name: form.name,
      startDate: form.startDate,
      endDate: form.endDate || null,
      retainerMinor: toMinor(form.retainer || '0', form.currency),
      currency: form.currency,
      cycle: form.cycle,
      hoursIncluded: Number(form.hoursIncluded || 0),
      status: form.status,
      notes: form.notes || null,
    };
    const ok = await act.run(
      form.id ? `/clients/contracts/${form.id}` : '/clients/contracts',
      { method: form.id ? 'PUT' : 'POST', body },
      t('saved'),
    );
    if (ok !== null) {
      setForm(blank);
      res.reload();
    }
  };
  const edit = (c: Contract) =>
    setForm({
      id: c.id,
      workspaceId: c.workspaceId,
      name: c.name,
      startDate: c.startDate.slice(0, 10),
      endDate: c.endDate?.slice(0, 10) ?? '',
      retainer: String(c.currency === 'XAF' ? c.retainerMinor : c.retainerMinor / 100),
      currency: c.currency,
      cycle: c.cycle,
      hoursIncluded: String(c.hoursIncluded),
      status: c.status,
      notes: c.notes ?? '',
    });
  return (
    <Guard me={me}>
      <div className="flex flex-col gap-4">
        <Card>
          <CardTitle>{t('contracts')}</CardTitle>
          {res.loading && !res.data ? <Loading /> : null}
          {res.error ? <Failed error={res.error} /> : null}
          {res.data && !res.data.length ? <Empty>{t('noContracts')}</Empty> : null}
          {res.data?.length ? (
            <Table className="mt-3">
              <thead>
                <tr>
                  <Th>{t('contract')}</Th>
                  <Th>{t('dates')}</Th>
                  <Th>{t('retainer')}</Th>
                  <Th>{t('hoursUsed')}</Th>
                  <Th>{t('status')}</Th>
                  <Th>
                    <span className="sr-only">{t('actions')}</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {res.data.map((c) => (
                  <Tr key={c.id}>
                    <Td>
                      <span className="font-medium">{c.name}</span>
                      <p className="text-xs text-ink-soft">{c.clientName ?? c.workspaceName}</p>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">
                      {f.day(c.startDate)} – {c.endDate ? f.day(c.endDate) : t('open')}
                    </Td>
                    <Td className="font-mono">
                      {f.money(c.retainerMinor, c.currency)}
                      <p className="text-xs text-ink-soft">{t(`cycle.${c.cycle}` as never)}</p>
                    </Td>
                    <Td className="font-mono">
                      {f.num(c.hoursUsedThisMonth)} / {f.num(c.hoursIncluded)}
                      {c.overHours > 0 ? (
                        <p>
                          <Badge tone="warn">{t('overHours', { n: f.num(c.overHours) })}</Badge>
                        </p>
                      ) : null}
                    </Td>
                    <Td>
                      <Badge tone={c.status === 'active' ? 'ok' : c.status === 'ended' ? 'navy' : 'warn'}>
                        {t(`kstatus.${c.status}` as never)}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => edit(c)}>
                        {t('edit')}
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ) : null}
        </Card>
        <Card>
          <CardTitle>{form.id ? t('editContract') : t('addContract')}</CardTitle>
          <form
            method="post"
            className="mt-3 grid gap-3 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field label={t('clientWorkspace')} htmlFor="k-ws">
              <Select
                id="k-ws"
                required
                value={form.workspaceId}
                onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}
              >
                <option value="">{t('choose')}</option>
                {clientsWs.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.clientName ?? w.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('name')} htmlFor="k-name">
              <Input
                id="k-name"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={t('startDate')} htmlFor="k-start">
              <Input
                id="k-start"
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </Field>
            <Field label={t('endDate')} htmlFor="k-end" hint={t('optional')}>
              <Input
                id="k-end"
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </Field>
            <Field label={t('retainer')} htmlFor="k-ret">
              <div className="flex gap-2">
                <Input
                  id="k-ret"
                  inputMode="decimal"
                  value={form.retainer}
                  onChange={(e) => setForm({ ...form, retainer: e.target.value })}
                />
                <Select
                  aria-label={t('currency')}
                  className="w-24"
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value as Contract['currency'] })}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </div>
            </Field>
            <Field label={t('cycleLabel')} htmlFor="k-cycle">
              <Select
                id="k-cycle"
                value={form.cycle}
                onChange={(e) => setForm({ ...form, cycle: e.target.value as Contract['cycle'] })}
              >
                {(['monthly', 'quarterly', 'one_off'] as const).map((c) => (
                  <option key={c} value={c}>
                    {t(`cycle.${c}` as never)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('hoursIncluded')} htmlFor="k-hours">
              <Input
                id="k-hours"
                type="number"
                min={0}
                value={form.hoursIncluded}
                onChange={(e) => setForm({ ...form, hoursIncluded: e.target.value })}
              />
            </Field>
            <Field label={t('status')} htmlFor="k-status">
              <Select
                id="k-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Contract['status'] })}
              >
                {(['draft', 'active', 'ended'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`kstatus.${s}` as never)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('notes')} htmlFor="k-notes" hint={t('optional')}>
              <Input
                id="k-notes"
                maxLength={2000}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={act.busy}>
                {t('save')}
              </Button>
              {form.id ? (
                <Button type="button" variant="ghost" onClick={() => setForm(blank)}>
                  {t('cancel')}
                </Button>
              ) : null}
            </div>
          </form>
          <ActionResult error={act.error} done={act.done} />
        </Card>
      </div>
    </Guard>
  );
}

/** Clients › Time & Ad Spend: log time, record spend (append-only), totals per workspace for a month. */
export function TimeAdSpend({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const money = useMoneyList();
  const allowed = can(me.roles, 'client:manage');
  const [month, setMonth] = useState(isoDay(new Date()).slice(0, 7));
  const res = useResource<TimeSpend>(allowed ? `/clients/time-spend?month=${month}` : null);
  const port = useResource<Portfolio>(allowed ? '/clients/portfolio' : null);
  const act = useAction();
  const today = isoDay(new Date());
  const [tf, setTf] = useState({ workspaceId: '', date: today, hours: '1', activity: '', billable: true });
  const [sf, setSf] = useState({
    workspaceId: '',
    date: today,
    platform: 'facebook',
    amount: '',
    currency: 'XAF',
    note: '',
  });
  const ws = port.data?.workspaces ?? [];
  const addTime = async () => {
    const minutes = Math.round(Number(tf.hours.replace(',', '.')) * 60);
    const ok = await act.run(
      '/clients/time',
      {
        method: 'POST',
        body: {
          workspaceId: tf.workspaceId,
          date: tf.date,
          minutes,
          activity: tf.activity,
          billable: tf.billable,
        },
      },
      t('timeLogged'),
    );
    if (ok !== null) {
      setTf({ ...tf, activity: '' });
      res.reload();
    }
  };
  const addSpend = async () => {
    const amountMinor = toMinor(sf.amount, sf.currency);
    const ok = await act.run(
      '/clients/spend',
      {
        method: 'POST',
        body: {
          workspaceId: sf.workspaceId,
          date: sf.date,
          platform: sf.platform,
          amountMinor,
          currency: sf.currency,
          ...(sf.note ? { note: sf.note } : {}),
        },
      },
      t('spendRecorded'),
    );
    if (ok !== null) {
      setSf({ ...sf, amount: '', note: '' });
      res.reload();
    }
  };
  const delTime = async (id: string) => {
    if ((await act.run(`/clients/time/${id}`, { method: 'DELETE' }, t('deleted'))) !== null) res.reload();
  };
  const negative = toMinor(sf.amount || '0', sf.currency) < 0;
  return (
    <Guard me={me}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Label htmlFor="ts-month">{t('month')}</Label>
          <Input
            id="ts-month"
            type="month"
            className="h-9 w-auto"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </div>
        <ActionResult error={act.error} done={act.done} />
        {res.loading && !res.data ? <Loading /> : null}
        {res.error ? <Failed error={res.error} /> : null}
        {res.data ? (
          <Card>
            <CardTitle>{t('byWorkspace')}</CardTitle>
            {!res.data.byWorkspace.length ? (
              <Empty>{t('nothingThisMonth')}</Empty>
            ) : (
              <Table className="mt-3">
                <thead>
                  <tr>
                    <Th>{t('workspace')}</Th>
                    <Th>{t('hours')}</Th>
                    <Th>{t('billableHours')}</Th>
                    <Th>{t('adSpend')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.byWorkspace.map((w) => (
                    <Tr key={w.id}>
                      <Td>
                        {w.name} <TypeBadge type={w.type} />
                      </Td>
                      <Td className="font-mono">{f.num(hours(w.minutes))}</Td>
                      <Td className="font-mono">{f.num(hours(w.billableMinutes))}</Td>
                      <Td className="font-mono text-xs">{money(w.spend)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle>{t('logTime')}</CardTitle>
            <form
              method="post"
              className="mt-3 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void addTime();
              }}
            >
              <Field label={t('workspace')} htmlFor="t-ws">
                <Select
                  id="t-ws"
                  required
                  value={tf.workspaceId}
                  onChange={(e) => setTf({ ...tf, workspaceId: e.target.value })}
                >
                  <option value="">{t('choose')}</option>
                  {ws.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('date')} htmlFor="t-date">
                  <Input
                    id="t-date"
                    type="date"
                    required
                    value={tf.date}
                    max={today}
                    onChange={(e) => setTf({ ...tf, date: e.target.value })}
                  />
                </Field>
                <Field label={t('hours')} htmlFor="t-hours">
                  <Input
                    id="t-hours"
                    inputMode="decimal"
                    required
                    value={tf.hours}
                    onChange={(e) => setTf({ ...tf, hours: e.target.value })}
                  />
                </Field>
              </div>
              <Field label={t('activity')} htmlFor="t-act">
                <Input
                  id="t-act"
                  required
                  maxLength={200}
                  value={tf.activity}
                  onChange={(e) => setTf({ ...tf, activity: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={tf.billable}
                  onChange={(e) => setTf({ ...tf, billable: e.target.checked })}
                />
                {t('billable')}
              </label>
              <Button type="submit" disabled={act.busy || !tf.workspaceId || !tf.activity}>
                {t('logTime')}
              </Button>
            </form>
          </Card>
          <Card>
            <CardTitle>{t('recordSpend')}</CardTitle>
            <form
              method="post"
              className="mt-3 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void addSpend();
              }}
            >
              <Field label={t('workspace')} htmlFor="s-ws">
                <Select
                  id="s-ws"
                  required
                  value={sf.workspaceId}
                  onChange={(e) => setSf({ ...sf, workspaceId: e.target.value })}
                >
                  <option value="">{t('choose')}</option>
                  {ws.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('date')} htmlFor="s-date">
                  <Input
                    id="s-date"
                    type="date"
                    required
                    value={sf.date}
                    max={today}
                    onChange={(e) => setSf({ ...sf, date: e.target.value })}
                  />
                </Field>
                <Field label={t('platform')} htmlFor="s-platform">
                  <Select
                    id="s-platform"
                    value={sf.platform}
                    onChange={(e) => setSf({ ...sf, platform: e.target.value })}
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {PLATFORM_LABEL[p] ?? p}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label={t('amount')} htmlFor="s-amount" hint={t('correctionHint')}>
                <div className="flex gap-2">
                  <Input
                    id="s-amount"
                    inputMode="decimal"
                    required
                    value={sf.amount}
                    onChange={(e) => setSf({ ...sf, amount: e.target.value })}
                  />
                  <Select
                    aria-label={t('currency')}
                    className="w-24"
                    value={sf.currency}
                    onChange={(e) => setSf({ ...sf, currency: e.target.value })}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </div>
              </Field>
              <Field label={t('note')} htmlFor="s-note" hint={negative ? t('noteRequired') : t('optional')}>
                <Input
                  id="s-note"
                  maxLength={300}
                  required={negative}
                  value={sf.note}
                  onChange={(e) => setSf({ ...sf, note: e.target.value })}
                />
              </Field>
              <Button
                type="submit"
                disabled={act.busy || !sf.workspaceId || !sf.amount || (negative && !sf.note)}
              >
                {t('recordSpend')}
              </Button>
            </form>
          </Card>
        </div>
        {res.data?.time.length ? (
          <Card>
            <CardTitle>{t('timeEntries')}</CardTitle>
            <Table className="mt-3">
              <thead>
                <tr>
                  <Th>{t('date')}</Th>
                  <Th>{t('workspace')}</Th>
                  <Th>{t('person')}</Th>
                  <Th>{t('activity')}</Th>
                  <Th>{t('hours')}</Th>
                  <Th>
                    <span className="sr-only">{t('actions')}</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {res.data.time.map((x) => (
                  <Tr key={x.id}>
                    <Td className="whitespace-nowrap text-xs">{f.day(x.date)}</Td>
                    <Td>{x.workspaceName}</Td>
                    <Td>{x.userName}</Td>
                    <Td>
                      {x.activity} {!x.billable ? <Badge tone="navy">{t('nonBillable')}</Badge> : null}
                    </Td>
                    <Td className="font-mono">{f.num(hours(x.minutes))}</Td>
                    <Td className="text-right">
                      {x.mine ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={act.busy}
                          onClick={() => void delTime(x.id)}
                        >
                          {t('delete')}
                        </Button>
                      ) : null}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        ) : null}
        {res.data?.spend.length ? (
          <Card>
            <CardTitle>{t('spendEntries')}</CardTitle>
            <Table className="mt-3">
              <thead>
                <tr>
                  <Th>{t('date')}</Th>
                  <Th>{t('workspace')}</Th>
                  <Th>{t('platform')}</Th>
                  <Th>{t('amount')}</Th>
                  <Th>{t('source')}</Th>
                </tr>
              </thead>
              <tbody>
                {res.data.spend.map((x) => (
                  <Tr key={x.id}>
                    <Td className="whitespace-nowrap text-xs">{f.day(x.date)}</Td>
                    <Td>{x.workspaceName}</Td>
                    <Td>{PLATFORM_LABEL[x.platform as keyof typeof PLATFORM_LABEL] ?? x.platform}</Td>
                    <Td className={`font-mono ${x.amountMinor < 0 ? 'text-bad' : ''}`}>
                      {f.money(x.amountMinor, x.currency)}
                      {x.note ? <p className="font-sans text-xs text-ink-soft">{x.note}</p> : null}
                    </Td>
                    <Td>
                      {t.has(`ssource.${x.source}` as never) ? t(`ssource.${x.source}` as never) : x.source}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        ) : null}
      </div>
    </Guard>
  );
}

interface ClientReportsData {
  workspaces: { id: string; name: string; clientName: string | null }[];
  reports: {
    id: string;
    workspaceId: string;
    workspaceName: string;
    name: string;
    scheduleCron: string | null;
    nextRunAt: string | null;
    lastRunAt: string | null;
    recipients: number;
    format: string;
  }[];
  runs: {
    id: string;
    workspaceId: string;
    workspaceName: string;
    reportId: string | null;
    format: string;
    status: string;
    createdAt: string;
    finishedAt: string | null;
  }[];
}

/** Clients › Client Reports: scheduled reports and report files across client workspaces. */
export function ClientReports({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const router = useRouter();
  const res = useResource<ClientReportsData>(can(me.roles, 'client:manage') ? '/clients/reports' : null);
  const stamp = (d: string | null) =>
    d ? new Intl.DateTimeFormat(f.tag, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d)) : '–';
  const open = (workspaceId: string) => {
    switchWorkspace(workspaceId);
    router.push('/analytics/report-builder-scheduled-reports');
    router.refresh();
  };
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle>{t('scheduledReports')}</CardTitle>
            {!res.data.reports.length ? (
              <Empty>{t('noClientReports')}</Empty>
            ) : (
              <Table className="mt-3">
                <thead>
                  <tr>
                    <Th>{t('report')}</Th>
                    <Th>{t('workspace')}</Th>
                    <Th>{t('format')}</Th>
                    <Th>{t('recipients')}</Th>
                    <Th>{t('nextRun')}</Th>
                    <Th>
                      <span className="sr-only">{t('actions')}</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.reports.map((r) => (
                    <Tr key={r.id}>
                      <Td className="font-medium">{r.name}</Td>
                      <Td>{r.workspaceName}</Td>
                      <Td className="uppercase">{r.format}</Td>
                      <Td className="font-mono">{f.num(r.recipients)}</Td>
                      <Td className="whitespace-nowrap text-xs">
                        {r.scheduleCron ? stamp(r.nextRunAt) : t('onDemand')}
                      </Td>
                      <Td className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => open(r.workspaceId)}>
                          {t('openWorkspace')}
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardTitle>{t('recentFiles')}</CardTitle>
            {!res.data.runs.length ? (
              <Empty>{t('noRuns')}</Empty>
            ) : (
              <Table className="mt-3">
                <thead>
                  <tr>
                    <Th>{t('when')}</Th>
                    <Th>{t('workspace')}</Th>
                    <Th>{t('format')}</Th>
                    <Th>{t('status')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.runs.map((r) => (
                    <Tr key={r.id}>
                      <Td className="whitespace-nowrap text-xs">{stamp(r.finishedAt ?? r.createdAt)}</Td>
                      <Td>{r.workspaceName}</Td>
                      <Td className="uppercase">{r.format}</Td>
                      <Td>
                        <Badge tone={r.status === 'done' ? 'ok' : r.status === 'failed' ? 'bad' : 'navy'}>
                          {t(`rstatus.${r.status}` as never)}
                        </Badge>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
            <p className="mt-2 text-xs text-ink-faint">{t('clientFilesNote')}</p>
          </Card>
        </div>
      ) : null}
    </Guard>
  );
}
