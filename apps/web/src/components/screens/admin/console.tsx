'use client';
/**
 * Super Admin console (3.6), for DigiSol platform staff only. Every request needs a session signed in with a
 * hardware security key and passes the network check (Cloudflare Access or an IP allowlist). Organisations can be
 * suspended or made read-only, viewed read-only for at most 30 minutes (audited, with a reason), and priced; app
 * credentials are sealed and never shown again; flags roll features out by percentage or per organisation.
 */
import { Building2, CirclePause, LifeBuoy, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useEffect, useState } from 'react';
import type { ApiError } from '@/lib/api';
import { Link, useRouter } from '@/i18n/navigation';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { matches } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { RowMenu } from '@/components/ui/row-menu';
import { Table, TableToolbar, Td, Th, Tr } from '@/components/ui/table';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, useAction, useFmt } from '../engage/shared';
import { AdmBadge, statusTone } from './shared';
import { TicketThread } from './settings';

/** The console's access errors get a plain next step instead of the bare refusal. */
function AdminFailed({ error }: { error: ApiError }) {
  const t = useTranslations('adm');
  if (error.code === 'hardware_key_required')
    return (
      <Alert tone="warn">
        {t('needHardwareKey')}{' '}
        <Link className="font-semibold underline" href="/settings/profile">
          {t('goToProfile')}
        </Link>
      </Alert>
    );
  if (error.code === 'forbidden' && error.status === 403)
    return <Alert tone="bad">{t('adminForbidden')}</Alert>;
  return <Failed error={error} />;
}

// ── Tenants ────────────────────────────────────────────────────────────────────────────────────────────────

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  country: string;
  isPlatformOwner: boolean;
  createdAt: string;
  closedAt: string | null;
  members: number;
  workspaces: number;
  plan: string | null;
  subscription: string | null;
}
interface Impersonation {
  id: string;
  tenantId: string;
  adminName: string | null;
  reason: string;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
}

type TenantForm = 'status' | 'view';

function NoMatches() {
  const t = useTranslations('adm');
  return (
    <div className="mt-3">
      <Empty>{t('noMatches')}</Empty>
    </div>
  );
}

function TenantActions({ tn, form, onDone }: { tn: TenantRow; form: TenantForm; onDone: () => void }) {
  const t = useTranslations('adm');
  const router = useRouter();
  const act = useAction();
  const [status, setStatus] = useState(tn.status === 'closed' ? 'active' : tn.status);
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState('15');
  const [why, setWhy] = useState('');
  return (
    <div className="flex max-w-xl flex-col gap-2">
      {form === 'status' ? (
        <form
          method="post"
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              (await act.run(
                `/admin/tenants/${tn.id}`,
                { method: 'PATCH', body: { status, reason } },
                t('statusChanged'),
              )) !== null
            ) {
              setReason('');
              onDone();
            }
          }}
        >
          <h4 className="text-sm font-semibold">{t('changeStatus')}</h4>
          {tn.isPlatformOwner ? (
            <p className="text-xs text-ink-soft">{t('platformOwnerGuard')}</p>
          ) : (
            <>
              <Field label={t('status')} htmlFor={`st-${tn.id}`}>
                <Select id={`st-${tn.id}`} value={status} onChange={(e) => setStatus(e.target.value)}>
                  {['active', 'read_only', 'suspended'].map((s) => (
                    <option key={s} value={s}>
                      {t(`st.${s}` as never)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('reasonAudited')} htmlFor={`rs-${tn.id}`} hint={t('reasonHint')}>
                <Input
                  id={`rs-${tn.id}`}
                  value={reason}
                  minLength={10}
                  maxLength={500}
                  required
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                size="sm"
                className="self-start"
                disabled={act.busy || reason.trim().length < 10 || status === tn.status}
              >
                {t('apply')}
              </Button>
            </>
          )}
        </form>
      ) : (
        <form
          method="post"
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await act.run(`/admin/tenants/${tn.id}/impersonate`, {
              method: 'POST',
              body: { reason: why, minutes: Number(minutes) },
            });
            // The view opens as a new, read-only session in that organisation.
            if (r) {
              router.replace('/dashboard/overview');
              router.refresh();
            }
          }}
        >
          <h4 className="text-sm font-semibold">{t('viewAsCustomer')}</h4>
          <p className="text-xs text-ink-soft">{t('viewAsNote')}</p>
          <Field label={t('reasonAudited')} htmlFor={`im-${tn.id}`}>
            <Input
              id={`im-${tn.id}`}
              value={why}
              minLength={10}
              maxLength={500}
              required
              onChange={(e) => setWhy(e.target.value)}
            />
          </Field>
          <Field label={t('duration')} htmlFor={`mi-${tn.id}`}>
            <Select id={`mi-${tn.id}`} value={minutes} onChange={(e) => setMinutes(e.target.value)}>
              {['5', '15', '30'].map((m) => (
                <option key={m} value={m}>
                  {t('minutes', { n: Number(m) })}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="self-start"
            disabled={act.busy || why.trim().length < 10 || tn.status === 'closed'}
          >
            {t('startView')}
          </Button>
        </form>
      )}
      <ActionResult error={act.error} done={act.done} />
    </div>
  );
}

export function Tenants() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState({ q: '', status: '' });
  const qs = new URLSearchParams({
    ...(applied.q ? { q: applied.q } : {}),
    ...(applied.status ? { status: applied.status } : {}),
  }).toString();
  const list = useResource<TenantRow[]>(`/admin/tenants${qs ? `?${qs}` : ''}`);
  const imps = useResource<Impersonation[]>(list.error ? null : '/admin/impersonations');
  const [viewsQ, setViewsQ] = useState('');
  const [open, setOpen] = useState<{ id: string; form: TenantForm } | null>(null);
  // Searched by the API, not here: it returns 200 organisations at most.
  useEffect(() => {
    const id = setTimeout(() => setApplied((a) => (a.q === q.trim() ? a : { ...a, q: q.trim() })), 300);
    return () => clearTimeout(id);
  }, [q]);
  const toggle = (id: string, form: TenantForm) =>
    setOpen(open?.id === id && open.form === form ? null : { id, form });
  if (list.error) return <AdminFailed error={list.error} />;
  const rows = list.data ?? [];
  const orgName = (id: string) => rows.find((r) => r.id === id)?.name ?? id.slice(0, 8);
  const views = (imps.data ?? []).filter((i) => matches(viewsQ, orgName(i.tenantId), i.adminName, i.reason));
  return (
    <div className="flex flex-col gap-4">
      {list.data ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi icon={Building2} label={t('organisations')} value={rows.length} />
          <Kpi
            icon={CirclePause}
            label={t('st.suspended')}
            value={rows.filter((r) => r.status === 'suspended').length}
          />
          <Kpi icon={Users} label={t('members')} value={rows.reduce((a, r) => a + r.members, 0)} />
        </div>
      ) : null}
      <Card className="bg-card">
        <TableToolbar title={t('organisations')} searchLabel={t('searchOrgs')} query={q} onQuery={setQ}>
          <Select
            aria-label={t('status')}
            className="w-auto"
            value={applied.status}
            onChange={(e) => setApplied({ ...applied, status: e.target.value })}
          >
            <option value="">{t('allStatuses')}</option>
            {['active', 'read_only', 'suspended', 'closed'].map((s) => (
              <option key={s} value={s}>
                {t(`st.${s}` as never)}
              </option>
            ))}
          </Select>
        </TableToolbar>
        {!list.data ? (
          <Loading />
        ) : !rows.length ? (
          <div className="mt-3">
            <Empty>{t('noTenants')}</Empty>
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('organisation')}</Th>
                <Th>{t('status')}</Th>
                <Th>{t('plan')}</Th>
                <Th>{t('members')}</Th>
                <Th>{t('workspacesCol')}</Th>
                <Th>{t('since')}</Th>
                <Th>{t('actions')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <Tr>
                    <Td>
                      <span className="font-medium">{r.name}</span>
                      {r.isPlatformOwner ? (
                        <Badge tone="internal" className="ml-2">
                          {t('platformOwner')}
                        </Badge>
                      ) : null}
                      <span className="block font-mono text-xs text-ink-soft">{r.slug}</span>
                    </Td>
                    <Td>
                      <AdmBadge value={r.status} tone={statusTone(r.status)} />
                    </Td>
                    <Td className="text-xs">
                      {r.plan ?? '·'}
                      {r.subscription ? <span className="block text-ink-soft">{r.subscription}</span> : null}
                    </Td>
                    <Td className="tabular-nums">{r.members}</Td>
                    <Td className="tabular-nums">{r.workspaces}</Td>
                    <Td className="whitespace-nowrap text-xs">{fmt(r.createdAt)}</Td>
                    <Td>
                      <RowMenu label={t('actionsFor', { name: r.name })}>
                        {(['status', 'view'] as const).map((form) => (
                          <Button
                            key={form}
                            size="sm"
                            variant="ghost"
                            aria-expanded={open?.id === r.id && open.form === form}
                            onClick={() => toggle(r.id, form)}
                          >
                            {t(form === 'status' ? 'changeStatus' : 'viewAsCustomer')}
                          </Button>
                        ))}
                      </RowMenu>
                    </Td>
                  </Tr>
                  {open?.id === r.id ? (
                    <tr>
                      <td colSpan={7} className="bg-panel px-3 py-3">
                        <TenantActions tn={r} form={open.form} onDone={() => void list.reload()} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Card className="bg-card">
        <TableToolbar
          title={t('recentViews')}
          searchLabel={t('searchViews')}
          query={viewsQ}
          onQuery={setViewsQ}
        />
        {imps.error ? (
          <AdminFailed error={imps.error} />
        ) : !imps.data ? (
          <Loading />
        ) : !imps.data.length ? (
          <Empty>{t('noViews')}</Empty>
        ) : !views.length ? (
          <NoMatches />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('started')}</Th>
                <Th>{t('organisation')}</Th>
                <Th>{t('by')}</Th>
                <Th>{t('reason')}</Th>
                <Th>{t('ended')}</Th>
              </tr>
            </thead>
            <tbody>
              {views.map((i) => (
                <Tr key={i.id}>
                  <Td className="whitespace-nowrap text-xs">{fmt(i.startedAt)}</Td>
                  <Td>{orgName(i.tenantId)}</Td>
                  <Td>{i.adminName ?? '·'}</Td>
                  <Td className="max-w-64 truncate" title={i.reason}>
                    {i.reason}
                  </Td>
                  <Td className="whitespace-nowrap text-xs">
                    {i.endedAt ? fmt(i.endedAt) : t('expiresAt', { when: fmt(i.expiresAt) })}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// ── Plans & Pricing ────────────────────────────────────────────────────────────────────────────────────────

interface Prices {
  XAF?: number | null;
  USD?: number | null;
}
interface Pricing {
  plans: {
    id: string;
    code: string;
    name: string;
    prices: Prices | null;
    active: boolean;
    updatedAt: string;
  }[];
  packs: {
    id: string;
    code: string;
    kind: string;
    credits: number;
    prices: Prices | null;
    sample: boolean;
    active: boolean;
  }[];
}

function PriceEditor({
  path,
  prices,
  active,
  label,
  onSaved,
}: {
  path: string;
  prices: Prices | null;
  active: boolean;
  label: string;
  onSaved: () => void;
}) {
  const t = useTranslations('adm');
  const act = useAction();
  const [xaf, setXaf] = useState(prices?.XAF == null ? '' : String(prices.XAF));
  const [usd, setUsd] = useState(prices?.USD == null ? '' : String(prices.USD / 100));
  const [on, setOn] = useState(active);
  const id = path.replace(/[^a-z0-9]/gi, '-');
  return (
    <form
      method="post"
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = {
          active: on,
          prices: {
            XAF: xaf === '' ? null : Math.round(Number(xaf)),
            USD: usd === '' ? null : Math.round(Number(usd) * 100),
          },
        };
        if ((await act.run(path, { method: 'PATCH', body }, t('saved'))) !== null) onSaved();
      }}
    >
      <Field label={`${t('priceXaf')} · ${label}`} htmlFor={`${id}-xaf`}>
        <Input
          id={`${id}-xaf`}
          className="w-32"
          type="number"
          min={0}
          step={1}
          value={xaf}
          onChange={(e) => setXaf(e.target.value)}
        />
      </Field>
      <Field label={`${t('priceUsd')} · ${label}`} htmlFor={`${id}-usd`}>
        <Input
          id={`${id}-usd`}
          className="w-28"
          type="number"
          min={0}
          step={0.01}
          value={usd}
          onChange={(e) => setUsd(e.target.value)}
        />
      </Field>
      <label className="flex items-center gap-2 pb-2 text-sm" htmlFor={`${id}-on`}>
        <Checkbox id={`${id}-on`} className="size-5" checked={on} onChange={(e) => setOn(e.target.checked)} />
        {t('onSale')}
      </label>
      <Button type="submit" size="sm" disabled={act.busy}>
        {t('save')}
      </Button>
      <ActionResult error={act.error} done={act.done} />
    </form>
  );
}

export function PlansPricing() {
  const t = useTranslations('adm');
  const f = useFmt();
  const { data, error, reload } = useResource<Pricing>('/admin/pricing');
  if (error) return <AdminFailed error={error} />;
  if (!data) return <Loading />;
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">{t('pricingNote')}</Alert>
      <Card>
        <CardTitle>{t('plans')}</CardTitle>
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {data.plans.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <p className="text-sm">
                <b>{p.name}</b> <span className="font-mono text-xs text-ink-soft">{p.code}</span> ·{' '}
                {p.prices?.XAF != null ? (
                  f.money(p.prices.XAF, 'XAF')
                ) : (
                  <Badge tone="warn">{t('unpriced')}</Badge>
                )}
              </p>
              <PriceEditor
                path={`/admin/plans/${p.code}`}
                prices={p.prices}
                active={p.active}
                label={p.name}
                onSaved={() => void reload()}
              />
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardTitle>{t('packs')}</CardTitle>
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {data.packs.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <p className="text-sm">
                <b>{t('packName', { credits: f.num(p.credits), kind: p.kind.toUpperCase() })}</b>{' '}
                <span className="font-mono text-xs text-ink-soft">{p.code}</span>
                {p.sample ? (
                  <Badge tone="warn" className="ml-2">
                    {t('samplePrice')}
                  </Badge>
                ) : null}
              </p>
              <PriceEditor
                path={`/admin/packs/${p.code}`}
                prices={p.prices}
                active={p.active}
                label={p.code}
                onSaved={() => void reload()}
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ── Platform App Credentials ───────────────────────────────────────────────────────────────────────────────

interface Cred {
  key: string;
  platform: string;
  secret: boolean;
  source: 'console' | 'environment' | 'missing';
  last4: string | null;
  updatedAt: string | null;
}

function CredRow({ c, onChanged }: { c: Cred; onChanged: () => void }) {
  const t = useTranslations('adm');
  const fmt = useDate();
  const act = useAction();
  const [value, setValue] = useState('');
  const id = `cred-${c.key.replace(/[^a-z0-9]/gi, '-')}`;
  return (
    <Tr>
      <Td className="font-mono text-xs">{c.key}</Td>
      <Td>{PLATFORM_LABEL[c.platform] ?? c.platform}</Td>
      <Td>
        <AdmBadge
          value={c.source}
          tone={c.source === 'missing' ? 'bad' : c.source === 'console' ? 'ok' : 'navy'}
        />
        {c.last4 ? <span className="ml-2 font-mono text-xs text-ink-soft">…{c.last4}</span> : null}
        {c.updatedAt ? <span className="block text-xs text-ink-soft">{fmt(c.updatedAt)}</span> : null}
      </Td>
      <Td>
        <form
          method="post"
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              (await act.run(
                `/admin/credentials/${c.key}`,
                { method: 'PUT', body: { value } },
                t('credSaved'),
              )) !== null
            ) {
              setValue('');
              onChanged();
            }
          }}
        >
          <label htmlFor={id} className="sr-only">
            {t('newValue')} {c.key}
          </label>
          <Input
            id={id}
            className="w-56"
            type={c.secret ? 'password' : 'text'}
            autoComplete="off"
            value={value}
            minLength={4}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('newValue')}
          />
          <Button type="submit" size="sm" disabled={act.busy || value.trim().length < 4}>
            {t('save')}
          </Button>
        </form>
        <ActionResult error={act.error} done={act.done} />
      </Td>
      <Td>
        {c.source === 'console' ? (
          <RowMenu label={t('actionsFor', { name: c.key })}>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`${t('clear')} ${c.key}`}
              disabled={act.busy}
              onClick={async () => {
                if (!window.confirm(t('confirmClear', { key: c.key }))) return;
                if (
                  (await act.run(`/admin/credentials/${c.key}`, { method: 'DELETE' }, t('credCleared'))) !==
                  null
                )
                  onChanged();
              }}
            >
              {t('clear')}
            </Button>
          </RowMenu>
        ) : null}
      </Td>
    </Tr>
  );
}

export function PlatformCredentials() {
  const t = useTranslations('adm');
  const { data, error, reload } = useResource<Cred[]>('/admin/credentials');
  const [q, setQ] = useState('');
  const [platform, setPlatform] = useState('');
  if (error) return <AdminFailed error={error} />;
  if (!data) return <Loading />;
  const label = (p: string) => PLATFORM_LABEL[p] ?? p;
  const rows = data.filter(
    (c) => (!platform || c.platform === platform) && matches(q, c.key, label(c.platform)),
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">{t('credsIntro')}</p>
      <Card className="bg-card">
        <TableToolbar title={t('appSettings')} searchLabel={t('searchSettings')} query={q} onQuery={setQ}>
          <Select
            aria-label={t('platform')}
            className="w-auto"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
          >
            <option value="">{t('allPlatforms')}</option>
            {[...new Set(data.map((c) => c.platform))].map((p) => (
              <option key={p} value={p}>
                {label(p)}
              </option>
            ))}
          </Select>
        </TableToolbar>
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <Th>{t('setting')}</Th>
                <Th>{t('platform')}</Th>
                <Th>{t('source')}</Th>
                <Th>{t('setValue')}</Th>
                <Th>{t('actions')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <CredRow key={c.key} c={c} onChanged={() => void reload()} />
              ))}
            </tbody>
          </Table>
        ) : (
          <NoMatches />
        )}
      </Card>
    </div>
  );
}

// ── Feature Flags ──────────────────────────────────────────────────────────────────────────────────────────

interface Flag {
  id: string;
  key: string;
  tenantId: string | null;
  tenantName: string | null;
  enabled: boolean;
  rollout: number;
  description: string;
  updatedAt: string;
}

export function FeatureFlags() {
  const t = useTranslations('adm');
  const flags = useResource<Flag[]>('/admin/flags');
  const tenants = useResource<TenantRow[]>(flags.error ? null : '/admin/tenants');
  const act = useAction();
  const [f, setF] = useState({ key: '', tenantId: '', enabled: true, rollout: '100', description: '' });
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  if (flags.error) return <AdminFailed error={flags.error} />;
  if (!flags.data) return <Loading />;
  const target = (x: Flag) => (x.tenantId ? (x.tenantName ?? x.tenantId.slice(0, 8)) : t('everyone'));
  const rows = flags.data.filter(
    (x) => (!state || x.enabled === (state === 'on')) && matches(q, x.key, x.description, target(x)),
  );
  const save = async (body: object, msg: string) => {
    if ((await act.run('/admin/flags', { method: 'PUT', body }, msg)) !== null) await flags.reload();
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-soft">{t('flagsIntro')}</p>
        {!flags.data.length ? (
          <Empty>{t('noFlags')}</Empty>
        ) : (
          <Card className="bg-card">
            <TableToolbar title={t('flagsTitle')} searchLabel={t('searchFlags')} query={q} onQuery={setQ}>
              <Select
                aria-label={t('state')}
                className="w-auto"
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                <option value="">{t('allStates')}</option>
                <option value="on">{t('on')}</option>
                <option value="off">{t('off')}</option>
              </Select>
            </TableToolbar>
            {rows.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('flag')}</Th>
                    <Th>{t('appliesTo')}</Th>
                    <Th>{t('state')}</Th>
                    <Th>{t('rollout')}</Th>
                    <Th>{t('actions')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => (
                    <Tr key={x.id}>
                      <Td>
                        <span className="font-mono text-xs">{x.key}</span>
                        {x.description ? (
                          <span className="block text-xs font-normal text-ink-soft">{x.description}</span>
                        ) : null}
                      </Td>
                      <Td className="text-xs">{target(x)}</Td>
                      <Td>
                        <Badge tone={x.enabled ? 'ok' : 'bad'}>{x.enabled ? t('on') : t('off')}</Badge>
                      </Td>
                      <Td className="tabular-nums">{x.tenantId ? '·' : `${x.rollout}%`}</Td>
                      <Td>
                        <RowMenu label={t('actionsFor', { name: x.key })}>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={act.busy}
                            aria-label={`${x.enabled ? t('turnOff') : t('turnOn')} ${x.key}`}
                            onClick={() =>
                              void save(
                                {
                                  key: x.key,
                                  tenantId: x.tenantId,
                                  enabled: !x.enabled,
                                  rollout: x.rollout,
                                  description: x.description,
                                },
                                t('saved'),
                              )
                            }
                          >
                            {x.enabled ? t('turnOff') : t('turnOn')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={act.busy}
                            aria-label={`${t('delete')} ${x.key}`}
                            onClick={async () => {
                              if (!window.confirm(t('confirmDeleteFlag', { key: x.key }))) return;
                              if (
                                (await act.run(
                                  `/admin/flags/${x.id}`,
                                  { method: 'DELETE' },
                                  t('deleted'),
                                )) !== null
                              )
                                await flags.reload();
                            }}
                          >
                            {t('delete')}
                          </Button>
                        </RowMenu>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <NoMatches />
            )}
          </Card>
        )}
        <ActionResult error={act.error} done={act.done} />
      </div>
      <Card>
        <CardTitle>{t('setFlag')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save(
              {
                key: f.key.trim(),
                tenantId: f.tenantId || null,
                enabled: f.enabled,
                rollout: Number(f.rollout),
                description: f.description,
              },
              t('saved'),
            );
          }}
        >
          <Field label={t('flagKey')} htmlFor="fl-key" hint={t('flagKeyHint')}>
            <Input
              id="fl-key"
              value={f.key}
              required
              maxLength={80}
              pattern="[a-z][a-z0-9_]*(\.[a-z0-9_]+)+"
              onChange={(e) => setF({ ...f, key: e.target.value })}
            />
          </Field>
          <Field label={t('appliesTo')} htmlFor="fl-tenant">
            <Select
              id="fl-tenant"
              value={f.tenantId}
              onChange={(e) => setF({ ...f, tenantId: e.target.value })}
            >
              <option value="">{t('everyone')}</option>
              {(tenants.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          {!f.tenantId ? (
            <Field label={t('rolloutPercent')} htmlFor="fl-roll" hint={t('rolloutHint')}>
              <Input
                id="fl-roll"
                type="number"
                min={0}
                max={100}
                value={f.rollout}
                onChange={(e) => setF({ ...f, rollout: e.target.value })}
              />
            </Field>
          ) : null}
          <label className="flex items-center gap-2 text-sm" htmlFor="fl-on">
            <Checkbox
              id="fl-on"
              className="size-5"
              checked={f.enabled}
              onChange={(e) => setF({ ...f, enabled: e.target.checked })}
            />
            {t('enabled')}
          </label>
          <Field label={t('descriptionOptional')} htmlFor="fl-desc">
            <Input
              id="fl-desc"
              value={f.description}
              maxLength={300}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={act.busy || !f.key.trim()}>
            {t('save')}
          </Button>
        </form>
      </Card>
    </div>
  );
}

// ── Support Tickets ────────────────────────────────────────────────────────────────────────────────────────

interface AdminTicket {
  id: string;
  number: number;
  subject: string;
  category: string;
  priority: string;
  status: string;
  tenantName: string | null;
  messages: number;
  updatedAt: string;
}

export function SupportTickets() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const [status, setStatus] = useState('');
  const list = useResource<AdminTicket[]>(`/admin/tickets${status ? `?status=${status}` : ''}`);
  const act = useAction();
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  if (list.error) return <AdminFailed error={list.error} />;
  // ponytail: searches the loaded tickets (the API returns 200 at most); needs a search parameter there beyond that
  const rows = (list.data ?? []).filter((x) => matches(q, `#${x.number}`, x.subject, x.tenantName));
  return (
    <div className="flex flex-col gap-3">
      <Card className="bg-card">
        <TableToolbar title={t('tickets')} searchLabel={t('searchTickets')} query={q} onQuery={setQ}>
          <Select
            aria-label={t('status')}
            className="w-auto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">{t('allStatuses')}</option>
            {['open', 'waiting_on_digisol', 'waiting_on_customer', 'closed'].map((s) => (
              <option key={s} value={s}>
                {t(`st.${s}` as never)}
              </option>
            ))}
          </Select>
        </TableToolbar>
        {!list.data ? (
          <Loading />
        ) : !list.data.length ? (
          <div className="mt-3">
            <Empty>{t('noTickets')}</Empty>
          </div>
        ) : !rows.length ? (
          <NoMatches />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>#</Th>
                <Th>{t('subjectLine')}</Th>
                <Th>{t('organisation')}</Th>
                <Th>{t('priority')}</Th>
                <Th>{t('status')}</Th>
                <Th>{t('updated')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <Fragment key={x.id}>
                  <Tr>
                    <Td className="tabular-nums">{x.number}</Td>
                    <Td>
                      <Button
                        variant="link"
                        className="h-auto whitespace-normal px-0 text-left"
                        aria-expanded={open === x.id}
                        onClick={() => setOpen(open === x.id ? null : x.id)}
                      >
                        {x.subject}
                      </Button>
                      <span className="block text-xs text-ink-soft">
                        {t(`cat.${x.category}` as never)} · {t('messagesN', { n: x.messages })}
                      </span>
                    </Td>
                    <Td className="text-sm">{x.tenantName ?? '·'}</Td>
                    <Td>
                      <label className="sr-only" htmlFor={`pri-${x.id}`}>
                        {t('priority')} #{x.number}
                      </label>
                      <Select
                        id={`pri-${x.id}`}
                        value={x.priority}
                        disabled={act.busy}
                        onChange={async (e) => {
                          if (
                            (await act.run(
                              `/admin/tickets/${x.id}`,
                              { method: 'PATCH', body: { priority: e.target.value } },
                              t('saved'),
                            )) !== null
                          )
                            await list.reload();
                        }}
                      >
                        {['low', 'normal', 'high', 'urgent'].map((p) => (
                          <option key={p} value={p}>
                            {t(`pri.${p}` as never)}
                          </option>
                        ))}
                      </Select>
                    </Td>
                    <Td>
                      <AdmBadge value={x.status} tone={statusTone(x.status)} />
                    </Td>
                    <Td className="whitespace-nowrap text-xs">{fmt(x.updatedAt)}</Td>
                  </Tr>
                  {open === x.id ? (
                    <tr>
                      <td colSpan={6} className="bg-panel px-3 py-3">
                        <TicketThread
                          path={`/admin/tickets/${x.id}`}
                          staff
                          onChanged={() => void list.reload()}
                        />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <ActionResult error={act.error} done={act.done} />
    </div>
  );
}

// ── Dashboard ──────────────────────────────────────────────────────────────────────────────────────────────

/** The API returns at most this many rows per list, so a full list is shown as "200+". */
const LIST_MAX = 200;

export function AdminDashboard() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const tenants = useResource<TenantRow[]>('/admin/tenants');
  const tickets = useResource<AdminTicket[]>('/admin/tickets');
  // every admin request passes the same access check: one refusal is enough
  if (tenants.error) return <AdminFailed error={tenants.error} />;
  if (!tenants.data) return <Loading />;
  const rows = tenants.data;
  const full = rows.length >= LIST_MAX;
  const count = (n: number, capped: boolean) => (capped ? `${n}+` : n);
  const newest = [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const more = (href: string, label: string) => (
    <Link
      href={href}
      className="text-sm font-semibold text-navy underline"
      aria-label={`${t('viewAll')}: ${label}`}
    >
      {t('viewAll')}
    </Link>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={Building2} label={t('organisations')} value={count(rows.length, full)} />
        <Kpi
          icon={CirclePause}
          label={t('st.suspended')}
          value={count(rows.filter((r) => r.status === 'suspended').length, full)}
        />
        <Kpi
          icon={Users}
          label={t('members')}
          value={count(
            rows.reduce((a, r) => a + r.members, 0),
            full,
          )}
        />
        <Kpi
          icon={LifeBuoy}
          label={t('openTickets')}
          value={tickets.data ? count(tickets.data.length, tickets.data.length >= LIST_MAX) : '·'}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{t('newestOrgs')}</CardTitle>
            {more('/admin/tenants', t('organisations'))}
          </div>
          {!newest.length ? (
            <Empty>{t('noTenants')}</Empty>
          ) : (
            <ul className="mt-2 divide-y divide-line text-sm">
              {newest.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                  <AdmBadge value={r.status} tone={statusTone(r.status)} />
                  <span className="whitespace-nowrap text-xs text-ink-soft">{fmt(r.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{t('openTickets')}</CardTitle>
            {more('/admin/support-tickets', t('openTickets'))}
          </div>
          {tickets.error ? (
            <Failed error={tickets.error} />
          ) : !tickets.data ? (
            <Loading />
          ) : !tickets.data.length ? (
            <Empty>{t('noTickets')}</Empty>
          ) : (
            <ul className="mt-2 divide-y divide-line text-sm">
              {tickets.data.slice(0, 5).map((x) => (
                <li key={x.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{x.subject}</span>
                    <span className="block truncate text-xs text-ink-soft">{x.tenantName ?? '·'}</span>
                  </span>
                  <AdmBadge value={x.status} tone={statusTone(x.status)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
