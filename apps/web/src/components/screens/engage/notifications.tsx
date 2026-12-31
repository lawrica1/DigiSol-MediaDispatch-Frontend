'use client';
/** Notifications (3.4): notification centre, my channels and quiet hours, team rules, delivery log. */
import { CircleCheck, Clock, Send, CirclePause, CircleX } from 'lucide-react';
import { can, ROLES } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import type { Me } from '@/lib/types';
import { useLiveStatus } from '@/lib/publishing';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, useAction, useFmt } from './shared';

interface Notice {
  id: string;
  event: string | null;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}
interface EventPref {
  event: string;
  group: string;
  critical: boolean;
  channels: string[];
  digest: boolean;
  custom: boolean;
}
interface Prefs {
  email: string | null;
  quietHours: { start: string; end: string; tz?: string } | null;
  events: EventPref[];
}
interface Rule {
  id: string;
  event: string;
  roles: string[];
  userIds: string[];
  channels: string[];
  critical: boolean;
  active: boolean;
  tenantWide: boolean;
}
interface Delivery {
  id: string;
  channel: 'in_app' | 'email';
  recipient: string;
  person: string | null;
  provider: string | null;
  status: string;
  reason: string | null;
  event: string | null;
  title: string | null;
  sentAt: string | null;
  createdAt: string;
}

const sevTone = (s: string) => (s === 'critical' ? 'bad' : s === 'warning' ? 'warn' : 'info');
const dTone = (s: string) =>
  s === 'delivered' || s === 'sent' ? 'ok' : s === 'failed' ? 'bad' : s === 'held' ? 'warn' : 'navy';

/** A label for an event key, falling back to the key itself for events added later. */
function useEventLabel() {
  const t = useTranslations('eng');
  return (e: string | null) =>
    e && t.has(`nevent.${e.replace('.', '_')}` as never)
      ? t(`nevent.${e.replace('.', '_')}` as never)
      : (e ?? '–');
}

function useStamp() {
  const f = useFmt();
  return (d: string | null) =>
    d ? new Intl.DateTimeFormat(f.tag, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d)) : '–';
}

/** Notifications › Notification Center: my notices, newest first, with mark read. */
export function NotificationCenter() {
  const t = useTranslations('eng');
  const stamp = useStamp();
  const label = useEventLabel();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const res = useResource<{ unread: number; items: Notice[] }>(
    `/notifications${unreadOnly ? '?unread=true' : ''}`,
  );
  const act = useAction();
  useLiveStatus(() => res.reload(), ['notification.created']);
  const mark = async (ids: string[] | 'all') => {
    if (await act.run('/notifications/read', { method: 'POST', body: { ids } })) res.reload();
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>
          {t('notices')}{' '}
          {res.data ? (
            <Badge tone={res.data.unread ? 'warn' : 'ok'}>{t('unreadN', { n: res.data.unread })}</Badge>
          ) : null}
        </CardTitle>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={unreadOnly} onCheckedChange={(checked) => setUnreadOnly(checked === true)} />
            {t('unreadOnly')}
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={act.busy || !res.data?.unread}
            onClick={() => void mark('all')}
          >
            {t('markAllRead')}
          </Button>
        </div>
      </div>
      <ActionResult error={act.error} />
      {res.loading && !res.data ? <Loading /> : null}
      {res.error ? <Failed error={res.error} /> : null}
      {res.data && !res.data.items.length ? <Empty>{t('noNotices')}</Empty> : null}
      <ul className="mt-3 flex flex-col divide-y divide-line-soft">
        {res.data?.items.map((n) => (
          <li
            key={n.id}
            className={`flex flex-wrap items-start justify-between gap-3 py-3 ${n.readAt ? '' : 'font-medium'}`}
          >
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                {!n.readAt ? <span className="sr-only">{t('unreadMark')}</span> : null}
                <Badge tone={sevTone(n.severity)}>{t(`severity.${n.severity}` as never)}</Badge>
                {n.link ? (
                  <Link
                    href={n.link}
                    className="text-info underline-offset-2 hover:underline"
                    onClick={() => !n.readAt && void mark([n.id])}
                  >
                    {n.title}
                  </Link>
                ) : (
                  <span>{n.title}</span>
                )}
              </p>
              {n.body ? <p className="mt-1 text-sm font-normal text-ink-soft">{n.body}</p> : null}
              <p className="mt-1 text-xs font-normal text-ink-faint">
                {label(n.event)} · {stamp(n.createdAt)}
              </p>
            </div>
            {!n.readAt ? (
              <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => void mark([n.id])}>
                {t('markRead')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Notifications › Channels: in-app and email per event, the morning digest, and quiet hours. */
export function Channels() {
  const t = useTranslations('eng');
  const label = useEventLabel();
  const res = useResource<Prefs>('/notifications/prefs');
  const [draft, setDraft] = useState<{
    events: EventPref[];
    quiet: boolean;
    start: string;
    end: string;
  } | null>(null);
  const act = useAction();
  if (res.loading && !res.data) return <Loading as="cards" />;
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return null;
  const d = draft ?? {
    events: res.data.events,
    quiet: !!res.data.quietHours,
    start: res.data.quietHours?.start ?? '21:00',
    end: res.data.quietHours?.end ?? '07:00',
  };
  const setEvent = (e: string, patch: Partial<EventPref>) =>
    setDraft({ ...d, events: d.events.map((x) => (x.event === e ? { ...x, ...patch } : x)) });
  const save = async () => {
    const ok = await act.run(
      '/notifications/prefs',
      {
        method: 'PUT',
        body: {
          events: d.events.map((e) => ({ event: e.event, channels: e.channels, digest: e.digest })),
          quietHours: d.quiet ? { start: d.start, end: d.end, tz: 'Africa/Douala' } : null,
        },
      },
      t('saved'),
    );
    if (ok !== null) {
      setDraft(null);
      res.reload();
    }
  };
  const groups = [...new Set(d.events.map((e) => e.group))];
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle>{t('myChannels')}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">{t('channelsIntro', { email: res.data.email ?? '–' })}</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('event')}</TableHead>
              <TableHead>{t('inApp')}</TableHead>
              <TableHead>{t('email')}</TableHead>
              <TableHead>{t('digest')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => [
              <TableRow key={g}>
                <TableCell colSpan={4} className="bg-panel text-sm font-medium text-ink-soft">
                  {t(`ngroup.${g}` as never)}
                </TableCell>
              </TableRow>,
              ...d.events
                .filter((e) => e.group === g)
                .map((e) => {
                  const email = e.channels.includes('email');
                  const id = `pref-${e.event.replace('.', '-')}`;
                  return (
                    <TableRow key={e.event}>
                      <TableCell>
                        {label(e.event)} {e.critical ? <Badge tone="bad">{t('critical')}</Badge> : null}
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-ink-soft">{t('always')}</span>
                      </TableCell>
                      <TableCell>
                        <Checkbox
                          id={`${id}-email`}
                          aria-label={`${label(e.event)}: ${t('email')}`}
                          checked={email || e.critical}
                          disabled={e.critical}
                          onCheckedChange={(checked) =>
                            setEvent(e.event, {
                              channels: checked === true ? ['in_app', 'email'] : ['in_app'],
                              digest: checked === true ? e.digest : false,
                            })
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Checkbox
                          id={`${id}-digest`}
                          aria-label={`${label(e.event)}: ${t('digest')}`}
                          checked={e.digest}
                          disabled={e.critical || !email}
                          onCheckedChange={(checked) => setEvent(e.event, { digest: checked === true })}
                        />
                      </TableCell>
                    </TableRow>
                  );
                }),
            ])}
          </TableBody>
        </Table>
        <p className="mt-2 text-xs text-ink-faint">{t('criticalNote')}</p>
      </Card>
      <Card>
        <CardTitle>{t('quietHours')}</CardTitle>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <Checkbox
            checked={d.quiet}
            onCheckedChange={(checked) => setDraft({ ...d, quiet: checked === true })}
          />
          {t('quietOn')}
        </label>
        {d.quiet ? (
          <div className="mt-3 flex flex-wrap gap-4">
            <Field label={t('from')} htmlFor="qh-start">
              <Input
                id="qh-start"
                type="time"
                value={d.start}
                onChange={(e) => setDraft({ ...d, start: e.target.value })}
              />
            </Field>
            <Field label={t('until')} htmlFor="qh-end">
              <Input
                id="qh-end"
                type="time"
                value={d.end}
                onChange={(e) => setDraft({ ...d, end: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <p className="mt-2 text-xs text-ink-faint">{t('quietNote')}</p>
      </Card>
      <div className="flex items-center gap-3">
        <Button disabled={act.busy || !draft} onClick={() => void save()}>
          {t('save')}
        </Button>
        {draft ? (
          <Button variant="ghost" onClick={() => setDraft(null)}>
            {t('discard')}
          </Button>
        ) : null}
      </div>
      <ActionResult error={act.error} />
    </div>
  );
}

const RULE_ROLES = ROLES.filter((r) => r !== 'super_admin');

/** Notifications › Rules: who else hears about team events (by role), on which channels. */
export function Rules({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tr = useTranslations('roles');
  const label = useEventLabel();
  const allowed = can(me.roles, 'notification:rules_manage');
  const res = useResource<Rule[]>(allowed ? '/notification-rules' : null);
  const prefs = useResource<Prefs>('/notifications/prefs');
  const act = useAction();
  const blank = {
    id: null as string | null,
    event: '',
    roles: [] as string[],
    email: false,
    critical: false,
    active: true,
  };
  const [form, setForm] = useState(blank);
  if (!allowed) return <Empty>{t('noPermission')}</Empty>;
  const events = prefs.data?.events.map((e) => e.event) ?? [];
  const save = async () => {
    const body = {
      event: form.event,
      roles: form.roles,
      userIds: [],
      channels: form.email ? ['in_app', 'email'] : ['in_app'],
      critical: form.critical,
      active: form.active,
    };
    const ok = await act.run(
      form.id ? `/notification-rules/${form.id}` : '/notification-rules',
      { method: form.id ? 'PUT' : 'POST', body },
      t('saved'),
    );
    if (ok !== null) {
      setForm(blank);
      res.reload();
    }
  };
  const remove = async (id: string) => {
    if ((await act.run(`/notification-rules/${id}`, { method: 'DELETE' }, t('deleted'))) !== null)
      res.reload();
  };
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle>{t('teamRules')}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">{t('rulesIntro')}</p>
        {res.loading && !res.data ? <Loading as="table" /> : null}
        {res.error ? <Failed error={res.error} /> : null}
        {res.data && !res.data.length ? <Empty>{t('noRules')}</Empty> : null}
        {res.data?.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('event')}</TableHead>
                <TableHead>{t('roles')}</TableHead>
                <TableHead>{t('channelsCol')}</TableHead>
                <TableHead>{t('status')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    {label(r.event)} {r.critical ? <Badge tone="bad">{t('critical')}</Badge> : null}
                    {r.tenantWide ? <Badge tone="navy">{t('allWorkspaces')}</Badge> : null}
                  </TableCell>
                  <TableCell>{r.roles.map((x) => tr(x as never)).join(', ') || '–'}</TableCell>
                  <TableCell>
                    {r.channels.map((c) => (c === 'email' ? t('email') : t('inApp'))).join(' + ')}
                  </TableCell>
                  <TableCell>
                    <Badge tone={r.active ? 'ok' : 'navy'}>{r.active ? t('active') : t('off')}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setForm({
                          id: r.id,
                          event: r.event,
                          roles: r.roles,
                          email: r.channels.includes('email'),
                          critical: r.critical,
                          active: r.active,
                        })
                      }
                    >
                      {t('edit')}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => void remove(r.id)}>
                      {t('delete')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </Card>
      <Card>
        <CardTitle>{form.id ? t('editRule') : t('addRule')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label={t('event')} htmlFor="rule-event">
            <SelectField
              id="rule-event"
              value={form.event}
              onChange={(e) => setForm({ ...form, event: e.target.value })}
              required
            >
              <option value="">{t('choose')}</option>
              {events.map((e) => (
                <option key={e} value={e}>
                  {label(e)}
                </option>
              ))}
            </SelectField>
          </Field>
          <fieldset>
            <legend className="text-sm font-medium">{t('roles')}</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {RULE_ROLES.map((r) => (
                <label key={r} className="flex items-center gap-1.5 text-sm">
                  <Checkbox
                    checked={form.roles.includes(r)}
                    onCheckedChange={(checked) =>
                      setForm({
                        ...form,
                        roles: checked === true ? [...form.roles, r] : form.roles.filter((x) => x !== r),
                      })
                    }
                  />
                  {tr(r as never)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-1.5">
              <Checkbox
                checked={form.email}
                onCheckedChange={(checked) => setForm({ ...form, email: checked === true })}
              />
              {t('alsoEmail')}
            </label>
            <label className="flex items-center gap-1.5">
              <Checkbox
                checked={form.critical}
                onCheckedChange={(checked) => setForm({ ...form, critical: checked === true })}
              />
              {t('ignoreQuiet')}
            </label>
            <label className="flex items-center gap-1.5">
              <Checkbox
                checked={form.active}
                onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
              />
              {t('active')}
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={act.busy || !form.event || !form.roles.length}>
              {t('save')}
            </Button>
            {form.id ? (
              <Button type="button" variant="ghost" onClick={() => setForm(blank)}>
                {t('cancel')}
              </Button>
            ) : null}
          </div>
        </form>
        <ActionResult error={act.error} />
      </Card>
    </div>
  );
}

/** Notifications › Delivery Log: every in-app and email delivery; email addresses are masked. */
export function DeliveryLog({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const stamp = useStamp();
  const label = useEventLabel();
  const allowed = can(me.roles, 'notification:rules_manage');
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const q = new URLSearchParams();
  if (status) q.set('status', status);
  if (channel) q.set('channel', channel);
  const res = useResource<{ last7d: Record<string, number>; items: Delivery[] }>(
    allowed ? `/notifications/delivery-log${q.size ? `?${q}` : ''}` : null,
  );
  if (!allowed) return <Empty>{t('noPermission')}</Empty>;
  const STATUSES = {
    delivered: CircleCheck,
    queued: Clock,
    sent: Send,
    held: CirclePause,
    failed: CircleX,
  };
  const s = res.data?.last7d ?? {};
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {Object.entries(STATUSES).map(([k, icon]) => (
          <Kpi
            icon={icon}
            key={k}
            label={t(`dstatus.${k}` as never)}
            value={s[k] ?? 0}
            note={t('last7')}
            onClick={() => setStatus(status === k ? '' : k)}
            active={status === k}
            target="deliveries"
          />
        ))}
      </div>
      <Card id="deliveries">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CardTitle>{t('deliveries')}</CardTitle>
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="dl-status">{t('status')}</Label>
              <SelectField
                id="dl-status"
                className="h-9 w-auto"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">{t('all')}</option>
                {Object.keys(STATUSES).map((k) => (
                  <option key={k} value={k}>
                    {t(`dstatus.${k}` as never)}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="dl-channel">{t('channel')}</Label>
              <SelectField
                id="dl-channel"
                className="h-9 w-auto"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              >
                <option value="">{t('all')}</option>
                <option value="in_app">{t('inApp')}</option>
                <option value="email">{t('email')}</option>
              </SelectField>
            </div>
          </div>
        </div>
        {res.loading && !res.data ? <Loading as="table" /> : null}
        {res.error ? <Failed error={res.error} /> : null}
        {res.data && !res.data.items.length ? <Empty>{t('noDeliveries')}</Empty> : null}
        {res.data?.items.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('event')}</TableHead>
                <TableHead>{t('channel')}</TableHead>
                <TableHead>{t('recipient')}</TableHead>
                <TableHead>{t('status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="whitespace-nowrap tabular-nums text-xs">
                    {stamp(d.sentAt ?? d.createdAt)}
                  </TableCell>
                  <TableCell>
                    {label(d.event)}
                    {d.title ? <p className="text-xs text-ink-soft">{d.title}</p> : null}
                  </TableCell>
                  <TableCell>{d.channel === 'email' ? t('email') : t('inApp')}</TableCell>
                  <TableCell>
                    {d.channel === 'email' ? (
                      <span className="tabular-nums text-xs">{d.recipient}</span>
                    ) : (
                      d.recipient
                    )}
                    {d.channel === 'email' && d.person ? (
                      <p className="text-xs text-ink-soft">{d.person}</p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge tone={dTone(d.status)}>
                      {t.has(`dstatus.${d.status}` as never) ? t(`dstatus.${d.status}` as never) : d.status}
                    </Badge>
                    {d.reason ? (
                      <p className="text-xs text-ink-soft">
                        {t.has(`dreason.${d.reason}` as never) ? t(`dreason.${d.reason}` as never) : d.reason}
                      </p>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </Card>
    </div>
  );
}
