'use client';
/** Calendar & Scheduler (3.4): month/week/day, queue and time slots, best times, holidays and events, recurring posts. */
import { can } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { Link } from '@/i18n/navigation';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL, useLiveStatus, type PostSummary } from '@/lib/publishing';
import { toast } from '@/lib/toast';
import { Badge } from '@/components/ui/badge';
import { Toggle } from '@/components/ui/toggle';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, addDays, isoDay, PLATFORMS, useAction, useFmt } from './shared';

const TZ = 'Africa/Douala';
/** Africa/Douala is UTC+1 all year (no daylight saving). */
const OFFSET_MS = 60 * 60_000;
const localDay = (iso: string) => new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(0, 10);
const localHm = (iso: string) => new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(11, 16);
/** "YYYY-MM-DDTHH:mm" typed in Douala time, as an ISO instant. */
export const doualaToIso = (v: string) => new Date(new Date(`${v}:00Z`).getTime() - OFFSET_MS).toISOString();

interface Item {
  kind: 'post' | 'recurring' | 'holiday' | 'event';
  id: string;
  at: string;
  allDay: boolean;
  title: string;
  status?: string;
  platforms?: string[];
  campaignId?: string | null;
  postId?: string;
  estimated?: boolean;
}
interface CalEvent {
  id: string;
  date: string;
  nameEn: string;
  nameFr: string | null;
  kind: string;
  estimated: boolean;
  shared: boolean;
  confirmedAt: string | null;
  workspaceOnly: boolean;
}

function useWeekdays() {
  const locale = useLocale();
  return useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
      weekday: 'short',
      timeZone: 'UTC',
    });
    // 2024-01-07 was a Sunday
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 7 + i))));
  }, [locale]);
}

const itemTone = (it: Item) =>
  it.kind === 'holiday'
    ? 'warn'
    : it.kind === 'event'
      ? 'info'
      : it.kind === 'recurring'
        ? 'navy'
        : it.status === 'published'
          ? 'ok'
          : it.status === 'failed'
            ? 'bad'
            : 'navy';

/** Calendar › Month / Week / Day */
export function MonthWeekDay({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tp = useTranslations('pub');
  const locale = useLocale();
  const wd = useWeekdays();
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [anchor, setAnchor] = useState(() => localDay(new Date().toISOString()));
  const a = useAction();
  const canMove = can(me.roles, 'post:publish');
  const range = useMemo(() => {
    const d = new Date(`${anchor}T00:00:00Z`);
    if (view === 'day') return { from: anchor, to: anchor, days: [anchor] };
    if (view === 'week') {
      const start = addDays(d, -((d.getUTCDay() + 6) % 7));
      const days = Array.from({ length: 7 }, (_, i) => isoDay(addDays(start, i)));
      return { from: days[0]!, to: days[6]!, days };
    }
    const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const start = addDays(first, -((first.getUTCDay() + 6) % 7));
    const days = Array.from({ length: 42 }, (_, i) => isoDay(addDays(start, i)));
    return { from: days[0]!, to: days[41]!, days };
  }, [anchor, view]);
  const cal = useResource<{ items: Item[] }>(
    `/calendar?from=${range.from}&to=${isoDay(addDays(new Date(`${range.to}T00:00:00Z`), 1))}`,
  );
  const year = anchor.slice(0, 4);
  const events = useResource<CalEvent[]>(`/calendar/events?year=${year}`);
  const { reload } = cal;
  useLiveStatus(
    useCallback(() => void reload(), [reload]),
    ['post.updated'],
  );
  const names = new Map(
    (events.data ?? []).map((e) => [`e:${e.id}`, locale === 'fr' && e.nameFr ? e.nameFr : e.nameEn]),
  );
  const byDay = new Map<string, Item[]>();
  for (const it of cal.data?.items ?? []) {
    const k = it.allDay ? it.at.slice(0, 10) : localDay(it.at);
    byDay.set(k, [...(byDay.get(k) ?? []), it]);
  }
  const step = (n: number) => {
    const d = new Date(`${anchor}T00:00:00Z`);
    if (view === 'month') setAnchor(isoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))));
    else setAnchor(isoDay(addDays(d, n * (view === 'week' ? 7 : 1))));
  };
  const move = async (postId: string, iso: string) => {
    if (
      await a.run(`/calendar/posts/${postId}/move`, { method: 'POST', body: { runAt: iso } }, t('postMoved'))
    )
      await cal.reload();
  };
  const title = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    ...(view !== 'month' ? { day: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${anchor}T00:00:00Z`));
  const today = localDay(new Date().toISOString());
  const month = anchor.slice(0, 7);
  const label = (it: Item) =>
    it.kind === 'holiday' || it.kind === 'event' ? (names.get(it.id) ?? it.title) : it.title;
  const Chip = ({ it }: { it: Item }) => {
    const movable = canMove && it.kind === 'post' && it.status === 'scheduled' && it.postId;
    return (
      <li
        draggable={!!movable}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/md-post', JSON.stringify({ postId: it.postId, hm: localHm(it.at) }));
        }}
        className={`truncate rounded px-1 text-[11px] ${movable ? 'cursor-grab' : ''}`}
        title={`${it.allDay ? '' : `${localHm(it.at)} `}${label(it)}${it.status ? ` · ${tp(`status.${it.status}` as never)}` : ''}`}
      >
        <Badge tone={itemTone(it)} className="mr-1 px-1 text-[10px]">
          {it.allDay ? t(`kind.${it.kind}` as never) : localHm(it.at)}
        </Badge>
        {it.postId ? (
          <Link className="hover:underline" href={`/compose/schedule-publish?post=${it.postId}`}>
            {label(it)}
          </Link>
        ) : (
          label(it)
        )}
        {it.estimated ? <span className="text-ink-faint"> ({t('estimated')})</span> : null}
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => step(-1)} aria-label={t('previous')}>
            ‹
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAnchor(today)}>
            {t('today')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => step(1)} aria-label={t('next')}>
            ›
          </Button>
          <h2 className="ml-2 text-lg font-semibold capitalize text-foreground" aria-live="polite">
            {title}
          </h2>
        </div>
        <div role="group" aria-label={t('view')} className="flex gap-0.5 rounded-lg bg-muted p-[3px]">
          {(['month', 'week', 'day'] as const).map((v) => (
            <Toggle
              key={v}
              size="sm"
              pressed={view === v}
              onPressedChange={() => setView(v)}
              className="px-3 text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
            >
              {t(`views.${v}`)}
            </Toggle>
          ))}
        </div>
      </div>
      <p className="text-xs text-ink-faint">{t('calendarHelp')}</p>
      <ActionResult error={a.error} />
      {cal.error ? (
        <Failed error={cal.error} />
      ) : !cal.data ? (
        <Loading as="table" />
      ) : view === 'month' ? (
        <div className="overflow-x-auto" tabIndex={0} aria-label={title}>
          <div className="grid min-w-[700px] grid-cols-7 border-l border-t border-line text-sm">
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <div
                key={i}
                className="border-b border-r border-line px-2 py-1 text-xs font-semibold text-foreground"
              >
                {wd[i]}
              </div>
            ))}
            {range.days.map((d) => (
              <div
                key={d}
                className={`min-h-24 border-b border-r border-line p-1 ${d.slice(0, 7) !== month ? 'bg-panel text-ink-faint' : ''}`}
                onDragOver={(e) => canMove && e.preventDefault()}
                onDrop={(e) => {
                  const raw = e.dataTransfer.getData('text/md-post');
                  if (!raw) return;
                  const p = JSON.parse(raw) as { postId: string; hm: string };
                  void move(p.postId, doualaToIso(`${d}T${p.hm}`));
                }}
              >
                <span
                  className={`tabular-nums text-xs ${d === today ? 'rounded bg-navy px-1 text-on-primary' : ''}`}
                >
                  {Number(d.slice(8))}
                </span>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {(byDay.get(d) ?? []).slice(0, 4).map((it) => (
                    <Chip key={it.id} it={it} />
                  ))}
                  {(byDay.get(d)?.length ?? 0) > 4 ? (
                    <li>
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-[11px] font-normal"
                        onClick={() => {
                          setAnchor(d);
                          setView('day');
                        }}
                      >
                        {t('more', { n: byDay.get(d)!.length - 4 })}
                      </Button>
                    </li>
                  ) : null}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {range.days.map((d) => (
            <Card
              key={d}
              onDragOver={(e) => canMove && e.preventDefault()}
              onDrop={(e) => {
                const raw = e.dataTransfer.getData('text/md-post');
                if (!raw) return;
                const p = JSON.parse(raw) as { postId: string; hm: string };
                void move(p.postId, doualaToIso(`${d}T${p.hm}`));
              }}
            >
              <CardTitle className={d === today ? 'underline' : ''}>{dayTitle(d, locale)}</CardTitle>
              {(byDay.get(d) ?? []).length ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {(byDay.get(d) ?? []).map((it) => (
                    <li key={it.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <ul className="min-w-0 flex-1">
                        <Chip it={it} />
                      </ul>
                      {it.platforms?.length ? (
                        <span className="text-xs text-ink-soft">
                          {it.platforms.map((p) => PLATFORM_LABEL[p] ?? p).join(', ')}
                        </span>
                      ) : null}
                      {canMove && it.kind === 'post' && it.status === 'scheduled' && it.postId ? (
                        <MoveForm at={it.at} onMove={(iso) => void move(it.postId!, iso)} busy={a.busy} />
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-ink-faint">{t('nothingPlanned')}</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function dayTitle(d: string, locale: string) {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${d}T00:00:00Z`));
}

function MoveForm({ at, onMove, busy }: { at: string; onMove: (iso: string) => void; busy: boolean }) {
  const t = useTranslations('eng');
  const [v, setV] = useState(`${localDay(at)}T${localHm(at)}`);
  return (
    <form
      method="post"
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        onMove(doualaToIso(v));
      }}
    >
      <Input
        type="datetime-local"
        aria-label={t('newTime')}
        className="h-8 w-52"
        value={v}
        onChange={(e) => setV(e.target.value)}
      />
      <Button size="sm" variant="outline" type="submit" disabled={busy}>
        {t('move')}
      </Button>
    </form>
  );
}

interface Slots {
  timezone: string;
  queued: number;
  channels: {
    id: string;
    name: string;
    platform: string;
    handle: string | null;
    slots: { weekday: number; minute: number }[];
    next: string | null;
  }[];
}

/** Calendar › Queue & Time Slots: weekly posting times per channel; "Add to queue" takes the next free slot. */
export function QueueTimeSlots({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const wd = useWeekdays();
  const s = useResource<Slots>('/calendar/slots');
  const drafts = useResource<PostSummary[]>('/posts?status=draft&limit=50');
  const a = useAction();
  const canEdit = can(me.roles, 'channel:manage');
  const canQueue = can(me.roles, 'post:publish');
  const [edit, setEdit] = useState<Record<string, { weekday: number; minute: number }[]>>({});
  const [add, setAdd] = useState<Record<string, { weekday: string; time: string }>>({});
  const [post, setPost] = useState('');
  const hm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const save = async (id: string) => {
    if (await a.run(`/calendar/slots/${id}`, { method: 'PUT', body: { slots: edit[id] } }, t('slotsSaved'))) {
      setEdit((e) => {
        const n = { ...e };
        delete n[id];
        return n;
      });
      await s.reload();
    }
  };
  const queue = async () => {
    const r = await a.run<{ runAt?: string }>(`/calendar/queue/${post}`, { method: 'POST' });
    if (r) {
      toast(t('queued', { when: r.runAt ? f.day(r.runAt) + ' ' + localHm(r.runAt) : '' }));
      setPost('');
      await Promise.all([s.reload(), drafts.reload()]);
    }
  };
  if (s.error) return <Failed error={s.error} />;
  if (!s.data) return <Loading as="cards" />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('slotsIntro', { n: s.data.queued })}</p>
      {canQueue ? (
        <form
          method="post"
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (post) void queue();
          }}
        >
          <div className="flex min-w-72 flex-col gap-1.5">
            <Label htmlFor="q-post">{t('addDraftToQueue')}</Label>
            <SelectField id="q-post" value={post} onChange={(e) => setPost(e.target.value)}>
              <option value="">{t('choosePost')}</option>
              {(drafts.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title ?? p.excerpt}
                </option>
              ))}
            </SelectField>
          </div>
          <Button className="ml-auto" size="sm" type="submit" disabled={!post || a.busy}>
            {t('addToQueue')}
          </Button>
        </form>
      ) : null}
      <ActionResult error={a.error} />
      {!s.data.channels.length ? (
        <Empty>{t('noChannels')}</Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {s.data.channels.map((c) => {
            const list = edit[c.id] ?? c.slots;
            const ad = add[c.id] ?? { weekday: '1', time: '12:00' };
            return (
              <Card key={c.id}>
                <CardTitle>
                  {c.name}{' '}
                  <span className="text-xs font-normal text-ink-soft">
                    · {PLATFORM_LABEL[c.platform] ?? c.platform}
                  </span>
                </CardTitle>
                <p className="tabular-nums text-xs text-ink-faint">
                  {t('nextSlot')}: {c.next ? `${f.day(c.next)} ${localHm(c.next)}` : '–'}
                </p>
                {list.length ? (
                  <ul className="mt-2 flex flex-wrap gap-1">
                    {[...list]
                      .sort((x, y) => x.weekday * 1440 + x.minute - (y.weekday * 1440 + y.minute))
                      .map((sl) => (
                        <li key={`${sl.weekday}-${sl.minute}`}>
                          <Badge>
                            {wd[sl.weekday]} {hm(sl.minute)}
                            {canEdit ? (
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="-mr-1.5 size-5 rounded-full"
                                aria-label={t('removeSlot', { slot: `${wd[sl.weekday]} ${hm(sl.minute)}` })}
                                onClick={() =>
                                  setEdit((e) => ({ ...e, [c.id]: list.filter((x) => x !== sl) }))
                                }
                              >
                                ×
                              </Button>
                            ) : null}
                          </Badge>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-soft">{t('noSlots')}</p>
                )}
                {canEdit ? (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <SelectField
                      aria-label={t('weekday')}
                      className="h-8 w-28"
                      value={ad.weekday}
                      onChange={(e) => setAdd((x) => ({ ...x, [c.id]: { ...ad, weekday: e.target.value } }))}
                    >
                      {[1, 2, 3, 4, 5, 6, 0].map((i) => (
                        <option key={i} value={i}>
                          {wd[i]}
                        </option>
                      ))}
                    </SelectField>
                    <Input
                      aria-label={t('time')}
                      type="time"
                      className="h-8 w-28"
                      value={ad.time}
                      onChange={(e) => setAdd((x) => ({ ...x, [c.id]: { ...ad, time: e.target.value } }))}
                    />
                    <Button
                      size="sm"
                      className="ml-auto"
                      variant="outline"
                      onClick={() => {
                        const [h, m] = ad.time.split(':').map(Number);
                        const slot = { weekday: Number(ad.weekday), minute: h! * 60 + m! };
                        if (!list.some((x) => x.weekday === slot.weekday && x.minute === slot.minute))
                          setEdit((e) => ({ ...e, [c.id]: [...list, slot] }));
                      }}
                    >
                      {t('addSlot')}
                    </Button>
                    {edit[c.id] ? (
                      <Button size="sm" disabled={a.busy} onClick={() => void save(c.id)}>
                        {t('save')}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Calendar › Best-Time Suggestions: learned from this workspace's own results once there are enough posts. */
export function BestTimes() {
  const t = useTranslations('eng');
  const f = useFmt();
  const wd = useWeekdays();
  const [platform, setPlatform] = useState('');
  const r = useResource<{
    posts: number;
    needed: number;
    suggestions: { weekday: number; hour: number; rate: number | null; posts: number; source: string }[];
  }>(`/calendar/best-times${platform ? `?platform=${platform}` : ''}`);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Label htmlFor="bt-platform">{t('platform')}</Label>
        <SelectField
          id="bt-platform"
          className="h-9 w-auto"
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
        >
          <option value="">{t('allPlatforms')}</option>
          {PLATFORMS.map((p) => (
            <option key={p} value={p}>
              {PLATFORM_LABEL[p]}
            </option>
          ))}
        </SelectField>
      </div>
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="table" />
      ) : (
        <>
          <p className="text-sm text-ink-soft">
            {r.data.posts >= r.data.needed
              ? t('bestLearned', { n: r.data.posts })
              : t('bestDefaults', { n: r.data.posts, needed: r.data.needed })}
          </p>
          {!r.data.suggestions.length ? (
            <Empty>{t('noDataYet')}</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('rank')}</TableHead>
                  <TableHead>{t('weekday')}</TableHead>
                  <TableHead>{t('time')}</TableHead>
                  <TableHead className="text-right">{t('engagementRate')}</TableHead>
                  <TableHead className="text-right">{t('postsMeasured')}</TableHead>
                  <TableHead>{t('source')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.data.suggestions.map((s, i) => (
                  <TableRow key={`${s.weekday}-${s.hour}`}>
                    <TableCell className="tabular-nums">{i + 1}</TableCell>
                    <TableCell>{wd[s.weekday]}</TableCell>
                    <TableCell className="tabular-nums">{String(s.hour).padStart(2, '0')}:00</TableCell>
                    <TableCell className="text-right tabular-nums">{f.pct(s.rate)}</TableCell>
                    <TableCell className="text-right tabular-nums">{s.posts}</TableCell>
                    <TableCell>
                      <Badge tone={s.source === 'learned' ? 'ok' : 'navy'}>
                        {t(`bsource.${s.source}` as never)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="text-xs text-ink-faint">{t('timesIn', { tz: TZ })}</p>
        </>
      )}
    </div>
  );
}

/** Calendar › Holidays & Events: shared Cameroon holidays (some dates estimated until confirmed) and own events. */
export function HolidaysEvents({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const locale = useLocale();
  const [year, setYear] = useState(new Date().getUTCFullYear());
  const r = useResource<CalEvent[]>(`/calendar/events?year=${year}`);
  const a = useAction();
  const manage = can(me.roles, 'workspace:manage');
  const canAdd = can(me.roles, 'post:create');
  const [v, setV] = useState({
    date: isoDay(addDays(new Date(), 7)),
    nameEn: '',
    nameFr: '',
    kind: 'event',
    workspaceOnly: true,
  });
  const [confirmDate, setConfirmDate] = useState<Record<string, string>>({});
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      await a.run(
        '/calendar/events',
        { method: 'POST', body: { ...v, nameFr: v.nameFr || undefined } },
        t('eventAdded'),
      )
    ) {
      setV((s) => ({ ...s, nameEn: '', nameFr: '' }));
      await r.reload();
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Label htmlFor="ev-year">{t('year')}</Label>
        <SelectField
          id="ev-year"
          className="h-9 w-auto"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {[-1, 0, 1, 2].map((d) => {
            const y = new Date().getUTCFullYear() + d;
            return (
              <option key={y} value={y}>
                {y}
              </option>
            );
          })}
        </SelectField>
      </div>
      {canAdd ? (
        <Card>
          <CardTitle>{t('addEvent')}</CardTitle>
          <form method="post" className="mt-2 grid gap-3 md:grid-cols-5" onSubmit={create}>
            <Field label={t('date')} htmlFor="ev-date">
              <Input
                id="ev-date"
                type="date"
                required
                value={v.date}
                onChange={(e) => setV({ ...v, date: e.target.value })}
              />
            </Field>
            <Field label={t('nameEn')} htmlFor="ev-en">
              <Input
                id="ev-en"
                required
                maxLength={120}
                value={v.nameEn}
                onChange={(e) => setV({ ...v, nameEn: e.target.value })}
              />
            </Field>
            <Field label={t('nameFr')} htmlFor="ev-fr">
              <Input
                id="ev-fr"
                maxLength={120}
                value={v.nameFr}
                onChange={(e) => setV({ ...v, nameFr: e.target.value })}
              />
            </Field>
            <Field label={t('type')} htmlFor="ev-kind">
              <SelectField id="ev-kind" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
                {['event', 'holiday', 'observance'].map((k) => (
                  <option key={k} value={k}>
                    {t(`ekind.${k}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-1.5 text-sm">
                <Checkbox
                  checked={v.workspaceOnly}
                  onCheckedChange={(checked) => setV({ ...v, workspaceOnly: checked === true })}
                />
                {t('thisWorkspaceOnly')}
              </label>
              <Button className="ml-auto" type="submit" size="sm" disabled={a.busy}>
                {t('add')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <ActionResult error={a.error} />
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="table" />
      ) : !r.data.length ? (
        <Empty>{t('noEvents')}</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('date')}</TableHead>
              <TableHead>{t('name')}</TableHead>
              <TableHead>{t('type')}</TableHead>
              <TableHead>{t('source')}</TableHead>
              <TableHead>{t('actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.data.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap tabular-nums text-xs">{f.day(e.date)}</TableCell>
                <TableCell>{locale === 'fr' && e.nameFr ? e.nameFr : e.nameEn}</TableCell>
                <TableCell>
                  <Badge tone={e.kind === 'holiday' ? 'warn' : 'info'}>{t(`ekind.${e.kind}` as never)}</Badge>
                  {e.estimated ? (
                    <Badge tone="navy" className="ml-1">
                      {t('estimated')}
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs">
                  {e.shared
                    ? t('sharedCalendar')
                    : e.workspaceOnly
                      ? t('thisWorkspaceOnly')
                      : t('wholeOrganisation')}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    {manage && e.shared && e.estimated ? (
                      <>
                        <Input
                          type="date"
                          aria-label={t('confirmedDate')}
                          className="h-8 w-40"
                          value={confirmDate[e.id] ?? e.date}
                          onChange={(x) => setConfirmDate((c) => ({ ...c, [e.id]: x.target.value }))}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={a.busy}
                          onClick={async () => {
                            if (
                              await a.run(
                                `/calendar/events/${e.id}/confirm`,
                                { method: 'POST', body: { date: confirmDate[e.id] ?? e.date } },
                                t('dateConfirmed'),
                              )
                            )
                              await r.reload();
                          }}
                        >
                          {t('confirmDate')}
                        </Button>
                      </>
                    ) : null}
                    {!e.shared && canAdd ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={a.busy}
                        onClick={async () => {
                          if (
                            await a.run(`/calendar/events/${e.id}`, { method: 'DELETE' }, t('eventDeleted'))
                          )
                            await r.reload();
                        }}
                      >
                        {t('delete')}
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="text-xs text-ink-faint">{t('holidayNote')}</p>
    </div>
  );
}

interface Rule {
  freq: 'daily' | 'weekly' | 'monthly';
  interval: number;
  weekdays?: number[];
  monthDay?: number;
  time: string;
  tz?: string;
  start: string;
  until?: string;
  count?: number;
}
interface Recurring {
  id: string;
  postId: string;
  postTitle: string;
  rule: Rule;
  active: boolean;
  runs: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
  upcoming: string[];
}

/** Calendar › Recurring Posts: a post repeated on a simple rule; each run makes a copy and schedules it. */
export function RecurringPosts({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const wd = useWeekdays();
  const r = useResource<Recurring[]>('/calendar/recurring');
  const posts = useResource<PostSummary[]>('/posts?limit=100');
  const a = useAction();
  const allowed = can(me.roles, 'post:publish');
  const [v, setV] = useState({
    postId: '',
    freq: 'weekly' as Rule['freq'],
    interval: '1',
    weekdays: [5] as number[],
    monthDay: '1',
    time: '11:00',
    start: isoDay(addDays(new Date(), 1)),
    until: '',
    count: '',
  });
  const summary = (x: Rule) => {
    const days =
      x.freq === 'weekly'
        ? (x.weekdays ?? []).map((d) => wd[d]).join(', ')
        : x.freq === 'monthly'
          ? t('dayOfMonth', { n: x.monthDay ?? 1 })
          : '';
    return `${t(`every.${x.freq}`, { n: x.interval })}${days ? ` · ${days}` : ''} · ${x.time}`;
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const rule: Rule = {
      freq: v.freq,
      interval: Number(v.interval),
      time: v.time,
      start: v.start,
      tz: TZ,
      ...(v.freq === 'weekly' ? { weekdays: v.weekdays } : {}),
      ...(v.freq === 'monthly' ? { monthDay: Number(v.monthDay) } : {}),
      ...(v.until ? { until: v.until } : {}),
      ...(v.count ? { count: Number(v.count) } : {}),
    };
    if (
      await a.run(
        '/calendar/recurring',
        { method: 'POST', body: { postId: v.postId, rule } },
        t('recurringSaved'),
      )
    )
      await r.reload();
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('recurringIntro')}</p>
      {allowed ? (
        <Card>
          <CardTitle>{t('newRecurring')}</CardTitle>
          <form method="post" className="mt-2 grid gap-3 md:grid-cols-4" onSubmit={create}>
            <div className="md:col-span-2">
              <Field label={t('post')} htmlFor="rc-post">
                <SelectField
                  id="rc-post"
                  required
                  value={v.postId}
                  onChange={(e) => setV({ ...v, postId: e.target.value })}
                >
                  <option value="">{t('choosePost')}</option>
                  {(posts.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title ?? p.excerpt}
                    </option>
                  ))}
                </SelectField>
              </Field>
            </div>
            <Field label={t('repeat')} htmlFor="rc-freq">
              <SelectField
                id="rc-freq"
                value={v.freq}
                onChange={(e) => setV({ ...v, freq: e.target.value as Rule['freq'] })}
              >
                {(['daily', 'weekly', 'monthly'] as const).map((x) => (
                  <option key={x} value={x}>
                    {t(`freq.${x}`)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('interval')} htmlFor="rc-int" hint={t('intervalHint')}>
              <Input
                id="rc-int"
                type="number"
                min={1}
                max={12}
                value={v.interval}
                onChange={(e) => setV({ ...v, interval: e.target.value })}
              />
            </Field>
            {v.freq === 'weekly' ? (
              <fieldset className="md:col-span-2">
                <legend className="text-[13px] font-semibold text-ink-soft">{t('onDays')}</legend>
                <div className="mt-1 flex flex-wrap gap-3">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <label key={d} className="flex items-center gap-1 text-sm">
                      <Checkbox
                        checked={v.weekdays.includes(d)}
                        onCheckedChange={(checked) =>
                          setV({
                            ...v,
                            weekdays:
                              checked === true ? [...v.weekdays, d] : v.weekdays.filter((x) => x !== d),
                          })
                        }
                      />
                      {wd[d]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : v.freq === 'monthly' ? (
              <Field label={t('monthDay')} htmlFor="rc-md">
                <Input
                  id="rc-md"
                  type="number"
                  min={1}
                  max={31}
                  value={v.monthDay}
                  onChange={(e) => setV({ ...v, monthDay: e.target.value })}
                />
              </Field>
            ) : null}
            <Field label={t('time')} htmlFor="rc-time" hint={t('timesIn', { tz: TZ })}>
              <Input
                id="rc-time"
                type="time"
                required
                value={v.time}
                onChange={(e) => setV({ ...v, time: e.target.value })}
              />
            </Field>
            <Field label={t('startDate')} htmlFor="rc-start">
              <Input
                id="rc-start"
                type="date"
                required
                value={v.start}
                onChange={(e) => setV({ ...v, start: e.target.value })}
              />
            </Field>
            <Field label={t('until')} htmlFor="rc-until">
              <Input
                id="rc-until"
                type="date"
                value={v.until}
                onChange={(e) => setV({ ...v, until: e.target.value })}
              />
            </Field>
            <Field label={t('maxRuns')} htmlFor="rc-count">
              <Input
                id="rc-count"
                type="number"
                min={1}
                max={500}
                value={v.count}
                onChange={(e) => setV({ ...v, count: e.target.value })}
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={a.busy}>
                {t('save')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <ActionResult error={a.error} />
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="table" />
      ) : !r.data.length ? (
        <Empty>{t('noRecurring')}</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('post')}</TableHead>
              <TableHead>{t('repeat')}</TableHead>
              <TableHead className="text-right">{t('runs')}</TableHead>
              <TableHead>{t('upcoming')}</TableHead>
              <TableHead>{t('status')}</TableHead>
              {allowed ? <TableHead>{t('actions')}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.data.map((x) => (
              <TableRow key={x.id}>
                <TableCell>{x.postTitle}</TableCell>
                <TableCell className="text-xs">{summary(x.rule)}</TableCell>
                <TableCell className="text-right tabular-nums">{x.runs}</TableCell>
                <TableCell className="tabular-nums text-xs">
                  {x.upcoming
                    .slice(0, 3)
                    .map((u) => `${f.day(u)} ${localHm(u)}`)
                    .join(' · ') || '–'}
                </TableCell>
                <TableCell>
                  <Badge tone={x.active ? 'ok' : 'navy'}>{x.active ? t('active') : t('paused')}</Badge>
                </TableCell>
                {allowed ? (
                  <TableCell className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={a.busy}
                      onClick={async () => {
                        if (
                          await a.run(
                            `/calendar/recurring/${x.id}`,
                            { method: 'PATCH', body: { rule: x.rule, active: !x.active } },
                            x.active ? t('recurringPaused') : t('recurringResumed'),
                          )
                        )
                          await r.reload();
                      }}
                    >
                      {x.active ? t('pause') : t('resume')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={a.busy}
                      onClick={async () => {
                        if (
                          await a.run(
                            `/calendar/recurring/${x.id}`,
                            { method: 'DELETE' },
                            t('recurringDeleted'),
                          )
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
    </div>
  );
}
