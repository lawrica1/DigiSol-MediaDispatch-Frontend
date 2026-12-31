'use client';
/** Unified Inbox (3.4): conversations by kind, reply rules per platform, saved replies, assignments and SLA. */
import { Timer } from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL, useLiveStatus } from '@/lib/publishing';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, useAction, useFmt, useSelected } from './shared';

type Kind = 'comment' | 'direct_message' | 'whatsapp' | 'mention' | 'review';
interface ThreadRow {
  id: string;
  kind: Kind;
  status: string;
  priority: string;
  subject: string | null;
  channelName: string;
  platform: string;
  assigneeId: string | null;
  assigneeName: string | null;
  unread: number;
  lastMessageAt: string;
  preview: { body: string; authorName: string | null; direction: string } | null;
  sla: string;
  slaDueAt: string | null;
  windowExpiresAt: string | null;
}
interface Message {
  id: string;
  direction: 'inbound' | 'outbound';
  body: string;
  authorName: string | null;
  sentAt: string;
  status: string;
  template: string | null;
  costMinor: number;
  error: string | null;
}
interface ThreadDetail {
  id: string;
  kind: Kind;
  status: string;
  priority: string;
  subject: string | null;
  channel: { id: string; name: string; platform: string; handle: string | null; health: string };
  assigneeId: string | null;
  assigneeName: string | null;
  sla: string;
  slaDueAt: string | null;
  window: { open: boolean; closesAt: string | null; remainingMs: number | null; whenClosed: string } | null;
  canReply: boolean;
  supportNote: string | null;
  budget:
    | {
        kind: 'whatsapp';
        sentThisMonth: number;
        freeLimit: number;
        nextReplyCostMinor: number;
        currency: string;
      }
    | { kind: 'youtube'; repliesLeft: number }
    | null;
  messages: Message[];
}
interface SavedReply {
  id: string;
  title: string;
  body: string;
  locale: string;
  shortcut: string | null;
  kinds: string[];
}
interface Member {
  userId: string;
  name: string;
}

const slaTone = (s: string) =>
  s === 'breached' ? 'bad' : s === 'due_soon' ? 'warn' : s === 'ok' ? 'ok' : 'navy';
const prioTone = (p: string) => (p === 'urgent' ? 'bad' : p === 'high' ? 'warn' : 'navy');

function InboxView({ me, kind }: { me: Me; kind: Kind | null }) {
  const t = useTranslations('eng');
  const date = useDate();
  const [status, setStatus] = useState('open');
  const [assignee, setAssignee] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sel, setSel] = useSelected('thread');
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (status) params.set('status', status);
  if (assignee) params.set('assignee', assignee);
  if (query) params.set('q', query);
  const list = useResource<ThreadRow[]>(`/inbox?${params}`);
  const counts = useResource<{
    kinds: Record<Kind, { open: number; unread: number }>;
    breached: number;
    mine: number;
  }>('/inbox/counts');
  const { reload } = list;
  const reloadCounts = counts.reload;
  useLiveStatus(
    useCallback(() => {
      void reload();
      void reloadCounts();
    }, [reload, reloadCounts]),
    ['inbox.updated'],
  );
  const rows = list.data ?? [];
  // A conversation opened here stays open after a reply moves it out of the current filter (for example to "waiting on customer").
  const [opened, setOpened] = useState<string | null>(null);
  const selected = sel && (sel === opened || rows.some((r) => r.id === sel)) ? sel : null;
  return (
    <div className="flex flex-col gap-3">
      {counts.data ? (
        <p className="text-xs text-ink-soft">
          {t('inboxCounts', {
            open: kind
              ? (counts.data.kinds[kind]?.open ?? 0)
              : Object.values(counts.data.kinds).reduce((s, k) => s + k.open, 0),
            breached: counts.data.breached,
            mine: counts.data.mine,
          })}
        </p>
      ) : null}
      <form
        method="post"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
      >
        <div className="flex items-center gap-2">
          <Label htmlFor="ib-status">{t('status')}</Label>
          <SelectField
            id="ib-status"
            className="h-9 w-auto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">{t('all')}</option>
            {['open', 'pending', 'closed'].map((s) => (
              <option key={s} value={s}>
                {t(`tstatus.${s}` as never)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="ib-assignee">{t('assignedTo')}</Label>
          <SelectField
            id="ib-assignee"
            className="h-9 w-auto"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
          >
            <option value="">{t('anyone')}</option>
            <option value="me">{t('me')}</option>
            <option value="none">{t('nobody')}</option>
          </SelectField>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="ib-q" className="sr-only">
            {t('search')}
          </Label>
          <Input
            id="ib-q"
            className="h-9 w-56"
            placeholder={t('searchMessages')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button size="sm" variant="outline" type="submit">
            {t('search')}
          </Button>
        </div>
      </form>
      {list.error ? (
        <Failed error={list.error} />
      ) : !list.data ? (
        <Loading as="split" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(18rem,26rem)_1fr]">
          <div>
            {!rows.length ? (
              <Empty>{t('inboxEmpty')}</Empty>
            ) : (
              <Card
                as="ul"
                className="flex flex-col divide-y divide-line p-0"
                aria-label={t('conversations')}
              >
                {rows.map((r) => (
                  <li key={r.id}>
                    <Button
                      variant="ghost"
                      className={`h-auto w-full flex-col items-stretch gap-0.5 rounded-none px-3 py-2 text-left font-normal ${selected === r.id ? 'bg-accent' : ''}`}
                      aria-current={selected === r.id ? 'true' : undefined}
                      onClick={() => {
                        setOpened(r.id);
                        setSel(r.id);
                      }}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <b className="truncate">{r.subject ?? r.preview?.authorName ?? '–'}</b>
                        <span className="tabular-nums text-xs text-ink-faint">{date(r.lastMessageAt)}</span>
                      </span>
                      <span className="truncate text-xs text-ink-soft">
                        {r.preview?.direction === 'outbound' ? `${t('you')}: ` : ''}
                        {r.preview?.body}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        <Badge tone="navy">{PLATFORM_LABEL[r.platform] ?? r.platform}</Badge>
                        {!kind ? <Badge tone="info">{t(`ikind.${r.kind}` as never)}</Badge> : null}
                        {r.priority !== 'normal' ? (
                          <Badge tone={prioTone(r.priority)}>{t(`prio.${r.priority}` as never)}</Badge>
                        ) : null}
                        {r.sla === 'breached' || r.sla === 'due_soon' ? (
                          <Badge tone={slaTone(r.sla)}>{t(`sla.${r.sla}` as never)}</Badge>
                        ) : null}
                        {r.unread ? <Badge tone="ok">{t('unread', { n: r.unread })}</Badge> : null}
                        {r.assigneeName ? (
                          <span className="text-[11px] text-ink-soft">→ {r.assigneeName}</span>
                        ) : null}
                      </span>
                    </Button>
                  </li>
                ))}
              </Card>
            )}
          </div>
          <div>
            {selected ? (
              <ThreadPane
                key={selected}
                me={me}
                id={selected}
                onChange={() => {
                  void list.reload();
                  void counts.reload();
                }}
              />
            ) : (
              <Empty>{t('pickConversation')}</Empty>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ThreadPane({ me, id, onChange }: { me: Me; id: string; onChange: () => void }) {
  const t = useTranslations('eng');
  const date = useDate();
  const f = useFmt();
  const th = useResource<ThreadDetail>(`/inbox/${id}`);
  const saved = useResource<SavedReply[]>('/saved-replies');
  const members = useResource<Member[]>(can(me.roles, 'member:view') ? '/members' : null);
  const a = useAction();
  const [text, setText] = useState('');
  const [tpl, setTpl] = useState({ name: '', language: 'fr' });
  const [close, setClose] = useState(false);
  const [cost, setCost] = useState<number | null>(null);
  const d = th.data;
  if (th.error) return <Failed error={th.error} />;
  if (!d) return <Loading />;
  const canReply = can(me.roles, 'inbox:reply') && d.canReply;
  const needsTemplate = d.window && !d.window.open && d.window.whenClosed === 'template';
  const closed = d.window && !d.window.open && d.window.whenClosed === 'not_allowed';
  const update = async (body: Record<string, unknown>, msg: string) => {
    if (await a.run(`/inbox/${id}`, { method: 'PATCH', body }, msg)) {
      await th.reload();
      onChange();
    }
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      text,
      ...(needsTemplate ? { template: tpl } : {}),
      ...(cost !== null ? { acceptCostMinor: cost } : {}),
      ...(close ? { close: true } : {}),
    };
    const r = await a.run(`/inbox/${id}/reply`, { method: 'POST', body }, t('replyQueued'), (err) => {
      if (err.fields?.cost) setCost(Number(err.fields.cost));
    });
    if (r) {
      setText('');
      setCost(null);
      await th.reload();
      onChange();
    }
  };
  const insert = (s: SavedReply) => setText((x) => (x ? `${x}\n${s.body}` : s.body));
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>{d.subject ?? '–'}</CardTitle>
          <p className="text-xs text-ink-soft">
            {PLATFORM_LABEL[d.channel.platform]} · {d.channel.name} · {t(`ikind.${d.kind}` as never)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={slaTone(d.sla)}>{t(`sla.${d.sla}` as never)}</Badge>
          {d.window && (d.window.closesAt || !d.window.open) ? (
            <Badge tone={d.window.open ? 'info' : 'warn'}>
              {d.window.open
                ? t('windowOpenUntil', { when: date(d.window.closesAt) })
                : t(`windowClosed.${d.window.whenClosed}` as never)}
            </Badge>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <div className="flex flex-col gap-1">
          <Label htmlFor="th-status">{t('status')}</Label>
          <SelectField
            id="th-status"
            className="h-8 w-32"
            value={d.status}
            onChange={(e) => void update({ status: e.target.value }, t('threadUpdated'))}
          >
            {['open', 'pending', 'closed'].map((s) => (
              <option key={s} value={s}>
                {t(`tstatus.${s}` as never)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="th-prio">{t('priority')}</Label>
          <SelectField
            id="th-prio"
            className="h-8 w-32"
            value={d.priority}
            onChange={(e) => void update({ priority: e.target.value }, t('threadUpdated'))}
          >
            {['low', 'normal', 'high', 'urgent'].map((p) => (
              <option key={p} value={p}>
                {t(`prio.${p}` as never)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="th-assign">{t('assignedTo')}</Label>
          {members.data && can(me.roles, 'inbox:assign') ? (
            <SelectField
              id="th-assign"
              className="h-8 w-48"
              value={d.assigneeId ?? ''}
              onChange={(e) => void update({ assigneeId: e.target.value || null }, t('threadAssigned'))}
            >
              <option value="">{t('nobody')}</option>
              {[...new Map(members.data.map((m) => [m.userId, m])).values()].map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </SelectField>
          ) : (
            <div className="flex items-center gap-2">
              <span id="th-assign" className="text-sm">
                {d.assigneeName ?? t('nobody')}
              </span>
              {d.assigneeId !== me.id && can(me.roles, 'inbox:reply') ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void update({ assigneeId: me.id }, t('threadAssigned'))}
                >
                  {t('takeIt')}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </div>
      <ol
        className="flex max-h-[28rem] flex-col gap-2 overflow-y-auto rounded-md bg-panel p-2"
        aria-label={t('messages')}
        tabIndex={0}
      >
        {d.messages.map((m) => (
          <li
            key={m.id}
            className={`max-w-[85%] rounded-md px-3 py-2 text-sm ${m.direction === 'outbound' ? 'self-end bg-navy-soft' : 'self-start bg-card'}`}
          >
            <p className="text-[11px] text-ink-soft">
              <b>{m.authorName ?? (m.direction === 'outbound' ? t('you') : '–')}</b> ·{' '}
              <span className="tabular-nums">{date(m.sentAt)}</span>
              {m.direction === 'outbound' ? <> · {t(`mstatus.${m.status}` as never)}</> : null}
              {m.template ? <> · {t('templateUsed', { name: m.template.split(':')[0]! })}</> : null}
              {m.costMinor ? <> · {f.money(m.costMinor)}</> : null}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
            {m.status === 'failed' ? (
              <div className="mt-1 text-xs text-bad">
                {m.error}
                {can(me.roles, 'inbox:reply') ? (
                  <Button
                    size="sm"
                    variant="link"
                    className="ml-2 h-auto text-xs"
                    disabled={a.busy}
                    onClick={async () => {
                      if (
                        await a.run(
                          `/inbox/${id}/messages/${m.id}/retry`,
                          { method: 'POST' },
                          t('retryQueued'),
                        )
                      )
                        await th.reload();
                    }}
                  >
                    {t('retryCheckFirst')}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      {d.supportNote ? (
        <p className="text-xs text-ink-soft">{t(`support.${d.supportNote}` as never)}</p>
      ) : null}
      {d.budget?.kind === 'whatsapp' ? (
        <p className="text-xs text-ink-soft">
          {t('waBudget', { sent: d.budget.sentThisMonth, free: d.budget.freeLimit })}
          {d.budget.nextReplyCostMinor
            ? ` ${t('waNextCost', { cost: f.money(d.budget.nextReplyCostMinor, d.budget.currency) })}`
            : ''}
        </p>
      ) : d.budget?.kind === 'youtube' ? (
        <p className="text-xs text-ink-soft">{t('ytBudget', { n: d.budget.repliesLeft })}</p>
      ) : null}
      {closed ? (
        <p className="text-sm text-warn">{t('windowClosed.not_allowed')}</p>
      ) : canReply ? (
        <form method="post" className="flex flex-col gap-2" onSubmit={send}>
          {saved.data?.length ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-ink-soft">{t('savedReplies')}:</span>
              {saved.data
                .filter((s) => !s.kinds.length || s.kinds.includes(d.kind))
                .slice(0, 6)
                .map((s) => (
                  <Button
                    key={s.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7"
                    onClick={() => insert(s)}
                    title={s.body}
                  >
                    {s.shortcut ?? s.title}
                  </Button>
                ))}
            </div>
          ) : null}
          {needsTemplate ? (
            <div className="grid gap-2 md:grid-cols-2">
              <Field label={t('templateName')} htmlFor="rp-tpl" hint={t('templateHint')}>
                <Input
                  id="rp-tpl"
                  required
                  pattern="[a-z0-9_]+"
                  value={tpl.name}
                  onChange={(e) => setTpl({ ...tpl, name: e.target.value })}
                />
              </Field>
              <Field label={t('templateLanguage')} htmlFor="rp-lang">
                <SelectField
                  id="rp-lang"
                  value={tpl.language}
                  onChange={(e) => setTpl({ ...tpl, language: e.target.value })}
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </SelectField>
              </Field>
            </div>
          ) : null}
          <Label htmlFor="rp-text">{t('yourReply')}</Label>
          <Textarea
            id="rp-text"
            required
            rows={3}
            maxLength={4000}
            value={text}
            onChange={(e) => {
              const v = e.target.value;
              const hit = saved.data?.find((s) => s.shortcut && v.endsWith(s.shortcut));
              setText(hit ? v.slice(0, -hit.shortcut!.length) + hit.body : v);
            }}
          />
          {cost !== null ? (
            <p className="rounded-md border-l-4 border-warn bg-warn-soft px-3 py-2 text-sm">
              {t('acceptCost', { cost: f.money(cost) })}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={a.busy || !text.trim()}>
              {cost !== null ? t('sendAndPay', { cost: f.money(cost) }) : t('sendReply')}
            </Button>
            <label className="flex items-center gap-1.5 text-sm">
              <Checkbox checked={close} onCheckedChange={(checked) => setClose(checked === true)} />
              {t('closeAfterReply')}
            </label>
          </div>
        </form>
      ) : (
        <p className="text-sm text-ink-soft">{t('cannotReply')}</p>
      )}
      <ActionResult error={a.error?.fields?.cost ? null : a.error} />
    </Card>
  );
}

export const AllMessages = ({ me }: { me: Me }) => <InboxView me={me} kind={null} />;
export const CommentsInbox = ({ me }: { me: Me }) => <InboxView me={me} kind="comment" />;
export const DirectMessages = ({ me }: { me: Me }) => <InboxView me={me} kind="direct_message" />;
export const WhatsAppInbox = ({ me }: { me: Me }) => <InboxView me={me} kind="whatsapp" />;
export const MentionsInbox = ({ me }: { me: Me }) => <InboxView me={me} kind="mention" />;

/** Unified Inbox › Saved Replies: answers the team reuses; type the shortcut in a reply to insert one. */
export function SavedReplies({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const r = useResource<SavedReply[]>('/saved-replies');
  const a = useAction();
  const allowed = can(me.roles, 'inbox:reply');
  const blank = { id: '', title: '', body: '', locale: 'fr', shortcut: '', kinds: [] as string[] };
  const [v, setV] = useState(blank);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      title: v.title,
      body: v.body,
      locale: v.locale,
      shortcut: v.shortcut || null,
      kinds: v.kinds,
    };
    if (
      await a.run(
        v.id ? `/saved-replies/${v.id}` : '/saved-replies',
        { method: v.id ? 'PUT' : 'POST', body },
        t('savedReplySaved'),
      )
    ) {
      setV(blank);
      await r.reload();
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="table" />
      ) : !r.data.length ? (
        <Empty>{t('noSavedReplies')}</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('title')}</TableHead>
              <TableHead>{t('shortcut')}</TableHead>
              <TableHead>{t('language')}</TableHead>
              <TableHead>{t('text')}</TableHead>
              {allowed ? <TableHead>{t('actions')}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.data.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-semibold">{s.title}</TableCell>
                <TableCell className="tabular-nums text-xs">{s.shortcut ?? '–'}</TableCell>
                <TableCell>{t(`lang.${s.locale}` as never)}</TableCell>
                <TableCell className="max-w-md text-xs text-ink-soft">{s.body}</TableCell>
                {allowed ? (
                  <TableCell className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setV({
                          id: s.id,
                          title: s.title,
                          body: s.body,
                          locale: s.locale,
                          shortcut: s.shortcut ?? '',
                          kinds: s.kinds,
                        })
                      }
                    >
                      {t('edit')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={a.busy}
                      onClick={async () => {
                        if (
                          await a.run(`/saved-replies/${s.id}`, { method: 'DELETE' }, t('savedReplyDeleted'))
                        )
                          await r.reload();
                      }}
                    >
                      {t('delete')}
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {allowed ? (
        <Card>
          <CardTitle>{v.id ? t('editSavedReply') : t('newSavedReply')}</CardTitle>
          <form method="post" className="mt-2 grid gap-3 md:grid-cols-3" onSubmit={save}>
            <Field label={t('title')} htmlFor="sr-title">
              <Input
                id="sr-title"
                required
                maxLength={80}
                value={v.title}
                onChange={(e) => setV({ ...v, title: e.target.value })}
              />
            </Field>
            <Field label={t('shortcut')} htmlFor="sr-short" hint={t('shortcutHint')}>
              <Input
                id="sr-short"
                pattern="/[a-z0-9-]{2,24}"
                maxLength={25}
                value={v.shortcut}
                onChange={(e) => setV({ ...v, shortcut: e.target.value })}
              />
            </Field>
            <Field label={t('language')} htmlFor="sr-lang">
              <SelectField
                id="sr-lang"
                value={v.locale}
                onChange={(e) => setV({ ...v, locale: e.target.value })}
              >
                {['fr', 'en', 'pcm'].map((l) => (
                  <option key={l} value={l}>
                    {t(`lang.${l}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <div className="md:col-span-3">
              <Field label={t('text')} htmlFor="sr-body">
                <Textarea
                  id="sr-body"
                  required
                  rows={3}
                  maxLength={2000}
                  value={v.body}
                  onChange={(e) => setV({ ...v, body: e.target.value })}
                />
              </Field>
            </div>
            <fieldset className="md:col-span-3">
              <legend className="text-[13px] font-semibold text-ink-soft">{t('useFor')}</legend>
              <div className="mt-1 flex flex-wrap gap-3">
                {(['comment', 'direct_message', 'whatsapp', 'mention'] as const).map((k) => (
                  <label key={k} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={v.kinds.includes(k)}
                      onCheckedChange={(checked) =>
                        setV({
                          ...v,
                          kinds: checked === true ? [...v.kinds, k] : v.kinds.filter((x) => x !== k),
                        })
                      }
                    />
                    {t(`ikind.${k}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex gap-2">
              <Button type="submit" disabled={a.busy}>
                {t('save')}
              </Button>
              {v.id ? (
                <Button type="button" variant="ghost" onClick={() => setV(blank)}>
                  {t('cancel')}
                </Button>
              ) : null}
            </div>
          </form>
        </Card>
      ) : null}
      <ActionResult error={a.error} />
    </div>
  );
}

/** Unified Inbox › Assignments & SLA: response-time targets, who holds what, and what is overdue. */
export function AssignmentsSla() {
  const t = useTranslations('eng');
  const date = useDate();
  const sla = useResource<{
    targets: Record<string, { hours: number }>;
    people: {
      userId: string | null;
      name: string | null;
      open: number;
      breached: number;
      dueSoon: number;
      medianFirstReplyMin: number | null;
      replied7d: number;
    }[];
  }>('/inbox/sla');
  const late = useResource<ThreadRow[]>('/inbox?sla=breached&status=open');
  const [, setSel] = useSelected('thread');
  const [prio, setPrio] = useState('');
  const overdue = (late.data ?? []).filter((r) => !prio || r.priority === prio);
  if (sla.error) return <Failed error={sla.error} />;
  if (!sla.data) return <Loading as="dashboard" />;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(['urgent', 'high', 'normal', 'low'] as const).map((p) => (
          <Kpi
            icon={Timer}
            key={p}
            label={t('slaTarget', { p: t(`prio.${p}`) })}
            value={t('hoursN', { n: sla.data!.targets[p]?.hours ?? 0 })}
            onClick={() => setPrio(prio === p ? '' : p)}
            active={prio === p}
            target="overdue"
          />
        ))}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('person')}</TableHead>
            <TableHead className="text-right">{t('openCol')}</TableHead>
            <TableHead className="text-right">{t('sla.breached')}</TableHead>
            <TableHead className="text-right">{t('sla.due_soon')}</TableHead>
            <TableHead className="text-right">{t('medianFirstReply')}</TableHead>
            <TableHead className="text-right">{t('replied7d')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sla.data.people.map((p) => (
            <TableRow key={p.userId ?? 'none'}>
              <TableCell>{p.name ?? t('unassigned')}</TableCell>
              <TableCell className="text-right tabular-nums">{p.open}</TableCell>
              <TableCell className="text-right tabular-nums">
                {p.breached ? <Badge tone="bad">{p.breached}</Badge> : 0}
              </TableCell>
              <TableCell className="text-right tabular-nums">{p.dueSoon}</TableCell>
              <TableCell className="text-right tabular-nums">
                {p.medianFirstReplyMin == null ? '–' : t('minutesN', { n: p.medianFirstReplyMin })}
              </TableCell>
              <TableCell className="text-right tabular-nums">{p.replied7d}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Card id="overdue">
        <CardTitle>
          {t('pastResponseTime')}
          {prio ? ` · ${t(`prio.${prio}` as never)}` : ''}
        </CardTitle>
        {!overdue.length ? (
          <p className="mt-2 text-sm text-ok">{t('nothingLate')}</p>
        ) : (
          <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
            {overdue.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <b>{r.subject ?? '–'}</b> · {PLATFORM_LABEL[r.platform]} ·{' '}
                  {r.assigneeName ?? t('unassigned')}
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-xs text-bad">
                    {t('dueWas', { when: date(r.slaDueAt) })}
                  </span>
                  <a
                    className="text-info hover:underline"
                    href={`all-messages?thread=${r.id}`}
                    onClick={() => setSel(r.id)}
                  >
                    {t('open')}
                  </a>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
