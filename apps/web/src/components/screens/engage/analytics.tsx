'use client';
/** Analytics & Reports (3.4): overview, by platform, by campaign, post performance, audience, competitors, reports. */
import { Eye, Heart, MousePointerClick, UserPlus } from 'lucide-react';
import { can } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import type { Me } from '@/lib/types';
import { currentWorkspace } from '@/lib/cookies';
import { PLATFORM_LABEL, useLiveStatus } from '@/lib/publishing';
import { useQueryValue } from '@/lib/use-query-value';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import type { Campaign } from './campaigns';
import {
  ActionResult,
  BarList,
  isoDay,
  LineChart,
  PeriodPicker,
  PLATFORMS,
  useAction,
  useFmt,
  usePeriod,
  type Totals,
} from './shared';

interface PostPerf {
  postVersionId: string;
  postId: string;
  title: string;
  platform: string;
  channelName: string;
  publishedAt: string;
  campaignId: string | null;
  url: string | null;
  views: number;
  engagements: number;
  clicks: number;
  rate: number | null;
}
interface Window {
  from: string;
  to: string;
  days: number;
}

/** Downloads a CSV from the API (same headers as every API call, so the workspace is respected). */
async function downloadCsv(path: string, filename: string) {
  const ws = currentWorkspace();
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: {
      accept: 'text/csv',
      'accept-language': document.documentElement.lang || 'en',
      ...(ws ? { 'x-workspace-id': ws } : {}),
    },
  });
  if (!res.ok) throw new Error(res.statusText);
  const url = URL.createObjectURL(await res.blob());
  const el = document.createElement('a');
  el.href = url;
  el.download = filename;
  el.click();
  URL.revokeObjectURL(url);
}

function PostsTable({ posts, campaigns }: { posts: PostPerf[]; campaigns?: Map<string, string> }) {
  const t = useTranslations('eng');
  const f = useFmt();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('post')}</TableHead>
          <TableHead>{t('channel')}</TableHead>
          <TableHead>{t('published')}</TableHead>
          {campaigns ? <TableHead>{t('campaign')}</TableHead> : null}
          <TableHead className="text-right">{t('metric.views')}</TableHead>
          <TableHead className="text-right">{t('metric.engagements')}</TableHead>
          <TableHead className="text-right">{t('metric.clicks')}</TableHead>
          <TableHead className="text-right">{t('engagementRate')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {posts.map((p) => (
          <TableRow key={p.postVersionId}>
            <TableCell className="max-w-xs">
              {p.url ? (
                <a className="hover:underline" href={p.url} target="_blank" rel="noreferrer">
                  {p.title}
                </a>
              ) : (
                p.title
              )}
            </TableCell>
            <TableCell className="text-xs">
              {PLATFORM_LABEL[p.platform] ?? p.platform} · {p.channelName}
            </TableCell>
            <TableCell className="whitespace-nowrap tabular-nums text-xs">{f.day(p.publishedAt)}</TableCell>
            {campaigns ? (
              <TableCell className="text-xs">
                {p.campaignId ? (campaigns.get(p.campaignId) ?? '–') : '–'}
              </TableCell>
            ) : null}
            <TableCell className="text-right tabular-nums">{f.num(p.views)}</TableCell>
            <TableCell className="text-right tabular-nums">{f.num(p.engagements)}</TableCell>
            <TableCell className="text-right tabular-nums">{f.num(p.clicks)}</TableCell>
            <TableCell className="text-right tabular-nums">{f.pct(p.rate)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function WindowNote({ w }: { w: Window }) {
  const t = useTranslations('eng');
  const f = useFmt();
  return (
    <p className="tabular-nums text-xs text-ink-faint">
      {t('window', { from: f.day(w.from), to: f.day(w.to), days: w.days })}
    </p>
  );
}

/** Analytics › Overview */
export function AnalyticsOverview() {
  const t = useTranslations('eng');
  const f = useFmt();
  const p = usePeriod();
  const r = useResource<{
    window: Window;
    totals: Totals;
    changes: Partial<Record<keyof Totals, number | null>>;
    series: { views: { day: string; value: number }[]; engagements: { day: string; value: number }[] };
    topPosts: PostPerf[];
    hasData: boolean;
  }>(`/analytics/overview?${p.query}`);
  const d = r.data;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodPicker preset={p.preset} onChange={p.setPreset} />
        {d ? <WindowNote w={d.window} /> : null}
      </div>
      {r.error ? (
        <Failed error={r.error} />
      ) : !d ? (
        <Loading as="dashboard" />
      ) : !d.hasData ? (
        <Empty>{t('noAnalyticsYet')}</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi
              icon={Eye}
              label={t('metric.views')}
              value={d.totals.views}
              note={t('vsPrevious', { change: f.change(d.changes.views) ?? '–' })}
              href={`/analytics/post-performance?sort=views&days=${p.preset}`}
            />
            <Kpi
              icon={Heart}
              label={t('metric.engagements')}
              value={d.totals.engagements}
              note={t('vsPrevious', { change: f.change(d.changes.engagements) ?? '–' })}
              href={`/analytics/post-performance?sort=engagements&days=${p.preset}`}
            />
            <Kpi
              icon={MousePointerClick}
              label={t('metric.clicks')}
              value={d.totals.clicks}
              note={t('vsPrevious', { change: f.change(d.changes.clicks) ?? '–' })}
              href={`/analytics/post-performance?sort=clicks&days=${p.preset}`}
            />
            <Kpi
              icon={UserPlus}
              label={t('followersGained')}
              value={d.totals.followersGained}
              note={t('vsPrevious', { change: f.change(d.changes.followersGained) ?? '–' })}
              href={`/analytics/audience?days=${p.preset}`}
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardTitle>{t('viewsPerDay')}</CardTitle>
              <LineChart label={t('metric.views')} points={d.series.views} />
            </Card>
            <Card>
              <CardTitle>{t('engagementsPerDay')}</CardTitle>
              <LineChart label={t('metric.engagements')} points={d.series.engagements} />
            </Card>
          </div>
          <Card>
            <CardTitle>{t('topPosts')}</CardTitle>
            <p className="text-xs text-ink-soft">{t('engagementRateIs')}</p>
          </Card>
          <PostsTable posts={d.topPosts} />
          <p className="text-xs text-ink-faint">{t('metaViewsNote')}</p>
        </>
      )}
    </div>
  );
}

/** Analytics › By Platform */
export function ByPlatform() {
  const t = useTranslations('eng');
  const f = useFmt();
  const p = usePeriod();
  const r = useResource<{
    window: Window;
    platforms: { platform: string; totals: Totals }[];
    channels: { id: string; name: string; platform: string; health: string; totals: Totals }[];
  }>(`/analytics/platforms?${p.query}`);
  const d = r.data;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodPicker preset={p.preset} onChange={p.setPreset} />
        {d ? <WindowNote w={d.window} /> : null}
      </div>
      {r.error ? (
        <Failed error={r.error} />
      ) : !d ? (
        <Loading as="table" />
      ) : !d.platforms.length ? (
        <Empty>{t('noAnalyticsYet')}</Empty>
      ) : (
        <>
          <Card>
            <CardTitle>{t('viewsByPlatform')}</CardTitle>
            <BarList
              label={t('viewsByPlatform')}
              rows={d.platforms.map((x) => ({
                name: PLATFORM_LABEL[x.platform] ?? x.platform,
                value: x.totals.views,
              }))}
            />
          </Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('channel')}</TableHead>
                <TableHead className="text-right">{t('metric.views')}</TableHead>
                <TableHead className="text-right">{t('metric.engagements')}</TableHead>
                <TableHead className="text-right">{t('metric.clicks')}</TableHead>
                <TableHead className="text-right">{t('followersGained')}</TableHead>
                <TableHead className="text-right">{t('engagementRate')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.channels.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    {c.name}{' '}
                    <span className="text-xs text-ink-soft">
                      · {PLATFORM_LABEL[c.platform] ?? c.platform}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(c.totals.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(c.totals.engagements)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(c.totals.clicks)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(c.totals.followersGained)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.pct(c.totals.engagementRate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-xs text-ink-faint">{t('metaViewsNote')}</p>
        </>
      )}
    </div>
  );
}

/** Analytics › By Campaign */
export function ByCampaign() {
  const t = useTranslations('eng');
  const f = useFmt();
  const p = usePeriod();
  const [err, setErr] = useState<string | null>(null);
  const r = useResource<{
    window: Window;
    campaigns: {
      id: string;
      name: string;
      status: string;
      posts: number;
      views: number;
      engagements: number;
      clicks: number;
      engagementRate: number | null;
      spentMinor: number;
      budgetMinor: number | null;
      currency: string;
      costPerEngagementMinor: number | null;
    }[];
    unassigned: Totals;
  }>(`/analytics/campaigns?${p.query}`);
  const d = r.data;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PeriodPicker preset={p.preset} onChange={p.setPreset} />
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(`/analytics/export/campaigns?${p.query}`, `campaigns-${p.from}-${p.to}.csv`).catch(
              (e: Error) => setErr(e.message),
            )
          }
        >
          {t('downloadCsv')}
        </Button>
      </div>
      {err ? <p className="text-sm text-bad">{err}</p> : null}
      {r.error ? (
        <Failed error={r.error} />
      ) : !d ? (
        <Loading as="table" />
      ) : (
        <>
          <WindowNote w={d.window} />
          {!d.campaigns.length ? (
            <Empty>{t('noCampaigns')}</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('campaign')}</TableHead>
                  <TableHead className="text-right">{t('posts')}</TableHead>
                  <TableHead className="text-right">{t('metric.views')}</TableHead>
                  <TableHead className="text-right">{t('metric.engagements')}</TableHead>
                  <TableHead className="text-right">{t('engagementRate')}</TableHead>
                  <TableHead className="text-right">{t('spent')}</TableHead>
                  <TableHead className="text-right">{t('costPerEngagement')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.campaigns.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      {c.name} <Badge className="ml-1">{t(`cstatus.${c.status}` as never)}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.posts}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(c.views)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(c.engagements)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.pct(c.engagementRate)}</TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {f.money(c.spentMinor, c.currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {f.money(c.costPerEngagementMinor, c.currency)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell className="italic text-ink-soft">{t('notInCampaign')}</TableCell>
                  <TableCell />
                  <TableCell className="text-right tabular-nums">{f.num(d.unassigned.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(d.unassigned.engagements)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.pct(d.unassigned.engagementRate)}
                  </TableCell>
                  <TableCell />
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}

const SORTS = ['rate', 'views', 'engagements', 'clicks', 'recent'] as const;

/** Analytics › Post Performance */
export function PostPerformance() {
  const t = useTranslations('eng');
  const p = usePeriod();
  const [platform, setPlatform] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [sort, setSort] = useState<string>(useQueryValue('sort', SORTS, 'rate'));
  const [err, setErr] = useState<string | null>(null);
  const cs = useResource<Campaign[]>('/campaigns');
  const q = `${p.query}${platform ? `&platform=${platform}` : ''}${campaignId ? `&campaignId=${campaignId}` : ''}&sort=${sort === 'clicks' ? 'views' : sort}`;
  const r = useResource<{ window: Window; posts: PostPerf[] }>(`/analytics/posts?${q}`);
  // The API returns every post of the period but has no sort by clicks.
  const posts =
    sort === 'clicks'
      ? [...(r.data?.posts ?? [])].sort((a, b) => b.clicks - a.clicks)
      : (r.data?.posts ?? []);
  const names = new Map((cs.data ?? []).map((c) => [c.id, c.name]));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <PeriodPicker preset={p.preset} onChange={p.setPreset} />
        <div className="flex items-center gap-2">
          <Label htmlFor="pp-platform">{t('platform')}</Label>
          <SelectField
            id="pp-platform"
            className="h-9 w-auto"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
          >
            <option value="">{t('allPlatforms')}</option>
            {PLATFORMS.map((x) => (
              <option key={x} value={x}>
                {PLATFORM_LABEL[x]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="pp-campaign">{t('campaign')}</Label>
          <SelectField
            id="pp-campaign"
            className="h-9 w-auto"
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
          >
            <option value="">{t('all')}</option>
            {(cs.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="pp-sort">{t('sortBy')}</Label>
          <SelectField
            id="pp-sort"
            className="h-9 w-auto"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`sort.${s}` as never)}
              </option>
            ))}
          </SelectField>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(`/analytics/export/posts?${p.query}`, `posts-${p.from}-${p.to}.csv`).catch(
              (e: Error) => setErr(e.message),
            )
          }
        >
          {t('downloadCsv')}
        </Button>
      </div>
      {err ? <p className="text-sm text-bad">{err}</p> : null}
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="table" />
      ) : !r.data.posts.length ? (
        <Empty>{t('noPostsInPeriod')}</Empty>
      ) : (
        <>
          <WindowNote w={r.data.window} />
          <PostsTable posts={posts} campaigns={names} />
        </>
      )}
    </div>
  );
}

/** Analytics › Audience */
export function Audience() {
  const t = useTranslations('eng');
  const f = useFmt();
  const p = usePeriod();
  const r = useResource<{
    window: Window;
    followersGained: number;
    growth: { day: string; value: number }[];
    byChannel: { id: string; name: string; platform: string; gained: number }[];
    contactsByLanguage: { locale: string; n: number }[];
    contactsByRegion: { region: string | null; n: number }[];
  }>(`/analytics/audience?${p.query}`);
  const d = r.data;
  return (
    <div className="flex flex-col gap-3">
      <PeriodPicker preset={p.preset} onChange={p.setPreset} />
      {r.error ? (
        <Failed error={r.error} />
      ) : !d ? (
        <Loading as="split" />
      ) : (
        <>
          <WindowNote w={d.window} />
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardTitle>{t('followersGainedPerDay')}</CardTitle>
              <p className="text-2xl font-semibold text-foreground">{f.num(d.followersGained)}</p>
              <LineChart label={t('followersGained')} points={d.growth} />
            </Card>
            <Card>
              <CardTitle>{t('followersByChannel')}</CardTitle>
              {d.byChannel.length ? (
                <BarList
                  label={t('followersByChannel')}
                  rows={d.byChannel.map((c) => ({
                    name: `${c.name} (${PLATFORM_LABEL[c.platform] ?? c.platform})`,
                    value: c.gained,
                  }))}
                />
              ) : (
                <p className="mt-2 text-sm text-ink-soft">{t('noDataYet')}</p>
              )}
            </Card>
            <Card>
              <CardTitle>{t('contactsByLanguage')}</CardTitle>
              {d.contactsByLanguage.length ? (
                <BarList
                  label={t('contactsByLanguage')}
                  rows={d.contactsByLanguage.map((c) => ({
                    name: t.has(`lang.${c.locale}` as never) ? t(`lang.${c.locale}` as never) : c.locale,
                    value: c.n,
                  }))}
                />
              ) : (
                <p className="mt-2 text-sm text-ink-soft">{t('noContacts')}</p>
              )}
            </Card>
            <Card>
              <CardTitle>{t('contactsByRegion')}</CardTitle>
              {d.contactsByRegion.length ? (
                <BarList
                  label={t('contactsByRegion')}
                  rows={d.contactsByRegion.map((c) => ({ name: c.region ?? t('unknown'), value: c.n }))}
                />
              ) : (
                <p className="mt-2 text-sm text-ink-soft">{t('noContacts')}</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

interface Competitor {
  id: string;
  name: string;
  handles: Record<string, string>;
  snapshots: { date: string; platform: string; followers: number }[];
  latest: { date: string; platform: string; followers: number }[];
}

/** Analytics › Competitors: public follower counts, recorded by hand (platforms offer no API for other pages). */
export function Competitors({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const r = useResource<Competitor[]>('/competitors');
  const a = useAction();
  const allowed = can(me.roles, 'report:manage');
  const [v, setV] = useState({ name: '', platform: 'facebook', handle: '' });
  const [snap, setSnap] = useState<Record<string, { platform: string; followers: string; date: string }>>({});
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('competitorsIntro')}</p>
      {allowed ? (
        <form
          method="post"
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await a.run(
                '/competitors',
                {
                  method: 'POST',
                  body: { name: v.name, handles: v.handle ? { [v.platform]: v.handle } : {} },
                },
                t('competitorAdded'),
              )
            ) {
              setV({ name: '', platform: 'facebook', handle: '' });
              await r.reload();
            }
          }}
        >
          <Field label={t('name')} htmlFor="cp-name">
            <Input
              id="cp-name"
              required
              maxLength={80}
              value={v.name}
              onChange={(e) => setV({ ...v, name: e.target.value })}
            />
          </Field>
          <Field label={t('platform')} htmlFor="cp-platform">
            <SelectField
              id="cp-platform"
              value={v.platform}
              onChange={(e) => setV({ ...v, platform: e.target.value })}
            >
              {PLATFORMS.map((x) => (
                <option key={x} value={x}>
                  {PLATFORM_LABEL[x]}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label={t('handle')} htmlFor="cp-handle">
            <Input
              id="cp-handle"
              maxLength={80}
              value={v.handle}
              onChange={(e) => setV({ ...v, handle: e.target.value })}
            />
          </Field>
          <Button className="ml-auto" type="submit" size="sm" disabled={a.busy}>
            {t('addCompetitor')}
          </Button>
        </form>
      ) : null}
      <ActionResult error={a.error} />
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="cards" />
      ) : !r.data.length ? (
        <Empty>{t('noCompetitors')}</Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {r.data.map((c) => {
            const s = snap[c.id] ?? {
              platform: Object.keys(c.handles)[0] ?? 'facebook',
              followers: '',
              date: isoDay(new Date()),
            };
            return (
              <Card key={c.id}>
                <CardTitle>{c.name}</CardTitle>
                <p className="text-xs text-ink-soft">
                  {Object.entries(c.handles)
                    .map(([k, h]) => `${PLATFORM_LABEL[k] ?? k}: ${h}`)
                    .join(' · ') || '–'}
                </p>
                <ul className="mt-2 text-sm">
                  {c.latest.map((l) => {
                    const first = c.snapshots.find((x) => x.platform === l.platform);
                    const growth =
                      first && first.followers ? (l.followers - first.followers) / first.followers : null;
                    return (
                      <li key={l.platform} className="flex justify-between gap-2">
                        <span>{PLATFORM_LABEL[l.platform] ?? l.platform}</span>
                        <span className="tabular-nums text-xs">
                          {t('followersOn', { n: f.num(l.followers), date: f.day(l.date) })}
                          {growth !== null && first!.date !== l.date
                            ? ` · ${f.change(growth)} ${t('since', { date: f.day(first!.date) })}`
                            : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {allowed ? (
                  <form
                    method="post"
                    className="mt-3 flex flex-wrap items-end gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        await a.run(
                          `/competitors/${c.id}/snapshots`,
                          {
                            method: 'POST',
                            body: { date: s.date, platform: s.platform, followers: Number(s.followers) },
                          },
                          t('snapshotSaved'),
                        )
                      ) {
                        setSnap((x) => ({ ...x, [c.id]: { ...s, followers: '' } }));
                        await r.reload();
                      }
                    }}
                  >
                    <SelectField
                      aria-label={t('platform')}
                      className="h-8 w-32"
                      value={s.platform}
                      onChange={(e) => setSnap((x) => ({ ...x, [c.id]: { ...s, platform: e.target.value } }))}
                    >
                      {PLATFORMS.map((x) => (
                        <option key={x} value={x}>
                          {PLATFORM_LABEL[x]}
                        </option>
                      ))}
                    </SelectField>
                    <Input
                      aria-label={t('followers')}
                      placeholder={t('followers')}
                      type="number"
                      min={0}
                      required
                      className="h-8 w-28"
                      value={s.followers}
                      onChange={(e) =>
                        setSnap((x) => ({ ...x, [c.id]: { ...s, followers: e.target.value } }))
                      }
                    />
                    <Input
                      aria-label={t('date')}
                      type="date"
                      className="h-8 w-40"
                      value={s.date}
                      onChange={(e) => setSnap((x) => ({ ...x, [c.id]: { ...s, date: e.target.value } }))}
                    />
                    <Button size="sm" variant="outline" type="submit" disabled={a.busy}>
                      {t('record')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      disabled={a.busy}
                      onClick={async () => {
                        if (await a.run(`/competitors/${c.id}`, { method: 'DELETE' }, t('competitorRemoved')))
                          await r.reload();
                      }}
                    >
                      {t('remove')}
                    </Button>
                  </form>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface Report {
  id: string;
  name: string;
  definition: {
    sections: string[];
    period: { preset: string; from?: string; to?: string };
    campaignId?: string;
    platform?: string;
  };
  schedule: { freq: string; weekdays?: number[]; monthDay?: number; time: string } | null;
  format: string;
  locale: string;
  recipients: string[];
  lastRunAt: string | null;
  nextRunAt: string | null;
}
interface Run {
  id: string;
  reportId: string | null;
  format: string;
  status: string;
  sizeBytes: number | null;
  trigger: string;
  createdAt: string;
  finishedAt: string | null;
  error: string | null;
}
const SECTIONS = ['overview', 'by_platform', 'top_posts', 'by_campaign'] as const;

/** Analytics › Report Builder & Scheduled Reports */
export function ReportBuilder({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const date = useDate();
  const locale = useLocale();
  const r = useResource<{ reports: Report[]; runs: Run[] }>('/reports');
  const cs = useResource<Campaign[]>('/campaigns');
  const a = useAction();
  const canSave = can(me.roles, 'report:manage');
  const [v, setV] = useState({
    name: '',
    sections: [...SECTIONS] as string[],
    preset: 'last_28',
    from: '',
    to: '',
    campaignId: '',
    platform: '',
    format: 'pdf',
    locale: locale === 'fr' ? 'fr' : 'en',
    recipients: '',
    freq: '',
    weekday: '1',
    monthDay: '1',
    time: '08:00',
  });
  const { reload } = r;
  useLiveStatus(
    useCallback(() => void reload(), [reload]),
    ['report.updated'],
  );
  const busyRuns = (r.data?.runs ?? []).some((x) => x.status === 'queued' || x.status === 'running');
  useEffect(() => {
    if (!busyRuns) return;
    const i = setInterval(() => void reload(), 3000);
    return () => clearInterval(i);
  }, [busyRuns, reload]);
  const definition = () => ({
    sections: v.sections,
    period: { preset: v.preset, ...(v.preset === 'custom' ? { from: v.from, to: v.to } : {}) },
    ...(v.campaignId ? { campaignId: v.campaignId } : {}),
    ...(v.platform ? { platform: v.platform } : {}),
  });
  const buildNow = async () => {
    if (
      await a.run(
        '/reports/run',
        {
          method: 'POST',
          body: {
            definition: definition(),
            format: v.format,
            locale: v.locale,
            ...(v.name ? { name: v.name } : {}),
          },
        },
        t('reportQueued'),
      )
    )
      await r.reload();
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const schedule = v.freq
      ? {
          freq: v.freq,
          interval: 1,
          time: v.time,
          start: isoDay(new Date()),
          tz: 'Africa/Douala',
          ...(v.freq === 'weekly' ? { weekdays: [Number(v.weekday)] } : { monthDay: Number(v.monthDay) }),
        }
      : null;
    const body = {
      name: v.name,
      definition: definition(),
      format: v.format,
      locale: v.locale,
      recipients: v.recipients.split(/[,;\s]+/).filter(Boolean),
      schedule,
    };
    if (await a.run('/reports', { method: 'POST', body }, t('reportSaved', { name: v.name })))
      await r.reload();
  };
  const download = async (run: Run) => {
    const d = await a.run<{ url: string }>(`/report-runs/${run.id}/download`, { method: 'GET' });
    if (d) window.location.assign(d.url);
  };
  const names = new Map((r.data?.reports ?? []).map((x) => [x.id, x.name]));
  return (
    <div className="flex flex-col gap-3">
      <Card>
        <CardTitle>{t('buildReport')}</CardTitle>
        <form method="post" className="mt-2 grid gap-3 md:grid-cols-3" onSubmit={save}>
          <Field label={t('reportName')} htmlFor="rb-name">
            <Input
              id="rb-name"
              maxLength={120}
              value={v.name}
              onChange={(e) => setV({ ...v, name: e.target.value })}
            />
          </Field>
          <Field label={t('period')} htmlFor="rb-period">
            <SelectField
              id="rb-period"
              value={v.preset}
              onChange={(e) => setV({ ...v, preset: e.target.value })}
            >
              {['last_7', 'last_28', 'last_month', 'custom'].map((x) => (
                <option key={x} value={x}>
                  {t(`preset.${x}` as never)}
                </option>
              ))}
            </SelectField>
          </Field>
          {v.preset === 'custom' ? (
            <div className="flex gap-2">
              <Field label={t('from')} htmlFor="rb-from">
                <Input
                  id="rb-from"
                  type="date"
                  required
                  value={v.from}
                  onChange={(e) => setV({ ...v, from: e.target.value })}
                />
              </Field>
              <Field label={t('to')} htmlFor="rb-to">
                <Input
                  id="rb-to"
                  type="date"
                  required
                  value={v.to}
                  onChange={(e) => setV({ ...v, to: e.target.value })}
                />
              </Field>
            </div>
          ) : (
            <Field label={t('format')} htmlFor="rb-format">
              <SelectField
                id="rb-format"
                value={v.format}
                onChange={(e) => setV({ ...v, format: e.target.value })}
              >
                <option value="pdf">PDF</option>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="csv">{t('csvZip')}</option>
              </SelectField>
            </Field>
          )}
          <fieldset className="md:col-span-3">
            <legend className="text-[13px] font-semibold text-ink-soft">{t('sections')}</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {SECTIONS.map((s) => (
                <label key={s} className="flex items-center gap-1.5 text-sm">
                  <Checkbox
                    checked={v.sections.includes(s)}
                    onCheckedChange={(checked) =>
                      setV({
                        ...v,
                        sections: checked === true ? [...v.sections, s] : v.sections.filter((x) => x !== s),
                      })
                    }
                  />
                  {t(`section.${s}`)}
                </label>
              ))}
            </div>
          </fieldset>
          {v.preset === 'custom' ? (
            <Field label={t('format')} htmlFor="rb-format2">
              <SelectField
                id="rb-format2"
                value={v.format}
                onChange={(e) => setV({ ...v, format: e.target.value })}
              >
                <option value="pdf">PDF</option>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="csv">{t('csvZip')}</option>
              </SelectField>
            </Field>
          ) : null}
          <Field label={t('campaign')} htmlFor="rb-campaign">
            <SelectField
              id="rb-campaign"
              value={v.campaignId}
              onChange={(e) => setV({ ...v, campaignId: e.target.value })}
            >
              <option value="">{t('allCampaigns')}</option>
              {(cs.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label={t('platform')} htmlFor="rb-platform">
            <SelectField
              id="rb-platform"
              value={v.platform}
              onChange={(e) => setV({ ...v, platform: e.target.value })}
            >
              <option value="">{t('allPlatforms')}</option>
              {PLATFORMS.map((x) => (
                <option key={x} value={x}>
                  {PLATFORM_LABEL[x]}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label={t('reportLanguage')} htmlFor="rb-locale">
            <SelectField
              id="rb-locale"
              value={v.locale}
              onChange={(e) => setV({ ...v, locale: e.target.value })}
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
            </SelectField>
          </Field>
          {canSave ? (
            <>
              <Field label={t('schedule')} htmlFor="rb-freq">
                <SelectField
                  id="rb-freq"
                  value={v.freq}
                  onChange={(e) => setV({ ...v, freq: e.target.value })}
                >
                  <option value="">{t('noSchedule')}</option>
                  <option value="weekly">{t('freq.weekly')}</option>
                  <option value="monthly">{t('freq.monthly')}</option>
                </SelectField>
              </Field>
              {v.freq === 'weekly' ? (
                <Field label={t('weekday')} htmlFor="rb-wd">
                  <SelectField
                    id="rb-wd"
                    value={v.weekday}
                    onChange={(e) => setV({ ...v, weekday: e.target.value })}
                  >
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                      <option key={d} value={d}>
                        {new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
                          new Date(Date.UTC(2024, 0, 7 + d)),
                        )}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              ) : v.freq === 'monthly' ? (
                <Field label={t('monthDay')} htmlFor="rb-md">
                  <Input
                    id="rb-md"
                    type="number"
                    min={1}
                    max={28}
                    value={v.monthDay}
                    onChange={(e) => setV({ ...v, monthDay: e.target.value })}
                  />
                </Field>
              ) : null}
              {v.freq ? (
                <>
                  <Field label={t('time')} htmlFor="rb-time" hint={t('timesIn', { tz: 'Africa/Douala' })}>
                    <Input
                      id="rb-time"
                      type="time"
                      value={v.time}
                      onChange={(e) => setV({ ...v, time: e.target.value })}
                    />
                  </Field>
                  <div className="md:col-span-3">
                    <Field label={t('recipients')} htmlFor="rb-rcpt" hint={t('recipientsHint')}>
                      <Input
                        id="rb-rcpt"
                        required
                        value={v.recipients}
                        onChange={(e) => setV({ ...v, recipients: e.target.value })}
                      />
                    </Field>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
          <div className="flex flex-wrap gap-2 md:col-span-3">
            <Button type="button" disabled={a.busy || !v.sections.length} onClick={() => void buildNow()}>
              {t('buildNow')}
            </Button>
            {canSave ? (
              <Button type="submit" variant="outline" disabled={a.busy || !v.name || !v.sections.length}>
                {t('saveReport')}
              </Button>
            ) : null}
          </div>
        </form>
      </Card>
      <ActionResult error={a.error} />
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading as="cards" />
      ) : (
        <>
          <Card>
            <CardTitle>{t('savedReports')}</CardTitle>
            {!r.data.reports.length ? (
              <p className="mt-2 text-sm text-ink-soft">{t('noSavedReports')}</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
                {r.data.reports.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <b>{x.name}</b> · {x.format.toUpperCase()} · {x.locale.toUpperCase()}
                      {x.schedule ? (
                        <>
                          {' '}
                          · {t(`freq.${x.schedule.freq}` as never)} {x.schedule.time} ·{' '}
                          {t('recipientsN', { n: x.recipients.length })}
                        </>
                      ) : null}
                      <span className="block tabular-nums text-xs text-ink-faint">
                        {t('nextRun')}: {x.nextRunAt ? date(x.nextRunAt) : '–'}
                      </span>
                    </span>
                    <span className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={a.busy}
                        onClick={async () => {
                          if (
                            await a.run(
                              '/reports/run',
                              { method: 'POST', body: { reportId: x.id, format: x.format } },
                              t('reportQueued'),
                            )
                          )
                            await r.reload();
                        }}
                      >
                        {t('runNow')}
                      </Button>
                      {canSave ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={a.busy}
                          onClick={async () => {
                            if (await a.run(`/reports/${x.id}`, { method: 'DELETE' }, t('reportDeleted')))
                              await r.reload();
                          }}
                        >
                          {t('delete')}
                        </Button>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardTitle>{t('reportFiles')}</CardTitle>
            {!r.data.runs.length ? (
              <p className="mt-2 text-sm text-ink-soft">{t('noReportFiles')}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('when')}</TableHead>
                    <TableHead>{t('report')}</TableHead>
                    <TableHead>{t('format')}</TableHead>
                    <TableHead>{t('status')}</TableHead>
                    <TableHead>{t('actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.data.runs.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell className="whitespace-nowrap tabular-nums text-xs">
                        {date(x.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {x.reportId ? (names.get(x.reportId) ?? '–') : t('oneOff')}{' '}
                        {x.trigger === 'schedule' ? <Badge tone="info">{t('scheduled')}</Badge> : null}
                      </TableCell>
                      <TableCell>{x.format === 'csv' ? 'CSV (.zip)' : x.format.toUpperCase()}</TableCell>
                      <TableCell>
                        <Badge tone={x.status === 'done' ? 'ok' : x.status === 'failed' ? 'bad' : 'info'}>
                          {t(`rstatus.${x.status}` as never)}
                        </Badge>
                        {x.error ? <p className="text-xs text-bad">{x.error}</p> : null}
                      </TableCell>
                      <TableCell>
                        {x.status === 'done' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={a.busy}
                            onClick={() => void download(x)}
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
          </Card>
        </>
      )}
    </div>
  );
}
