'use client';
/**
 * Settings (3.6): workspace, language and region, integrations, outgoing webhooks (Standard Webhooks signing,
 * retries and a delivery log), and the Developer API (personal access tokens and the API reference). The
 * Workspace tab also holds DigiSol support tickets and, behind a feature flag, the desktop app downloads.
 */
import { can } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { Alert } from '@/components/ui/alert';
import { confirmAction } from '@/components/ui/confirm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, useAction } from '../engage/shared';
import { AdmBadge, CheckGroup, SecretOnce, statusTone } from './shared';
import { apiBase, KeyManager } from './security';

const effectiveRoles = (me: Me) => (me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles);

// ── Workspace ──────────────────────────────────────────────────────────────────────────────────────────────

interface WorkspaceSettingsData {
  id: string;
  name: string;
  slug: string;
  type: 'internal' | 'client';
  timezone: string;
  locale: string;
  division: string | null;
  costCentre: string | null;
  clientName: string | null;
}

const ZONES = [
  'Africa/Douala',
  'Africa/Lagos',
  'Africa/Abidjan',
  'Africa/Nairobi',
  'Africa/Johannesburg',
  'Europe/Paris',
  'Europe/London',
  'America/New_York',
  'UTC',
];

function WorkspaceForm({
  data,
  canEdit,
  onSaved,
}: {
  data: WorkspaceSettingsData;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const t = useTranslations('adm');
  const act = useAction();
  const [f, setF] = useState({ name: data.name, timezone: data.timezone, locale: data.locale });
  return (
    <form
      method="post"
      className="mt-3 flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await act.run('/settings/workspace', { method: 'PATCH', body: f }, t('saved'))) onSaved();
      }}
    >
      <Field label={t('name')} htmlFor="ws-name">
        <Input
          id="ws-name"
          value={f.name}
          disabled={!canEdit}
          minLength={2}
          maxLength={120}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('timezone')} htmlFor="ws-tz" hint={t('wsTimezoneHint')}>
          <SelectField
            id="ws-tz"
            value={f.timezone}
            disabled={!canEdit}
            onChange={(e) => setF({ ...f, timezone: e.target.value })}
          >
            {[...new Set([f.timezone, ...ZONES])].map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label={t('postLanguage')} htmlFor="ws-locale" hint={t('postLanguageHint')}>
          <SelectField
            id="ws-locale"
            value={f.locale}
            disabled={!canEdit}
            onChange={(e) => setF({ ...f, locale: e.target.value })}
          >
            <option value="fr">Français</option>
            <option value="en">English</option>
          </SelectField>
        </Field>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-ink-soft">{t('wsType')}</dt>
        <dd>
          <Badge tone={data.type === 'client' ? 'client' : 'internal'}>{t(`wst.${data.type}`)}</Badge>
        </dd>
        <dt className="text-ink-soft">{t('slug')}</dt>
        <dd className="font-mono text-xs">{data.slug}</dd>
        {data.division ? (
          <>
            <dt className="text-ink-soft">{t('division')}</dt>
            <dd>{data.division}</dd>
          </>
        ) : null}
        {data.costCentre ? (
          <>
            <dt className="text-ink-soft">{t('costCentre')}</dt>
            <dd className="tabular-nums text-xs">{data.costCentre}</dd>
          </>
        ) : null}
        {data.clientName ? (
          <>
            <dt className="text-ink-soft">{t('client')}</dt>
            <dd>{data.clientName}</dd>
          </>
        ) : null}
      </dl>
      {canEdit ? (
        <Button type="submit" className="self-start" disabled={act.busy}>
          {t('save')}
        </Button>
      ) : (
        <p className="text-xs text-ink-faint">{t('needsPermission')}</p>
      )}
      <ActionResult error={act.error} done={act.done} />
    </form>
  );
}

interface Ticket {
  id: string;
  number: number;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  _count?: { messages: number };
}
interface TicketDetail extends Ticket {
  messages: { id: string; authorName: string | null; fromStaff: boolean; body: string; createdAt: string }[];
}

/** DigiSol support: open a ticket, follow the thread, reply and close. Shared by Settings and Super Admin. */
export function TicketThread({
  path,
  onChanged,
  staff,
}: {
  path: string;
  onChanged: () => void;
  staff?: boolean;
}) {
  const t = useTranslations('adm');
  const fmt = useDate();
  const detail = useResource<TicketDetail & { tenantName?: string | null }>(path);
  const act = useAction();
  const [body, setBody] = useState('');
  const [next, setNext] = useState('');
  if (detail.error) return <Failed error={detail.error} />;
  if (!detail.data) return <Loading />;
  const d = detail.data;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-semibold">
          #{d.number} · {d.subject}
        </h4>
        <AdmBadge value={d.status} tone={statusTone(d.status)} />
        {d.tenantName ? <span className="text-xs text-ink-soft">{d.tenantName}</span> : null}
      </div>
      <ol className="flex flex-col gap-2">
        {d.messages.map((m) => (
          <li
            key={m.id}
            className={`rounded-md border px-3 py-2 text-sm ${m.fromStaff ? 'border-navy/30 bg-navy-soft' : 'border-line bg-card'}`}
          >
            <p className="text-xs text-ink-soft">
              <b>{m.fromStaff ? t('digisolSupport') : (m.authorName ?? t('you'))}</b> · {fmt(m.createdAt)}
            </p>
            <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ol>
      {d.status !== 'closed' || staff ? (
        <form
          method="post"
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const payload = staff && next ? { body, status: next } : { body };
            if (
              (await act.run(`${path}/messages`, { method: 'POST', body: payload }, t('replySent'))) !== null
            ) {
              setBody('');
              await detail.reload();
              onChanged();
            }
          }}
        >
          <Field label={t('reply')} htmlFor={`reply-${d.id}`}>
            <Textarea
              id={`reply-${d.id}`}
              className="min-h-20 bg-card"
              value={body}
              maxLength={10_000}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </Field>
          <div className="flex flex-wrap items-end gap-2">
            {staff ? (
              <Field label={t('thenSetStatus')} htmlFor={`next-${d.id}`}>
                <SelectField id={`next-${d.id}`} value={next} onChange={(e) => setNext(e.target.value)}>
                  <option value="">{t('keepStatus')}</option>
                  {['waiting_on_customer', 'open', 'closed'].map((s) => (
                    <option key={s} value={s}>
                      {t(`st.${s}` as never)}
                    </option>
                  ))}
                </SelectField>
              </Field>
            ) : null}
            <Button type="submit" disabled={act.busy || !body.trim()}>
              {t('sendReply')}
            </Button>
            {!staff && d.status !== 'closed' ? (
              <Button
                type="button"
                variant="outline"
                disabled={act.busy}
                onClick={async () => {
                  if ((await act.run(`${path}/close`, { method: 'POST' }, t('ticketClosed'))) !== null) {
                    await detail.reload();
                    onChanged();
                  }
                }}
              >
                {t('closeTicket')}
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
      <ActionResult error={act.error} done={act.done} />
    </div>
  );
}

function SupportCard() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const tickets = useResource<Ticket[]>('/support/tickets');
  const act = useAction();
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState({ subject: '', category: 'question', priority: 'normal', body: '' });
  return (
    <Card className="lg:col-span-2">
      <CardTitle>{t('support')}</CardTitle>
      <p className="mt-1 text-sm text-ink-soft">{t('supportIntro')}</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-3">
          {tickets.error ? (
            <Failed error={tickets.error} />
          ) : !tickets.data ? (
            <Loading />
          ) : !tickets.data.length ? (
            <Empty>{t('noTickets')}</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>{t('subjectLine')}</TableHead>
                  <TableHead>{t('status')}</TableHead>
                  <TableHead>{t('updated')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.data.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell className="tabular-nums">{x.number}</TableCell>
                    <TableCell>
                      <Button
                        variant="link"
                        className="h-auto whitespace-normal text-left"
                        aria-expanded={open === x.id}
                        onClick={() => setOpen(open === x.id ? null : x.id)}
                      >
                        {x.subject}
                      </Button>
                    </TableCell>
                    <TableCell>
                      <AdmBadge value={x.status} tone={statusTone(x.status)} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{fmt(x.updatedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {open ? (
            <TicketThread
              key={open}
              path={`/support/tickets/${open}`}
              onChanged={() => void tickets.reload()}
            />
          ) : null}
        </div>
        <form
          method="post"
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await act.run<Ticket>(
              '/support/tickets',
              { method: 'POST', body: f },
              t('ticketOpened'),
            );
            if (r) {
              setF({ subject: '', category: 'question', priority: 'normal', body: '' });
              await tickets.reload();
              setOpen(r.id);
            }
          }}
        >
          <h4 className="text-sm font-semibold">{t('newTicket')}</h4>
          <Field label={t('subjectLine')} htmlFor="tk-subject">
            <Input
              id="tk-subject"
              value={f.subject}
              minLength={4}
              maxLength={160}
              required
              onChange={(e) => setF({ ...f, subject: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('category')} htmlFor="tk-cat">
              <SelectField
                id="tk-cat"
                value={f.category}
                onChange={(e) => setF({ ...f, category: e.target.value })}
              >
                {['question', 'problem', 'billing', 'data_request', 'other'].map((c) => (
                  <option key={c} value={c}>
                    {t(`cat.${c}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('priority')} htmlFor="tk-pri">
              <SelectField
                id="tk-pri"
                value={f.priority}
                onChange={(e) => setF({ ...f, priority: e.target.value })}
              >
                {['low', 'normal', 'high', 'urgent'].map((c) => (
                  <option key={c} value={c}>
                    {t(`pri.${c}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
          <Field label={t('describe')} htmlFor="tk-body">
            <Textarea
              id="tk-body"
              className="min-h-24 bg-card"
              value={f.body}
              maxLength={10_000}
              required
              onChange={(e) => setF({ ...f, body: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={act.busy}>
            {t('openTicket')}
          </Button>
          <ActionResult error={act.error} done={act.done} />
        </form>
      </div>
    </Card>
  );
}

/** Desktop installers, shown when the platform flag is on and a download location is configured. */
function DesktopCard() {
  const t = useTranslations('adm');
  const flags = useResource<string[]>('/flags');
  if (!flags.data?.includes('desktop.app_download')) return null;
  const url = process.env.NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL;
  return (
    <Card>
      <CardTitle>{t('desktopApp')}</CardTitle>
      <p className="mt-1 text-sm text-ink-soft">{t('desktopIntro')}</p>
      <ul className="mt-2 list-disc pl-5 text-sm">
        <li>{t('desktopWin')}</li>
        <li>{t('desktopMac')}</li>
        <li>{t('desktopLinux')}</li>
      </ul>
      {url ? (
        <a className="mt-3 inline-block text-sm font-semibold text-info underline" href={url} rel="noopener">
          {t('desktopDownload')}
        </a>
      ) : (
        <p className="mt-3 text-xs text-ink-faint">{t('desktopAskAdmin')}</p>
      )}
    </Card>
  );
}

export function WorkspaceSettings({ me }: { me: Me }) {
  const t = useTranslations('adm');
  const canEdit = can(effectiveRoles(me), 'settings:workspace');
  const ws = useResource<WorkspaceSettingsData>(canEdit ? '/settings/workspace' : null);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('thisWorkspace')}</CardTitle>
        {!canEdit ? (
          <p className="mt-2 text-sm text-ink-soft">{t('needsPermission')}</p>
        ) : ws.error ? (
          <Failed error={ws.error} />
        ) : !ws.data ? (
          <Loading />
        ) : (
          <WorkspaceForm key={ws.data.id} data={ws.data} canEdit={canEdit} onSaved={() => void ws.reload()} />
        )}
      </Card>
      <DesktopCard />
      <SupportCard />
    </div>
  );
}

// ── Language & Region ──────────────────────────────────────────────────────────────────────────────────────

const FORMATS = { dmy: 'dd/MM/yyyy', mdy: 'MM/dd/yyyy', ymd: 'yyyy-MM-dd' } as const;

export function LanguageRegion({ me }: { me: Me }) {
  const t = useTranslations('adm');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const act = useAction();
  const [f, setF] = useState<{ locale: 'en' | 'fr'; timezone: string; dateFormat: keyof typeof FORMATS }>({
    locale: me.locale === 'fr' ? 'fr' : 'en',
    timezone: me.timezone ?? 'Africa/Douala',
    dateFormat: me.dateFormat ?? 'dmy',
  });
  const sample = new Date(Date.UTC(2026, 11, 24, 15, 30));
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: f.timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(sample);
  const p = (k: string) => parts.find((x) => x.type === k)?.value ?? '';
  const date =
    f.dateFormat === 'dmy'
      ? `${p('day')}/${p('month')}/${p('year')}`
      : f.dateFormat === 'mdy'
        ? `${p('month')}/${p('day')}/${p('year')}`
        : `${p('year')}-${p('month')}-${p('day')}`;
  return (
    <Card className="max-w-xl">
      <CardTitle>{t('languageRegion')}</CardTitle>
      <form
        method="post"
        className="mt-3 flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (me.impersonation) return;
          if ((await act.run('/me', { method: 'PATCH', body: f }, t('saved'))) !== null) {
            if (f.locale !== locale) router.replace(pathname, { locale: f.locale });
            else router.refresh();
          }
        }}
      >
        <Field label={t('appLanguage')} htmlFor="lr-locale" hint={t('appLanguageHint')}>
          <SelectField
            id="lr-locale"
            value={f.locale}
            onChange={(e) => setF({ ...f, locale: e.target.value as 'en' | 'fr' })}
          >
            <option value="en">English</option>
            <option value="fr">Français</option>
          </SelectField>
        </Field>
        <Field label={t('timezone')} htmlFor="lr-tz">
          <SelectField
            id="lr-tz"
            value={f.timezone}
            onChange={(e) => setF({ ...f, timezone: e.target.value })}
          >
            {[...new Set([f.timezone, ...ZONES])].map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label={t('dateFormat')} htmlFor="lr-df">
          <SelectField
            id="lr-df"
            value={f.dateFormat}
            onChange={(e) => setF({ ...f, dateFormat: e.target.value as keyof typeof FORMATS })}
          >
            {Object.entries(FORMATS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectField>
        </Field>
        <p className="rounded-md bg-panel px-3 py-2 text-sm" aria-live="polite">
          {t('preview')}: <b suppressHydrationWarning>{`${date} ${p('hour')}:${p('minute')}`}</b> ·{' '}
          {t('currency')}:{' '}
          <b suppressHydrationWarning>
            {new Intl.NumberFormat(f.locale === 'fr' ? 'fr-FR' : 'en-GB', {
              style: 'currency',
              currency: 'XAF',
              maximumFractionDigits: 0,
            }).format(25000)}
          </b>
        </p>
        <Button type="submit" className="self-start" disabled={act.busy || Boolean(me.impersonation)}>
          {t('save')}
        </Button>
        <ActionResult error={act.error} done={act.done} />
      </form>
    </Card>
  );
}

// ── Integrations ───────────────────────────────────────────────────────────────────────────────────────────

interface Integrations {
  services: { id: string; mode: 'live' | 'test'; platforms?: string[] }[];
  channels: { platform: string; status: string; count: number }[];
}

export function IntegrationsTab({ me }: { me: Me }) {
  const t = useTranslations('adm');
  const allowed = can(effectiveRoles(me), 'settings:workspace');
  const { data, error } = useResource<Integrations>(allowed ? '/settings/integrations' : null);
  if (!allowed) return <Alert tone="info">{t('needsPermission')}</Alert>;
  if (error) return <Failed error={error} />;
  if (!data) return <Loading />;
  const byPlatform = new Map<string, { status: string; count: number }[]>();
  for (const c of data.channels) byPlatform.set(c.platform, [...(byPlatform.get(c.platform) ?? []), c]);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">{t('integrationsIntro')}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('service')}</TableHead>
            <TableHead>{t('modeCol')}</TableHead>
            <TableHead>{t('details')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.services.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-medium">{t(`svc.${s.id}` as never)}</TableCell>
              <TableCell>
                <Badge tone={s.mode === 'live' ? 'ok' : 'warn'}>{t(`mode.${s.mode}`)}</Badge>
              </TableCell>
              <TableCell className="text-xs text-ink-soft">
                {s.platforms
                  ? s.platforms.map((p) => PLATFORM_LABEL[p] ?? p).join(', ')
                  : t(`svcNote.${s.id}` as never)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Card>
        <CardTitle>{t('connectedChannels')}</CardTitle>
        {!byPlatform.size ? (
          <Empty>{t('noChannels')}</Empty>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[...byPlatform.entries()].map(([p, rows]) => (
              <li
                key={p}
                className="flex items-center justify-between rounded-md border border-line px-3 py-2 text-sm"
              >
                <span>{PLATFORM_LABEL[p] ?? p}</span>
                <span className="flex gap-1">
                  {rows.map((r) => (
                    <AdmBadge
                      key={r.status}
                      value={r.status}
                      tone={
                        r.status === 'connected'
                          ? 'ok'
                          : r.status === 'reconnect_needed' || r.status === 'permission_missing'
                            ? 'bad'
                            : 'warn'
                      }
                    />
                  ))}
                  <span className="sr-only">{rows.map((r) => `${r.count} ${r.status}`).join(', ')}</span>
                  <span aria-hidden className="tabular-nums text-ink-soft">
                    {rows.reduce((a, r) => a + r.count, 0)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs text-ink-faint">{t('testModeNote')}</p>
    </div>
  );
}

// ── Webhooks ───────────────────────────────────────────────────────────────────────────────────────────────

interface Hook {
  id: string;
  url: string;
  description: string;
  events: string[];
  active: boolean;
  failingSince: string | null;
  disabledReason: string | null;
  last7Days: { delivered: number; failed: number; pending: number };
}
interface Delivery {
  id: string;
  eventType: string;
  status: string;
  attempts: number;
  responseStatus: number | null;
  error: string | null;
  durationMs: number | null;
  nextAttemptAt: string | null;
  createdAt: string;
}

function Deliveries({ hook }: { hook: Hook }) {
  const t = useTranslations('adm');
  const fmt = useDate();
  const d = useResource<Delivery[]>(`/webhooks-out/${hook.id}/deliveries?limit=25`);
  const act = useAction();
  if (d.error) return <Failed error={d.error} />;
  if (!d.data) return <Loading />;
  if (!d.data.length) return <Empty>{t('noDeliveries')}</Empty>;
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('when')}</TableHead>
            <TableHead>{t('event')}</TableHead>
            <TableHead>{t('status')}</TableHead>
            <TableHead>{t('response')}</TableHead>
            <TableHead>
              <span className="sr-only">{t('actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {d.data.map((x) => (
            <TableRow key={x.id}>
              <TableCell className="whitespace-nowrap text-xs">{fmt(x.createdAt)}</TableCell>
              <TableCell className="tabular-nums text-xs">{x.eventType}</TableCell>
              <TableCell>
                <AdmBadge value={x.status} tone={statusTone(x.status)} />
                <span className="block text-xs text-ink-soft">{t('attempts', { n: x.attempts })}</span>
                {x.status === 'failed' && x.nextAttemptAt ? (
                  <span className="block text-xs text-ink-soft">
                    {t('nextTry', { when: fmt(x.nextAttemptAt) })}
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="text-xs">
                {x.responseStatus ? <span className="tabular-nums">HTTP {x.responseStatus}</span> : null}
                {x.durationMs != null ? <span className="text-ink-soft"> · {x.durationMs} ms</span> : null}
                {x.error ? <span className="block text-bad">{x.error}</span> : null}
              </TableCell>
              <TableCell>
                {x.status === 'failed' || x.status === 'gave_up' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={act.busy}
                    aria-label={`${t('retryNow')} ${x.eventType}`}
                    onClick={async () => {
                      if (
                        (await act.run(
                          `/webhooks-out/deliveries/${x.id}/retry`,
                          { method: 'POST' },
                          t('retryQueued'),
                        )) !== null
                      )
                        await d.reload();
                    }}
                  >
                    {t('retryNow')}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ActionResult error={act.error} done={act.done} />
    </>
  );
}

export function Webhooks({ me }: { me: Me }) {
  const t = useTranslations('adm');
  const allowed = can(effectiveRoles(me), 'webhook:manage');
  const hooks = useResource<Hook[]>(allowed ? '/webhooks-out' : null);
  const events = useResource<string[]>(allowed ? '/webhooks-out/events' : null);
  const act = useAction();
  const [f, setF] = useState({ url: '', description: '', events: [] as string[] });
  const [secret, setSecret] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  if (!allowed) return <Alert tone="info">{t('needsPermission')}</Alert>;
  const evLabel = (e: string) => (t.has(`whe.${e}` as never) ? `${e} · ${t(`whe.${e}` as never)}` : e);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-soft">{t('webhooksIntro')}</p>
        {secret ? (
          <SecretOnce label={t('signingSecret')} secret={secret} onDone={() => setSecret(null)} />
        ) : null}
        {hooks.error ? (
          <Failed error={hooks.error} />
        ) : !hooks.data ? (
          <Loading />
        ) : !hooks.data.length ? (
          <Empty>{t('noWebhooks')}</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('endpoint')}</TableHead>
                <TableHead>{t('events')}</TableHead>
                <TableHead>{t('last7Days')}</TableHead>
                <TableHead>{t('status')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hooks.data.map((h) => (
                <Fragment key={h.id}>
                  <TableRow>
                    <TableCell>
                      <span className="block max-w-[16rem] truncate font-mono text-xs" title={h.url}>
                        {h.url}
                      </span>
                      {h.description ? (
                        <span className="block text-xs text-ink-soft">{h.description}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">{h.events.join(', ')}</TableCell>
                    <TableCell className="text-xs tabular-nums">{t('deliveryCounts', h.last7Days)}</TableCell>
                    <TableCell>
                      <AdmBadge
                        value={h.active ? 'active' : 'paused'}
                        tone={h.active ? (h.failingSince ? 'warn' : 'ok') : 'bad'}
                      />
                      {h.disabledReason ? (
                        <span className="block text-xs text-bad">{h.disabledReason}</span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          aria-expanded={open === h.id}
                          aria-label={`${t('deliveries')} ${h.url}`}
                          onClick={() => setOpen(open === h.id ? null : h.id)}
                        >
                          {t('deliveries')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={act.busy || !h.active}
                          aria-label={`${t('sendTest')} ${h.url}`}
                          onClick={async () => {
                            if (
                              (await act.run(
                                `/webhooks-out/${h.id}/test`,
                                { method: 'POST' },
                                t('testQueued'),
                              )) !== null
                            )
                              setOpen(h.id);
                          }}
                        >
                          {t('sendTest')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={act.busy}
                          aria-label={`${h.active ? t('pause') : t('resume')} ${h.url}`}
                          onClick={async () => {
                            if (
                              (await act.run(
                                `/webhooks-out/${h.id}`,
                                { method: 'PATCH', body: { active: !h.active } },
                                t('saved'),
                              )) !== null
                            )
                              await hooks.reload();
                          }}
                        >
                          {h.active ? t('pause') : t('resume')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={act.busy}
                          aria-label={`${t('rotateSecret')} ${h.url}`}
                          onClick={async () => {
                            if (!(await confirmAction(t('confirmRotate')))) return;
                            const r = await act.run<{ secret: string }>(
                              `/webhooks-out/${h.id}/rotate-secret`,
                              { method: 'POST' },
                            );
                            if (r) setSecret(r.secret);
                          }}
                        >
                          {t('rotateSecret')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={act.busy}
                          aria-label={`${t('delete')} ${h.url}`}
                          onClick={async () => {
                            if (!(await confirmAction(t('confirmDeleteHook')))) return;
                            if (
                              (await act.run(`/webhooks-out/${h.id}`, { method: 'DELETE' }, t('deleted'))) !==
                              null
                            )
                              await hooks.reload();
                          }}
                        >
                          {t('delete')}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                  {open === h.id ? (
                    <TableRow>
                      <TableCell colSpan={5} className="bg-panel px-3 py-3">
                        <Deliveries hook={h} />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        )}
        <ActionResult error={act.error} done={act.done} />
      </div>
      <Card>
        <CardTitle>{t('addEndpoint')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await act.run<{ secret: string }>(
              '/webhooks-out',
              { method: 'POST', body: f },
              t('endpointAdded'),
            );
            if (r) {
              setSecret(r.secret);
              setF({ url: '', description: '', events: [] });
              await hooks.reload();
            }
          }}
        >
          <Field label={t('endpointUrl')} htmlFor="wh-url" hint={t('endpointUrlHint')}>
            <Input
              id="wh-url"
              type="url"
              inputMode="url"
              value={f.url}
              required
              maxLength={500}
              placeholder="https://"
              onChange={(e) => setF({ ...f, url: e.target.value })}
            />
          </Field>
          <Field label={t('descriptionOptional')} htmlFor="wh-desc">
            <Input
              id="wh-desc"
              value={f.description}
              maxLength={200}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          {events.data ? (
            <CheckGroup
              legend={t('events')}
              idPrefix="wh-ev"
              options={events.data}
              value={f.events}
              onChange={(v) => setF({ ...f, events: v })}
              labelOf={evLabel}
            />
          ) : (
            <Loading />
          )}
          <Button className="ml-auto" type="submit" disabled={act.busy || !f.events.length || !f.url}>
            {t('addEndpoint')}
          </Button>
          <p className="text-xs text-ink-faint">{t('signingNote')}</p>
        </form>
      </Card>
    </div>
  );
}

// ── Developer API ──────────────────────────────────────────────────────────────────────────────────────────

export function DeveloperApi({ me }: { me: Me }) {
  const t = useTranslations('adm');
  const base = apiBase();
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle>{t('apiReference')}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">{t('apiReferenceIntro')}</p>
        <ul className="mt-2 flex flex-wrap gap-4 text-sm">
          <li>
            <a className="font-semibold text-info underline" href="/api/docs" target="_blank" rel="noopener">
              {t('openDocs')}
            </a>
          </li>
          <li>
            <a
              className="font-semibold text-info underline"
              href="/api/openapi.json"
              target="_blank"
              rel="noopener"
            >
              {t('openSpec')}
            </a>
          </li>
        </ul>
        <p className="mt-3 text-xs font-semibold text-ink">{t('example')}</p>
        <pre
          suppressHydrationWarning
          className="mt-1 overflow-x-auto rounded-md bg-panel p-3 text-xs"
          tabIndex={0}
          aria-label={t('example')}
        >
          {`curl ${base}/posts \\\n  -H "Authorization: Bearer mdp_…" \\\n  -H "X-Workspace-Id: <workspace id>"`}
        </pre>
        <p className="mt-2 text-xs text-ink-faint">{t('rateNote')}</p>
      </Card>
      <KeyManager kind="personal" me={me} />
    </div>
  );
}
