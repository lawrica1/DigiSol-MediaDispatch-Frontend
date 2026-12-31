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
import { useQueryValue } from '@/lib/use-query-value';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { confirmAction } from '@/components/ui/confirm';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { RowMenu } from '@/components/ui/row-menu';
import { SelectField } from '@/components/ui/select-field';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableToolbar,
} from '@/components/ui/table';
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
                <SelectField id={`st-${tn.id}`} value={status} onChange={(e) => setStatus(e.target.value)}>
                  {['active', 'read_only', 'suspended'].map((s) => (
                    <option key={s} value={s}>
                      {t(`st.${s}` as never)}
                    </option>
                  ))}
                </SelectField>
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
            <SelectField id={`mi-${tn.id}`} value={minutes} onChange={(e) => setMinutes(e.target.value)}>
              {['5', '15', '30'].map((m) => (
                <option key={m} value={m}>
                  {t('minutes', { n: Number(m) })}
                </option>
              ))}
            </SelectField>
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
      <ActionResult error={act.error} />
    </div>
  );
}

const TENANT_STATUSES = ['', 'active', 'read_only', 'suspended', 'closed'] as const;

export function Tenants() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState({
    q: '',
    status: useQueryValue('status', TENANT_STATUSES, '') as string,
  });
  const qs = new URLSearchParams({
    ...(applied.q ? { q: applied.q } : {}),
    ...(applied.status ? { status: applied.status } : {}),
  }).toString();
  // The cards count every organisation, whatever the table is filtered on.
  const all = useResource<TenantRow[]>('/admin/tenants');
  const filtered = useResource<TenantRow[]>(qs ? `/admin/tenants?${qs}` : null);
  const list = qs ? filtered : all;
  const reload = () => {
    void all.reload();
    void filtered.reload();
  };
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
  const orgs = all.data ?? [];
  const showStatus = (status: string) => setApplied({ ...applied, status });
  const orgName = (id: string) => orgs.find((r) => r.id === id)?.name ?? id.slice(0, 8);
  const views = (imps.data ?? []).filter((i) => matches(viewsQ, orgName(i.tenantId), i.adminName, i.reason));
  return (
    <div className="flex flex-col gap-4">
      {all.data ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi
            icon={Building2}
            label={t('organisations')}
            value={orgs.length}
            onClick={() => showStatus('')}
            active={!applied.status}
            target="organisations"
          />
          <Kpi
            icon={CirclePause}
            label={t('st.suspended')}
            value={orgs.filter((r) => r.status === 'suspended').length}
            onClick={() => showStatus(applied.status === 'suspended' ? '' : 'suspended')}
            active={applied.status === 'suspended'}
            target="organisations"
          />
          <Kpi
            icon={Users}
            label={t('members')}
            value={orgs.reduce((a, r) => a + r.members, 0)}
            href="#organisations"
          />
        </div>
      ) : null}
      <Card id="organisations" className="bg-card">
        <TableToolbar title={t('organisations')} searchLabel={t('searchOrgs')} query={q} onQuery={setQ}>
          <SelectField
            aria-label={t('status')}
            className="w-auto"
            value={applied.status}
            onChange={(e) => showStatus(e.target.value)}
          >
            <option value="">{t('allStatuses')}</option>
            {TENANT_STATUSES.filter(Boolean).map((s) => (
              <option key={s} value={s}>
                {t(`st.${s}` as never)}
              </option>
            ))}
          </SelectField>
        </TableToolbar>
        {!list.data ? (
          <Loading as="table" />
        ) : !rows.length ? (
          <div className="mt-3">
            <Empty>{t('noTenants')}</Empty>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('organisation')}</TableHead>
                <TableHead>{t('status')}</TableHead>
                <TableHead>{t('plan')}</TableHead>
                <TableHead>{t('members')}</TableHead>
                <TableHead>{t('workspacesCol')}</TableHead>
                <TableHead>{t('since')}</TableHead>
                <TableHead>{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <TableRow>
                    <TableCell>
                      <span className="font-medium">{r.name}</span>
                      {r.isPlatformOwner ? (
                        <Badge tone="internal" className="ml-2">
                          {t('platformOwner')}
                        </Badge>
                      ) : null}
                      <span className="block font-mono text-xs text-ink-soft">{r.slug}</span>
                    </TableCell>
                    <TableCell>
                      <AdmBadge value={r.status} tone={statusTone(r.status)} />
                    </TableCell>
                    <TableCell className="text-xs">
                      {r.plan ?? '·'}
                      {r.subscription ? <span className="block text-ink-soft">{r.subscription}</span> : null}
                    </TableCell>
                    <TableCell className="tabular-nums">{r.members}</TableCell>
                    <TableCell className="tabular-nums">{r.workspaces}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{fmt(r.createdAt)}</TableCell>
                    <TableCell>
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
                    </TableCell>
                  </TableRow>
                  {open?.id === r.id ? (
                    <TableRow>
                      <TableCell colSpan={7} className="bg-panel px-3 py-3">
                        <TenantActions tn={r} form={open.form} onDone={reload} />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))}
            </TableBody>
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
          <Loading as="table" />
        ) : !imps.data.length ? (
          <Empty>{t('noViews')}</Empty>
        ) : !views.length ? (
          <NoMatches />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('started')}</TableHead>
                <TableHead>{t('organisation')}</TableHead>
                <TableHead>{t('by')}</TableHead>
                <TableHead>{t('reason')}</TableHead>
                <TableHead>{t('ended')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {views.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="whitespace-nowrap text-xs">{fmt(i.startedAt)}</TableCell>
                  <TableCell>{orgName(i.tenantId)}</TableCell>
                  <TableCell>{i.adminName ?? '·'}</TableCell>
                  <TableCell className="max-w-64 truncate" title={i.reason}>
                    {i.reason}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {i.endedAt ? fmt(i.endedAt) : t('expiresAt', { when: fmt(i.expiresAt) })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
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
        <Checkbox
          id={`${id}-on`}
          className="size-5"
          checked={on}
          onCheckedChange={(checked) => setOn(checked === true)}
        />
        {t('onSale')}
      </label>
      <Button type="submit" size="sm" disabled={act.busy}>
        {t('save')}
      </Button>
      <ActionResult error={act.error} />
    </form>
  );
}

export function PlansPricing() {
  const t = useTranslations('adm');
  const f = useFmt();
  const { data, error, reload } = useResource<Pricing>('/admin/pricing');
  if (error) return <AdminFailed error={error} />;
  if (!data) return <Loading as="cards" />;
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">{t('pricingNote')}</Alert>
      <Card>
        <CardTitle>{t('plans')}</CardTitle>
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {data.plans.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <p className="text-sm">
                <b>{p.name}</b> <span className="tabular-nums text-xs text-ink-soft">{p.code}</span> ·{' '}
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
                <span className="tabular-nums text-xs text-ink-soft">{p.code}</span>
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
    <TableRow>
      <TableCell className="font-mono text-xs">{c.key}</TableCell>
      <TableCell>{PLATFORM_LABEL[c.platform] ?? c.platform}</TableCell>
      <TableCell>
        <AdmBadge
          value={c.source}
          tone={c.source === 'missing' ? 'bad' : c.source === 'console' ? 'ok' : 'navy'}
        />
        {c.last4 ? <span className="ml-2 tabular-nums text-xs text-ink-soft">…{c.last4}</span> : null}
        {c.updatedAt ? <span className="block text-xs text-ink-soft">{fmt(c.updatedAt)}</span> : null}
      </TableCell>
      <TableCell>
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
        <ActionResult error={act.error} />
      </TableCell>
      <TableCell>
        {c.source === 'console' ? (
          <RowMenu label={t('actionsFor', { name: c.key })}>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`${t('clear')} ${c.key}`}
              disabled={act.busy}
              onClick={async () => {
                if (!(await confirmAction(t('confirmClear', { key: c.key })))) return;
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
      </TableCell>
    </TableRow>
  );
}

export function PlatformCredentials() {
  const t = useTranslations('adm');
  const { data, error, reload } = useResource<Cred[]>('/admin/credentials');
  const [q, setQ] = useState('');
  const [platform, setPlatform] = useState('');
  if (error) return <AdminFailed error={error} />;
  if (!data) return <Loading as="table" />;
  const label = (p: string) => PLATFORM_LABEL[p] ?? p;
  const rows = data.filter(
    (c) => (!platform || c.platform === platform) && matches(q, c.key, label(c.platform)),
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">{t('credsIntro')}</p>
      <Card className="bg-card">
        <TableToolbar title={t('appSettings')} searchLabel={t('searchSettings')} query={q} onQuery={setQ}>
          <SelectField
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
          </SelectField>
        </TableToolbar>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('setting')}</TableHead>
                <TableHead>{t('platform')}</TableHead>
                <TableHead>{t('source')}</TableHead>
                <TableHead>{t('setValue')}</TableHead>
                <TableHead>{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <CredRow key={c.key} c={c} onChanged={() => void reload()} />
              ))}
            </TableBody>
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
  if (!flags.data) return <Loading as="split" />;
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
              <SelectField
                aria-label={t('state')}
                className="w-auto"
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                <option value="">{t('allStates')}</option>
                <option value="on">{t('on')}</option>
                <option value="off">{t('off')}</option>
              </SelectField>
            </TableToolbar>
            {rows.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('flag')}</TableHead>
                    <TableHead>{t('appliesTo')}</TableHead>
                    <TableHead>{t('state')}</TableHead>
                    <TableHead>{t('rollout')}</TableHead>
                    <TableHead>{t('actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell>
                        <span className="font-mono text-xs">{x.key}</span>
                        {x.description ? (
                          <span className="block text-xs font-normal text-ink-soft">{x.description}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs">{target(x)}</TableCell>
                      <TableCell>
                        <Badge tone={x.enabled ? 'ok' : 'bad'}>{x.enabled ? t('on') : t('off')}</Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">{x.tenantId ? '·' : `${x.rollout}%`}</TableCell>
                      <TableCell>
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
                              if (!(await confirmAction(t('confirmDeleteFlag', { key: x.key })))) return;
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
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <NoMatches />
            )}
          </Card>
        )}
        <ActionResult error={act.error} />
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
            <SelectField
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
            </SelectField>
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
              onCheckedChange={(checked) => setF({ ...f, enabled: checked === true })}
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
          <SelectField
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
          </SelectField>
        </TableToolbar>
        {!list.data ? (
          <Loading as="table" />
        ) : !list.data.length ? (
          <div className="mt-3">
            <Empty>{t('noTickets')}</Empty>
          </div>
        ) : !rows.length ? (
          <NoMatches />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t('subjectLine')}</TableHead>
                <TableHead>{t('organisation')}</TableHead>
                <TableHead>{t('priority')}</TableHead>
                <TableHead>{t('status')}</TableHead>
                <TableHead>{t('updated')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((x) => (
                <Fragment key={x.id}>
                  <TableRow>
                    <TableCell className="tabular-nums">{x.number}</TableCell>
                    <TableCell>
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
                    </TableCell>
                    <TableCell className="text-sm">{x.tenantName ?? '·'}</TableCell>
                    <TableCell>
                      <label className="sr-only" htmlFor={`pri-${x.id}`}>
                        {t('priority')} #{x.number}
                      </label>
                      <SelectField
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
                      </SelectField>
                    </TableCell>
                    <TableCell>
                      <AdmBadge value={x.status} tone={statusTone(x.status)} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{fmt(x.updatedAt)}</TableCell>
                  </TableRow>
                  {open === x.id ? (
                    <TableRow>
                      <TableCell colSpan={6} className="bg-panel px-3 py-3">
                        <TicketThread
                          path={`/admin/tickets/${x.id}`}
                          staff
                          onChanged={() => void list.reload()}
                        />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <ActionResult error={act.error} />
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
  if (!tenants.data) return <Loading as="dashboard" />;
  const rows = tenants.data;
  const full = rows.length >= LIST_MAX;
  const count = (n: number, capped: boolean) => (capped ? `${n}+` : n);
  const newest = [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const more = (href: string, label: string) => (
    <Link
      href={href}
      className="text-sm font-semibold text-primary underline"
      aria-label={`${t('viewAll')}: ${label}`}
    >
      {t('viewAll')}
    </Link>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          icon={Building2}
          label={t('organisations')}
          value={count(rows.length, full)}
          href="/admin/tenants"
        />
        <Kpi
          icon={CirclePause}
          label={t('st.suspended')}
          value={count(rows.filter((r) => r.status === 'suspended').length, full)}
          href="/admin/tenants?status=suspended"
        />
        <Kpi
          icon={Users}
          label={t('members')}
          value={count(
            rows.reduce((a, r) => a + r.members, 0),
            full,
          )}
          href="/admin/tenants"
        />
        <Kpi
          icon={LifeBuoy}
          label={t('openTickets')}
          value={tickets.data ? count(tickets.data.length, tickets.data.length >= LIST_MAX) : '·'}
          href="/admin/support-tickets"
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
