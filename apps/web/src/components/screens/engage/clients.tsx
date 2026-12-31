'use client';
/**
 * Clients & Portfolio (3.4): internal and client work side by side, never mixed in totals.
 * Contracts, time and ad spend (append-only), and the report files of client workspaces.
 */
import { LayoutGrid, Send, ClipboardCheck, MessagesSquare, Clock } from 'lucide-react';
import { can } from '@md/core';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { switchWorkspace } from '@/lib/cookies';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { Badge } from '@/components/ui/badge';
import { confirmAction } from '@/components/ui/confirm';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { slugify } from '../workspaces';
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
  overHours: boolean;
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

/** The card whose figure the workspace table breaks down: that side only, highest first. */
type Focus = { type?: 'internal' | 'client'; by: keyof Side } | null;
function focused(rows: WsRow[], focus: Focus) {
  if (!focus) return rows;
  const { type, by } = focus;
  const side = rows.filter((w) => !type || w.type === type);
  return by === 'workspaces' ? side : side.sort((a, b) => b[by] - a[by]);
}

/** Totals for one side, as plain tiles; `type` adds the Internal/Client badge where both sides are shown. */
function SideKpis({
  s,
  type,
  focus,
  onFocus,
}: {
  s: Side;
  type?: 'internal' | 'client';
  focus: Focus;
  onFocus: (f: Focus) => void;
}) {
  const t = useTranslations('eng');
  const show = (by: keyof Side) => {
    const active = focus?.by === by && focus.type === type;
    return { active, onClick: () => onFocus(active ? null : { type, by }), target: 'workspaces' };
  };
  const tiles = (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      <Kpi icon={LayoutGrid} label={t('workspaces')} value={s.workspaces} {...show('workspaces')} />
      <Kpi icon={Send} label={t('published30')} value={s.published30d} {...show('published30d')} />
      <Kpi
        icon={ClipboardCheck}
        label={t('pendingApprovals')}
        value={s.pendingApprovals}
        {...show('pendingApprovals')}
      />
      <Kpi
        icon={MessagesSquare}
        label={t('openConversations')}
        value={s.openConversations}
        {...show('openConversations')}
      />
      <Kpi icon={Clock} label={t('hoursMonth')} value={s.hoursThisMonth} {...show('hoursThisMonth')} />
    </div>
  );
  if (!type) return tiles;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <TypeBadge type={type} />
      </div>
      {tiles}
    </div>
  );
}

function WorkspaceTable({ rows }: { rows: WsRow[] }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const money = useMoneyList();
  if (!rows.length) return <Empty>{t('noWorkspaces')}</Empty>;
  return (
    <Table id="workspaces">
      <TableHeader>
        <TableRow>
          <TableHead>{t('workspace')}</TableHead>
          <TableHead>{t('published30')}</TableHead>
          <TableHead>{t('scheduledCol')}</TableHead>
          <TableHead>{t('pendingApprovals')}</TableHead>
          <TableHead>{t('openConversations')}</TableHead>
          <TableHead>{t('hoursMonth')}</TableHead>
          <TableHead>{t('spendMonth')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((w) => (
          <TableRow key={w.id}>
            <TableCell>
              <span className="font-medium">{w.name}</span> <TypeBadge type={w.type} />
              <p className="text-xs text-ink-soft">
                {w.type === 'client'
                  ? (w.clientName ?? '–')
                  : [w.division, w.costCentre].filter(Boolean).join(' · ') || '–'}
              </p>
            </TableCell>
            <TableCell className="tabular-nums">{f.num(w.published30d)}</TableCell>
            <TableCell className="tabular-nums">{f.num(w.scheduled)}</TableCell>
            <TableCell className="tabular-nums">{f.num(w.pendingApprovals)}</TableCell>
            <TableCell className="tabular-nums">{f.num(w.openConversations)}</TableCell>
            <TableCell className="tabular-nums">
              {f.num(w.hoursThisMonth, 1)}
              {w.contract ? (
                <span className="text-ink-soft"> / {f.num(w.contract.hoursIncluded)}</span>
              ) : null}
            </TableCell>
            <TableCell className="tabular-nums text-xs">{money(w.spendThisMonth)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Clients › Portfolio Overview: internal and client work in separate totals. */
export function PortfolioOverview({ me }: { me: Me }) {
  const [focus, setFocus] = useState<Focus>(null);
  const t = useTranslations('eng');
  const res = useResource<Portfolio>(can(me.roles, 'client:manage') ? '/clients/portfolio' : null);
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading as="dashboard" /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">{t('portfolioIntro')}</p>
          <SideKpis type="internal" s={res.data.internal} focus={focus} onFocus={setFocus} />
          <SideKpis type="client" s={res.data.client} focus={focus} onFocus={setFocus} />
          <WorkspaceTable rows={focused(res.data.workspaces, focus)} />
        </div>
      ) : null}
    </Guard>
  );
}

/** Clients › Internal Work: DigiSol's own workspaces by division and cost centre. */
export function InternalWork({ me }: { me: Me }) {
  const [focus, setFocus] = useState<Focus>(null);
  const res = useResource<Portfolio>(can(me.roles, 'client:manage') ? '/clients/portfolio' : null);
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading as="dashboard" /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data ? (
        <div className="flex flex-col gap-4">
          <SideKpis s={res.data.internal} focus={focus} onFocus={setFocus} />
          <WorkspaceTable
            rows={focused(
              res.data.workspaces.filter((w) => w.type === 'internal'),
              focus,
            )}
          />
        </div>
      ) : null}
    </Guard>
  );
}

/** Client and workspace name: two workspaces may belong to one client. */
const clientLabel = (client: string | null, workspace: string) =>
  [...new Set([client, workspace])].filter(Boolean).join(' · ');

const NEW = 'new';
/** The slug is internal, so a time suffix keeps it unique without asking the user for one. */
const newSlug = (name: string) => `${slugify(name).slice(0, 30) || 'client'}-${Date.now().toString(36)}`;

/** Clients › Client Accounts: client workspaces with their active contract and use this month. */
export function ClientAccounts({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tp = useTranslations('pub');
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
    const ok =
      form.id === NEW
        ? await act.run(
            '/workspaces',
            { method: 'POST', body: { ...body, type: 'client', slug: newSlug(body.name) } },
            t('saved'),
          )
        : await act.run(`/workspaces/${form.id}`, { method: 'PATCH', body }, t('saved'));
    if (ok !== null) {
      setForm(null);
      res.reload();
      router.refresh(); // the workspace switcher lists clients too
    }
  };
  const close = () => {
    setForm(null);
    act.setError(null);
  };
  const clientForm = (form: ClientForm) => (
    <form
      method="post"
      aria-label={t(form.id === NEW ? 'addClient' : 'editClient')}
      className="mt-3 grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={close}>
        <ArrowLeft aria-hidden />
        {tp('back')}
      </Button>
      <Field label={t('clientName')} htmlFor={`c-client-${form.id}`}>
        <Input
          id={`c-client-${form.id}`}
          required
          maxLength={160}
          value={form.clientName}
          onChange={(e) => setForm({ ...form, clientName: e.target.value })}
        />
      </Field>
      <Field label={t('workspace')} htmlFor={`c-name-${form.id}`}>
        <Input
          id={`c-name-${form.id}`}
          required
          minLength={2}
          maxLength={120}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </Field>
      <Field label={t('contactEmail')} htmlFor={`c-email-${form.id}`} hint={t('optional')}>
        <Input
          id={`c-email-${form.id}`}
          type="email"
          autoComplete="off"
          maxLength={254}
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
      </Field>
      <Field label={t('phone')} htmlFor={`c-phone-${form.id}`} hint={t('optional')}>
        <Input
          id={`c-phone-${form.id}`}
          type="tel"
          autoComplete="off"
          maxLength={30}
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
      </Field>
      <Field label={t('address')} htmlFor={`c-address-${form.id}`} hint={t('optional')}>
        <Input
          id={`c-address-${form.id}`}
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
        <Button type="button" size="sm" variant="ghost" onClick={close}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading as="cards" /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data && !rows.length ? <Empty>{t('noClients')}</Empty> : null}
      <div className="mb-4 flex flex-col gap-4 empty:hidden">
        <ActionResult error={act.error} />
        {form?.id === NEW ? (
          <Card>
            <CardTitle>{t('addClient')}</CardTitle>
            {clientForm(form)}
          </Card>
        ) : res.data ? (
          <Button
            size="sm"
            className="self-end"
            onClick={() => setForm({ id: NEW, clientName: '', name: '', email: '', phone: '', address: '' })}
          >
            {t('addClient')}
          </Button>
        ) : null}
      </div>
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
            {form?.id === w.id ? clientForm(form) : null}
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
                  <dd className="tabular-nums">{f.money(w.contract.retainerMinor, w.contract.currency)}</dd>
                </>
              ) : null}
              <dt className="text-ink-soft">{t('hoursMonth')}</dt>
              <dd className="tabular-nums">
                {f.num(w.hoursThisMonth, 1)}
                {w.contract ? ` / ${f.num(w.contract.hoursIncluded)}` : ''}
              </dd>
              <dt className="text-ink-soft">{t('spendMonth')}</dt>
              <dd className="tabular-nums text-xs">{money(w.spendThisMonth)}</dd>
              <dt className="text-ink-soft">{t('published30')}</dt>
              <dd className="tabular-nums">{f.num(w.published30d)}</dd>
              <dt className="text-ink-soft">{t('pendingApprovals')}</dt>
              <dd className="tabular-nums">{f.num(w.pendingApprovals)}</dd>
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
  const tp = useTranslations('pub');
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
  const [form, setForm] = useState<typeof blank | null>(null);
  const close = () => {
    setForm(null);
    act.setError(null);
  };
  const clientsWs = port.data?.workspaces.filter((w) => w.type === 'client') ?? [];
  const save = async () => {
    if (!form) return;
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
      setForm(null);
      res.reload();
    }
  };
  const edit = (c: Contract) => {
    act.setError(null);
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
    window.scrollTo({ top: 0 });
  };
  return (
    <Guard me={me}>
      <div className="flex flex-col gap-4">
        <ActionResult error={act.error} />
        {form ? (
          <Card>
            <CardTitle>{form.id ? t('editContract') : t('addContract')}</CardTitle>
            <form
              method="post"
              aria-label={t(form.id ? 'editContract' : 'addContract')}
              className="mt-3 grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-self-start md:col-span-2"
                onClick={close}
              >
                <ArrowLeft aria-hidden />
                {tp('back')}
              </Button>
              <Field label={t('clientWorkspace')} htmlFor="k-ws">
                <SelectField
                  id="k-ws"
                  required
                  value={form.workspaceId}
                  onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}
                >
                  <option value="">{t('choose')}</option>
                  {clientsWs.map((w) => (
                    <option key={w.id} value={w.id}>
                      {clientLabel(w.clientName, w.name)}
                    </option>
                  ))}
                </SelectField>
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
                  <SelectField
                    aria-label={t('currency')}
                    className="w-24"
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value as Contract['currency'] })}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </SelectField>
                </div>
              </Field>
              <Field label={t('cycleLabel')} htmlFor="k-cycle">
                <SelectField
                  id="k-cycle"
                  value={form.cycle}
                  onChange={(e) => setForm({ ...form, cycle: e.target.value as Contract['cycle'] })}
                >
                  {(['monthly', 'quarterly', 'one_off'] as const).map((c) => (
                    <option key={c} value={c}>
                      {t(`cycle.${c}` as never)}
                    </option>
                  ))}
                </SelectField>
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
                <SelectField
                  id="k-status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as Contract['status'] })}
                >
                  {(['draft', 'active', 'ended'] as const).map((s) => (
                    <option key={s} value={s}>
                      {t(`kstatus.${s}` as never)}
                    </option>
                  ))}
                </SelectField>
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
                <Button type="button" variant="ghost" onClick={close}>
                  {t('cancel')}
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <Button size="sm" className="self-end" onClick={() => setForm(blank)}>
            {t('addContract')}
          </Button>
        )}
        <Card>
          <CardTitle>{t('contracts')}</CardTitle>
          {res.loading && !res.data ? <Loading as="table" /> : null}
          {res.error ? <Failed error={res.error} /> : null}
          {res.data && !res.data.length ? <Empty>{t('noContracts')}</Empty> : null}
          {res.data?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('contract')}</TableHead>
                  <TableHead>{t('dates')}</TableHead>
                  <TableHead>{t('retainer')}</TableHead>
                  <TableHead>{t('hoursUsed')}</TableHead>
                  <TableHead>{t('status')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <span className="font-medium">{c.name}</span>
                      <p className="text-xs text-ink-soft">{clientLabel(c.clientName, c.workspaceName)}</p>
                      {c.notes ? (
                        <p className="text-xs text-ink-soft [overflow-wrap:anywhere]">{c.notes}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {f.day(c.startDate)} – {c.endDate ? f.day(c.endDate) : t('open')}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {f.money(c.retainerMinor, c.currency)}
                      <p className="text-xs text-ink-soft">{t(`cycle.${c.cycle}` as never)}</p>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {f.num(c.hoursUsedThisMonth, 1)} / {f.num(c.hoursIncluded)}
                      {c.overHours ? (
                        <p>
                          <Badge tone="warn">
                            {t('overHours', { n: f.num(c.hoursUsedThisMonth - c.hoursIncluded, 1) })}
                          </Badge>
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge tone={c.status === 'active' ? 'ok' : c.status === 'ended' ? 'navy' : 'warn'}>
                        {t(`kstatus.${c.status}` as never)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => edit(c)}>
                        {t('edit')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </Card>
      </div>
    </Guard>
  );
}

/** Clients › Time & Ad Spend: log time, record spend (append-only), totals per workspace for a month. */
export function TimeAdSpend({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tp = useTranslations('pub');
  const f = useFmt();
  const money = useMoneyList();
  const allowed = can(me.roles, 'client:manage');
  const [month, setMonth] = useState(isoDay(new Date()).slice(0, 7));
  const [filter, setFilter] = useState('');
  const res = useResource<TimeSpend>(
    allowed ? `/clients/time-spend?month=${month}${filter ? `&workspaceId=${filter}` : ''}` : null,
  );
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
  const internal = ws.find((w) => w.id === tf.workspaceId)?.type === 'internal';
  const [form, setForm] = useState<'time' | 'spend' | null>(null);
  const close = () => {
    setForm(null);
    act.setError(null);
  };
  /** Close the form and make sure the new entry is in view, whatever month or workspace was showing. */
  const showSaved = (date: string, workspaceId: string) => {
    setForm(null);
    const m = date.slice(0, 7);
    const hidden = !!filter && filter !== workspaceId;
    if (hidden) setFilter('');
    if (m !== month) setMonth(m);
    if (!hidden && m === month) res.reload();
  };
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
          billable: tf.billable && !internal,
        },
      },
      t('timeLogged'),
    );
    if (ok !== null) {
      setTf({ ...tf, activity: '' });
      showSaved(tf.date, tf.workspaceId);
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
      showSaved(sf.date, sf.workspaceId);
    }
  };
  const delTime = async (x: TimeRow) => {
    if (!(await confirmAction(t('confirmDeleteTime', { activity: x.activity, date: f.day(x.date) })))) return;
    if ((await act.run(`/clients/time/${x.id}`, { method: 'DELETE' }, t('deleted'))) !== null) res.reload();
  };
  const negative = toMinor(sf.amount || '0', sf.currency) < 0;
  return (
    <Guard me={me}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="ts-month">{t('month')}</Label>
          <Input
            id="ts-month"
            type="month"
            className="h-9 w-auto"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
          <Label htmlFor="ts-ws">{t('workspace')}</Label>
          <SelectField
            id="ts-ws"
            className="h-9 w-auto max-w-full"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">{t('allWorkspaces')}</option>
            {ws.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </SelectField>
        </div>
        <ActionResult error={act.error} />
        {form === null ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setForm('time')}>
              {t('logTime')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setForm('spend')}>
              {t('recordSpend')}
            </Button>
          </div>
        ) : null}
        {form === 'time' ? (
          <Card>
            <CardTitle>{t('logTime')}</CardTitle>
            <form
              method="post"
              aria-label={t('logTime')}
              className="mt-3 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void addTime();
              }}
            >
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={close}>
                <ArrowLeft aria-hidden />
                {tp('back')}
              </Button>
              <Field label={t('workspace')} htmlFor="t-ws">
                <SelectField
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
                </SelectField>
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
                  checked={tf.billable && !internal}
                  disabled={internal}
                  onCheckedChange={(checked) => setTf({ ...tf, billable: checked === true })}
                />
                {t('billable')}
              </label>
              <Button type="submit" disabled={act.busy || !tf.workspaceId || !tf.activity}>
                {t('logTime')}
              </Button>
            </form>
          </Card>
        ) : null}
        {form === 'spend' ? (
          <Card>
            <CardTitle>{t('recordSpend')}</CardTitle>
            <form
              method="post"
              aria-label={t('recordSpend')}
              className="mt-3 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void addSpend();
              }}
            >
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={close}>
                <ArrowLeft aria-hidden />
                {tp('back')}
              </Button>
              <Field label={t('workspace')} htmlFor="s-ws">
                <SelectField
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
                </SelectField>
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
                  <SelectField
                    id="s-platform"
                    value={sf.platform}
                    onChange={(e) => setSf({ ...sf, platform: e.target.value })}
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {PLATFORM_LABEL[p] ?? p}
                      </option>
                    ))}
                  </SelectField>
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
                  <SelectField
                    aria-label={t('currency')}
                    className="w-24"
                    value={sf.currency}
                    onChange={(e) => setSf({ ...sf, currency: e.target.value })}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </SelectField>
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
        ) : null}
        {res.loading && !res.data ? <Loading as="table" /> : null}
        {res.error ? <Failed error={res.error} /> : null}
        {res.data ? (
          <Card>
            <CardTitle>{t('byWorkspace')}</CardTitle>
            {!res.data.byWorkspace.length ? (
              <Empty>{t('nothingThisMonth')}</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('workspace')}</TableHead>
                    <TableHead>{t('hours')}</TableHead>
                    <TableHead>{t('billableHours')}</TableHead>
                    <TableHead>{t('adSpend')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {res.data.byWorkspace.map((w) => (
                    <TableRow key={w.id}>
                      <TableCell>
                        {w.name} <TypeBadge type={w.type} />
                      </TableCell>
                      <TableCell className="tabular-nums">{f.num(hours(w.minutes), 1)}</TableCell>
                      <TableCell className="tabular-nums">{f.num(hours(w.billableMinutes), 1)}</TableCell>
                      <TableCell className="tabular-nums text-xs">{money(w.spend)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        ) : null}
        {res.data?.time.length ? (
          <Card>
            <CardTitle>{t('timeEntries')}</CardTitle>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('date')}</TableHead>
                  <TableHead>{t('workspace')}</TableHead>
                  <TableHead>{t('person')}</TableHead>
                  <TableHead>{t('activity')}</TableHead>
                  <TableHead>{t('hours')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.data.time.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell className="whitespace-nowrap text-xs">{f.day(x.date)}</TableCell>
                    <TableCell>{x.workspaceName}</TableCell>
                    <TableCell>{x.userName}</TableCell>
                    <TableCell>
                      {x.activity} {!x.billable ? <Badge tone="navy">{t('nonBillable')}</Badge> : null}
                    </TableCell>
                    <TableCell className="tabular-nums">{f.num(hours(x.minutes), 1)}</TableCell>
                    <TableCell className="text-right">
                      {x.mine ? (
                        <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => void delTime(x)}>
                          {t('delete')}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        ) : null}
        {res.data?.spend.length ? (
          <Card>
            <CardTitle>{t('spendEntries')}</CardTitle>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('date')}</TableHead>
                  <TableHead>{t('workspace')}</TableHead>
                  <TableHead>{t('platform')}</TableHead>
                  <TableHead>{t('amount')}</TableHead>
                  <TableHead>{t('source')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.data.spend.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell className="whitespace-nowrap text-xs">{f.day(x.date)}</TableCell>
                    <TableCell>{x.workspaceName}</TableCell>
                    <TableCell>
                      {PLATFORM_LABEL[x.platform as keyof typeof PLATFORM_LABEL] ?? x.platform}
                    </TableCell>
                    <TableCell className={`tabular-nums ${x.amountMinor < 0 ? 'text-bad' : ''}`}>
                      {f.money(x.amountMinor, x.currency)}
                      {x.note ? <p className="font-sans text-xs text-ink-soft">{x.note}</p> : null}
                    </TableCell>
                    <TableCell>
                      {t.has(`ssource.${x.source}` as never) ? t(`ssource.${x.source}` as never) : x.source}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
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
  const tp = useTranslations('pub');
  const f = useFmt();
  const router = useRouter();
  const res = useResource<ClientReportsData>(can(me.roles, 'client:manage') ? '/clients/reports' : null);
  const stamp = (d: string | null) =>
    d ? new Intl.DateTimeFormat(f.tag, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d)) : '–';
  const open = (workspaceId: string) => {
    switchWorkspace(workspaceId);
    router.push('/analytics/report-builder-scheduled-reports?from=/clients/client-reports');
    router.refresh();
  };
  const act = useAction();
  const [form, setForm] = useState<{ workspaceId: string; preset: string; format: string } | null>(null);
  const close = () => {
    setForm(null);
    act.setError(null);
  };
  const { reload } = res;
  const building = !!res.data?.runs.some((r) => r.status === 'queued' || r.status === 'running');
  useEffect(() => {
    if (!building) return;
    const i = setInterval(() => void reload(), 3000);
    return () => clearInterval(i);
  }, [building, reload]);
  // report calls act on one workspace: name the client's, not the one this tab is in
  const inWs = (id: string) => ({ headers: { 'x-workspace-id': id } });
  const run = async (workspaceId: string, body: object) => {
    const ok = await act.run(
      '/reports/run',
      { method: 'POST', body, ...inWs(workspaceId) },
      t('reportQueued'),
    );
    if (ok === null) return;
    setForm(null);
    void reload();
  };
  const download = async (r: ClientReportsData['runs'][number]) => {
    const d = await act.run<{ url: string }>(`/report-runs/${r.id}/download`, inWs(r.workspaceId));
    if (d) window.location.assign(d.url);
  };
  const names = new Map(res.data?.reports.map((r) => [r.id, r.name]));
  return (
    <Guard me={me}>
      {res.loading && !res.data ? <Loading as="cards" /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data ? (
        <div className="flex flex-col gap-4">
          <ActionResult error={act.error} />
          {!res.data.workspaces.length ? null : form ? (
            <Card>
              <CardTitle>{t('buildReport')}</CardTitle>
              <form
                method="post"
                aria-label={t('buildReport')}
                className="mt-3 grid gap-3 md:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(form.workspaceId, {
                    definition: {
                      sections: ['overview', 'by_platform', 'top_posts', 'by_campaign'],
                      period: { preset: form.preset },
                    },
                    format: form.format,
                    locale: f.tag.slice(0, 2),
                  });
                }}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start md:col-span-3"
                  onClick={close}
                >
                  <ArrowLeft aria-hidden />
                  {tp('back')}
                </Button>
                <Field label={t('clientWorkspace')} htmlFor="cr-ws">
                  <SelectField
                    id="cr-ws"
                    required
                    value={form.workspaceId}
                    onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}
                  >
                    <option value="">{t('choose')}</option>
                    {res.data.workspaces.map((w) => (
                      <option key={w.id} value={w.id}>
                        {clientLabel(w.clientName, w.name)}
                      </option>
                    ))}
                  </SelectField>
                </Field>
                <Field label={t('period')} htmlFor="cr-period">
                  <SelectField
                    id="cr-period"
                    value={form.preset}
                    onChange={(e) => setForm({ ...form, preset: e.target.value })}
                  >
                    {['last_7', 'last_28', 'last_month'].map((x) => (
                      <option key={x} value={x}>
                        {t(`preset.${x}` as never)}
                      </option>
                    ))}
                  </SelectField>
                </Field>
                <Field label={t('format')} htmlFor="cr-format">
                  <SelectField
                    id="cr-format"
                    value={form.format}
                    onChange={(e) => setForm({ ...form, format: e.target.value })}
                  >
                    <option value="pdf">PDF</option>
                    <option value="xlsx">Excel (.xlsx)</option>
                    <option value="csv">{t('csvZip')}</option>
                  </SelectField>
                </Field>
                <div className="flex flex-wrap gap-2 md:col-span-3">
                  <Button type="submit" disabled={act.busy}>
                    {t('buildNow')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!form.workspaceId}
                    onClick={() => open(form.workspaceId)}
                  >
                    {t('scheduleInBuilder')}
                  </Button>
                </div>
              </form>
            </Card>
          ) : (
            <Button
              size="sm"
              className="self-start"
              onClick={() => setForm({ workspaceId: '', preset: 'last_28', format: 'pdf' })}
            >
              {t('buildReport')}
            </Button>
          )}
          <Card>
            <CardTitle>{t('scheduledReports')}</CardTitle>
            {!res.data.reports.length ? (
              <Empty>{t('noClientReports')}</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('report')}</TableHead>
                    <TableHead>{t('workspace')}</TableHead>
                    <TableHead>{t('format')}</TableHead>
                    <TableHead>{t('recipients')}</TableHead>
                    <TableHead>{t('nextRun')}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t('actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {res.data.reports.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell>{r.workspaceName}</TableCell>
                      <TableCell className="uppercase">{r.format}</TableCell>
                      <TableCell className="tabular-nums">{f.num(r.recipients)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {r.scheduleCron ? stamp(r.nextRunAt) : t('onDemand')}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={act.busy}
                          onClick={() => void run(r.workspaceId, { reportId: r.id, format: r.format })}
                        >
                          {t('runNow')}
                        </Button>{' '}
                        <Button size="sm" variant="ghost" onClick={() => open(r.workspaceId)}>
                          {t('openWorkspace')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
          <Card>
            <CardTitle>{t('recentFiles')}</CardTitle>
            {!res.data.runs.length ? (
              <Empty>{t('noRuns')}</Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('when')}</TableHead>
                    <TableHead>{t('report')}</TableHead>
                    <TableHead>{t('workspace')}</TableHead>
                    <TableHead>{t('format')}</TableHead>
                    <TableHead>{t('status')}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t('actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {res.data.runs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {stamp(r.finishedAt ?? r.createdAt)}
                      </TableCell>
                      <TableCell>{r.reportId ? (names.get(r.reportId) ?? '–') : t('oneOff')}</TableCell>
                      <TableCell>{r.workspaceName}</TableCell>
                      <TableCell className="uppercase">{r.format}</TableCell>
                      <TableCell>
                        <Badge tone={r.status === 'done' ? 'ok' : r.status === 'failed' ? 'bad' : 'navy'}>
                          {t(`rstatus.${r.status}` as never)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {r.status === 'done' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={act.busy}
                            onClick={() => void download(r)}
                          >
                            {t('download')}
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <p className="mt-2 text-xs text-ink-faint">{t('clientFilesNote')}</p>
          </Card>
        </div>
      ) : null}
    </Guard>
  );
}
