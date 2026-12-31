'use client';
/**
 * SEO & Discoverability (3.5): overview, site audit (polite crawler: robots.txt, rate limit, public addresses only),
 * keyword research, social search optimiser, rank tracking, local SEO, visibility in AI answers, recommendations as
 * tasks, and the monthly report.
 */
import {
  Gauge,
  KeyRound,
  TrendingUp,
  ListTodo,
  FileSearch,
  ChevronDown,
  CircleX,
  TriangleAlert,
  Sparkles,
} from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { Me } from '@/lib/types';
import { api, type ApiError } from '@/lib/api';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { useQueryValue } from '@/lib/use-query-value';
import { Alert } from '@/components/ui/alert';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Field, Label } from '@/components/ui/label';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, LineChart, PLATFORMS, useAction, useFmt, useSelected } from '../engage/shared';
import { StatusBadge } from './shared';

interface Site {
  id: string;
  url: string;
  brand: string;
  competitors: string[];
  language: 'en' | 'fr';
  sample: boolean;
  lastCrawl: { id: string; status: string; score: number | null; finishedAt: string | null } | null;
}
interface Crawl {
  id: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  pages: number;
  score: number | null;
  summary: { errors?: number; warnings?: number; notices?: number } | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}
interface CrawlDetail extends Crawl {
  pageSpeed: { performance?: number; lcpMs?: number } | null;
  groups: {
    code: string;
    severity: 'error' | 'warning' | 'notice';
    count: number;
    items: { url: string; detail?: string }[];
  }[];
}
interface Keyword {
  id: string;
  keyword: string;
  language: string;
  volume: number | null;
  competition: string | null;
  cpcUsd: number | null;
  trend: number[];
  tracked: boolean;
  source: string;
}

const sevTone = (s: string) => (s === 'error' ? 'bad' : s === 'warning' ? 'warn' : 'info');

/** The website the SEO tabs work on (kept across tabs), and adding one. */
function useSite() {
  const res = useResource<Site[]>('/seo/sites');
  const [sel, setSel] = useSelected('site');
  const site = res.data?.find((s) => s.id === sel) ?? res.data?.[0] ?? null;
  return { res, site, setSel };
}

function SitePicker({
  sites,
  site,
  onPick,
}: {
  sites: Site[];
  site: Site | null;
  onPick: (id: string) => void;
}) {
  const t = useTranslations('grw');
  if (sites.length < 2)
    return site ? (
      <p className="text-sm text-ink-soft">
        {t('siteIs', { url: site.url })}
        {site.sample ? ` · ${t('sampleSite')}` : ''}
      </p>
    ) : null;
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="seo-site">{t('website')}</Label>
      <SelectField
        id="seo-site"
        className="h-9 w-auto"
        value={site?.id ?? ''}
        onChange={(e) => onPick(e.target.value)}
      >
        {sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.url}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

function AddSite({ onAdded }: { onAdded: (id: string) => void }) {
  const t = useTranslations('grw');
  const act = useAction();
  const [url, setUrl] = useState('');
  const [brand, setBrand] = useState('');
  const [competitors, setCompetitors] = useState('');
  const [language, setLanguage] = useState('fr');
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await act.run<{ id: string }>(
      '/seo/sites',
      {
        method: 'POST',
        body: {
          url,
          brand,
          competitors: competitors
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          language,
        },
      },
      t('siteAdded'),
    );
    if (r) {
      setUrl('');
      setBrand('');
      setCompetitors('');
      onAdded(r.id);
    }
  };
  return (
    <Card>
      <CardTitle>{t('followSite')}</CardTitle>
      <form method="post" className="mt-2 grid gap-3 md:grid-cols-4" onSubmit={(e) => void add(e)}>
        <Field label={t('websiteAddress')} htmlFor="ns-url" hint={t('publicOnly')}>
          <Input
            id="ns-url"
            type="url"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
        </Field>
        <Field label={t('brandName')} htmlFor="ns-brand">
          <Input
            id="ns-brand"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            maxLength={120}
            required
          />
        </Field>
        <Field label={t('competitors')} htmlFor="ns-comp" hint={t('commaSeparated')}>
          <Input id="ns-comp" value={competitors} onChange={(e) => setCompetitors(e.target.value)} />
        </Field>
        <Field label={t('language')} htmlFor="ns-lang">
          <SelectField id="ns-lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </SelectField>
        </Field>
        <div className="md:col-span-4">
          <Button type="submit" disabled={act.busy}>
            {t('follow')}
          </Button>
        </div>
      </form>
      <ActionResult error={act.error} />
    </Card>
  );
}

/** Shared frame for the SEO tabs: site picker, or the add form when no site is followed yet. */
function WithSite({ me, children }: { me: Me; children: (site: Site) => React.ReactNode }) {
  const t = useTranslations('grw');
  const { res, site, setSel } = useSite();
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading />;
  const manage = can(me.roles, 'seo:manage');
  return (
    <div className="mt-4 flex flex-col gap-4">
      <SitePicker sites={res.data} site={site} onPick={setSel} />
      {site ? children(site) : manage ? null : <Empty>{t('noSites')}</Empty>}
      {!site && manage ? (
        <AddSite
          onAdded={(id) => {
            setSel(id);
            void res.reload();
          }}
        />
      ) : null}
    </div>
  );
}

interface Overview {
  score: number | null;
  scoreTrend: { at: string | null; score: number | null }[];
  lastCrawl: Crawl | null;
  running: boolean;
  keywords: { tracked: number; averagePosition: number | null; top10: number };
  movers: { keyword: string; position: number | null; change: number | null }[];
  tasks: Record<string, number>;
  aiVisibility: { question: string; brandPosition: number | null; checkedAt: string } | null;
  dataSource: string;
}

/** SEO › SEO Overview. */
export function SeoOverview({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const manage = can(me.roles, 'seo:manage');
  const { res: sites, setSel } = useSite();
  return (
    <>
      <WithSite me={me}>{(site) => <OverviewBody siteId={site.id} />}</WithSite>
      {manage && sites.data?.length ? (
        <div className="mt-4">
          <AddSite
            onAdded={(id) => {
              setSel(id);
              void sites.reload();
            }}
          />
        </div>
      ) : null}
    </>
  );
  function OverviewBody({ siteId }: { siteId: string }) {
    const res = useResource<Overview>(`/seo/overview?siteId=${siteId}`);
    if (res.error) return <Failed error={res.error} />;
    if (!res.data) return <Loading as="dashboard" />;
    const o = res.data;
    const trend = o.scoreTrend
      .filter((s) => s.at && s.score !== null)
      .map((s) => ({ day: s.at!.slice(0, 10), value: s.score! }));
    return (
      <>
        {o.dataSource === 'sandbox' ? <p className="text-xs text-ink-faint">{t('sampleData')}</p> : null}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            icon={Gauge}
            label={t('healthScore')}
            value={o.score === null ? '–' : `${o.score}/100`}
            note={
              o.running
                ? t('auditRunning')
                : o.lastCrawl
                  ? t('lastAudit', { at: f.day(o.lastCrawl.finishedAt) })
                  : t('noAuditYet')
            }
            href="/seo/site-audit"
          />
          <Kpi
            icon={KeyRound}
            label={t('trackedKeywords')}
            value={o.keywords.tracked}
            note={t('inTop10', { n: o.keywords.top10 })}
            href="/seo/rank-tracking"
          />
          <Kpi
            icon={TrendingUp}
            label={t('averagePosition')}
            value={o.keywords.averagePosition === null ? '–' : String(o.keywords.averagePosition)}
            href="/seo/rank-tracking"
          />
          <Kpi
            icon={ListTodo}
            label={t('openTasks')}
            value={(o.tasks.open ?? 0) + (o.tasks.in_progress ?? 0)}
            note={t('doneN', { n: o.tasks.done ?? 0 })}
            href="/seo/recommendations-tasks"
          />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle>{t('healthOverTime')}</CardTitle>
            {trend.length > 1 ? (
              <LineChart points={trend} label={t('healthScore')} />
            ) : (
              <Empty>{t('needTwoAudits')}</Empty>
            )}
          </Card>
          <Card>
            <CardTitle>{t('biggestMoves')}</CardTitle>
            {o.movers.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('keyword')}</TableHead>
                    <TableHead className="text-right">{t('position')}</TableHead>
                    <TableHead className="text-right">{t('change')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {o.movers.map((m) => (
                    <TableRow key={m.keyword}>
                      <TableCell>{m.keyword}</TableCell>
                      <TableCell className="text-right tabular-nums">{m.position ?? '–'}</TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${m.change! > 0 ? 'text-ok' : 'text-bad'}`}
                      >
                        {m.change! > 0 ? `▲ ${m.change}` : `▼ ${Math.abs(m.change!)}`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Empty>{t('noMoves')}</Empty>
            )}
            {o.aiVisibility ? (
              <p className="mt-3 text-sm">
                {t('lastAiCheck')}: “{o.aiVisibility.question}” ·{' '}
                {o.aiVisibility.brandPosition
                  ? t('namedAt', { n: o.aiVisibility.brandPosition })
                  : t('notNamed')}
              </p>
            ) : null}
          </Card>
        </div>
      </>
    );
  }
}

/** SEO › Site Audit: run the crawler and work through what it found. */
export function SiteAudit({ me }: { me: Me }) {
  return <WithSite me={me}>{(site) => <AuditBody site={site} me={me} />}</WithSite>;
}
function AuditBody({ site, me }: { site: Site; me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const list = useResource<Crawl[]>(`/seo/sites/${site.id}/crawls`);
  const [crawlId, setCrawlId] = useState<string | null>(null);
  const [severity, setSeverity] = useState('');
  const latest = list.data?.find((c) => c.status === 'done') ?? null;
  const shownId = crawlId ?? latest?.id ?? null;
  const detail = useResource<CrawlDetail>(shownId ? `/seo/crawls/${shownId}` : null);
  const act = useAction();
  const running = list.data?.some((c) => c.status === 'queued' || c.status === 'running');
  useEffect(() => {
    if (!running) return;
    const h = setInterval(() => void list.reload(), 4000);
    return () => clearInterval(h);
  }, [running, list]);
  const start = async () => {
    if (await act.run(`/seo/sites/${site.id}/crawl`, { method: 'POST' }, t('auditStarted')))
      void list.reload();
  };
  if (list.error) return <Failed error={list.error} />;
  if (!list.data) return <Loading as="dashboard" />;
  const d = detail.data;
  const groups = (d?.groups ?? []).filter((g) => !severity || g.severity === severity);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {can(me.roles, 'seo:manage') ? (
          <Button disabled={act.busy || running} onClick={() => void start()}>
            {running ? t('auditRunning') : t('runAudit')}
          </Button>
        ) : null}
        <p className="text-xs text-ink-soft">{t('crawlPolite')}</p>
      </div>
      <ActionResult error={act.error} />
      {d ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            icon={Gauge}
            label={t('healthScore')}
            value={d.score === null ? '–' : `${d.score}/100`}
            href="#audit-history"
          />
          <Kpi
            icon={FileSearch}
            label={t('pagesChecked')}
            value={d.pages}
            onClick={() => setSeverity('')}
            active={!severity}
            target="findings"
          />
          <Kpi
            icon={CircleX}
            label={t('errors')}
            value={d.summary?.errors ?? 0}
            onClick={() => setSeverity(severity === 'error' ? '' : 'error')}
            active={severity === 'error'}
            target="findings"
          />
          <Kpi
            icon={TriangleAlert}
            label={t('warnings')}
            value={d.summary?.warnings ?? 0}
            note={t('noticesN', { n: d.summary?.notices ?? 0 })}
            onClick={() => setSeverity(severity === 'warning' ? '' : 'warning')}
            active={severity === 'warning'}
            target="findings"
          />
        </div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card id="findings">
          <CardTitle>
            {t('findings')}
            {severity ? ` · ${t(`sev.${severity}` as never)}` : ''}
          </CardTitle>
          {!d ? (
            shownId ? (
              <Loading />
            ) : (
              <Empty>{t('noAuditYet')}</Empty>
            )
          ) : groups.length ? (
            <ul className="mt-2 flex flex-col gap-2">
              {groups.map((g) => (
                <li key={g.code}>
                  <Collapsible className="rounded-md border p-2 text-sm">
                    <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-2 rounded-sm text-left">
                      <Badge tone={sevTone(g.severity)}>{t(`sev.${g.severity}` as never)}</Badge>
                      <span className="flex-1">
                        {t.has(`issue.${g.code}` as never) ? t(`issue.${g.code}` as never) : g.code}
                      </span>
                      <span className="tabular-nums text-xs text-ink-soft">
                        {t('pagesN', { n: g.count })}
                      </span>
                      <ChevronDown
                        aria-hidden
                        className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180"
                      />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <ul className="mt-2 flex flex-col gap-1 pl-2 text-xs">
                        {g.items.map((i, n) => (
                          <li key={n} className="[overflow-wrap:anywhere]">
                            <span className="font-mono">{i.url}</span>
                            {i.detail ? <span className="text-ink-soft"> · {i.detail}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </CollapsibleContent>
                  </Collapsible>
                </li>
              ))}
            </ul>
          ) : (
            <Alert tone="ok">{t('noFindings')}</Alert>
          )}
        </Card>
        <Card id="audit-history">
          <CardTitle>{t('auditHistory')}</CardTitle>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {list.data.map((c) => (
              <li key={c.id}>
                <Button
                  variant="ghost"
                  disabled={c.status !== 'done'}
                  onClick={() => setCrawlId(c.id)}
                  aria-current={c.id === shownId ? 'true' : undefined}
                  className="h-auto w-full justify-between px-2 py-1 text-left font-normal aria-[current=true]:bg-accent"
                >
                  <span>{f.day(c.finishedAt ?? c.createdAt)}</span>
                  <span className="flex items-center gap-2">
                    {c.score !== null ? <span className="tabular-nums text-xs">{c.score}</span> : null}
                    <StatusBadge
                      status={`crawl_${c.status}`}
                      tone={c.status === 'done' ? 'ok' : c.status === 'failed' ? 'bad' : 'warn'}
                    />
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

const trendText = (trend: number[]) => {
  if (trend.length < 2) return '–';
  const a = trend[0]!;
  const b = trend.at(-1)!;
  return a === 0 ? '–' : `${b >= a ? '▲' : '▼'} ${Math.round(Math.abs((b - a) / a) * 100)}%`;
};

/** SEO › Keyword Research: volumes, competition and trend, then track the ones that matter. */
export function KeywordResearch({ me }: { me: Me }) {
  return <WithSite me={me}>{(site) => <ResearchBody site={site} me={me} />}</WithSite>;
}
function ResearchBody({ site, me }: { site: Site; me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const kws = useResource<Keyword[]>(`/seo/sites/${site.id}/keywords`);
  const act = useAction();
  const manage = can(me.roles, 'seo:manage');
  const [text, setText] = useState('');
  const [language, setLanguage] = useState<'fr' | 'en'>(site.language);
  const research = async (e: React.FormEvent) => {
    e.preventDefault();
    const keywords = text
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50);
    if (
      await act.run(
        '/seo/keywords/research',
        { method: 'POST', body: { siteId: site.id, keywords, language } },
        t('researchDone'),
      )
    ) {
      setText('');
      void kws.reload();
    }
  };
  const track = async (k: Keyword) => {
    if (
      (await act.run(`/seo/keywords/${k.id}/tracked`, { method: 'PUT', body: { tracked: !k.tracked } })) !==
      null
    )
      void kws.reload();
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
      {manage ? (
        <Card>
          <CardTitle>{t('research')}</CardTitle>
          <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void research(e)}>
            <Field label={t('keywords')} htmlFor="kr-text" hint={t('keywordsHint')}>
              <Textarea
                id="kr-text"
                className="min-h-28 bg-card"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
              />
            </Field>
            <Field label={t('language')} htmlFor="kr-lang">
              <SelectField
                id="kr-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'fr' | 'en')}
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </SelectField>
            </Field>
            <div>
              <Button type="submit" disabled={act.busy}>
                {t('lookUp')}
              </Button>
            </div>
            <p className="text-xs text-ink-faint">{t('researchCost')}</p>
          </form>
          <ActionResult error={act.error} />
        </Card>
      ) : null}
      <Card>
        <CardTitle>{t('keywords')}</CardTitle>
        {kws.error ? (
          <Failed error={kws.error} />
        ) : !kws.data ? (
          <Loading as="table" />
        ) : kws.data.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('keyword')}</TableHead>
                <TableHead className="text-right">{t('monthlySearches')}</TableHead>
                <TableHead>{t('competition')}</TableHead>
                <TableHead className="text-right">{t('cpc')}</TableHead>
                <TableHead>{t('trend')}</TableHead>
                <TableHead>{t('tracked')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kws.data.map((k) => (
                <TableRow key={k.id}>
                  <TableCell>
                    {k.keyword}{' '}
                    {k.source === 'sandbox' ? (
                      <span className="text-xs text-ink-faint">({t('sample')})</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(k.volume)}</TableCell>
                  <TableCell>
                    {k.competition
                      ? t.has(`comp.${k.competition.toLowerCase()}` as never)
                        ? t(`comp.${k.competition.toLowerCase()}` as never)
                        : k.competition
                      : '–'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {k.cpcUsd === null ? '–' : `$${k.cpcUsd.toFixed(2)}`}
                  </TableCell>
                  <TableCell className="tabular-nums text-xs">{trendText(k.trend)}</TableCell>
                  <TableCell>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={k.tracked}
                        disabled={!manage || act.busy}
                        onCheckedChange={() => void track(k)}
                        aria-label={t('trackNamed', { k: k.keyword })}
                      />
                    </label>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noKeywords')}</Empty>
        )}
      </Card>
    </div>
  );
}

interface SocialScore {
  score: number;
  checks: { id: string; ok: boolean; weight: number }[];
  hashtags: number;
  hashtagRange: [number, number];
}

/** SEO › Social Search Optimizer: how findable a caption is in the platform's own search. */
export function SocialSearchOptimizer() {
  const t = useTranslations('grw');
  const act = useAction();
  const [form, setForm] = useState({
    caption: '',
    platform: 'instagram',
    keyword: '',
    altText: '',
    location: '',
  });
  const [r, setR] = useState<SocialScore | null>(null);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setR(
      await act.run('/seo/social/score', {
        method: 'POST',
        body: {
          caption: form.caption,
          platform: form.platform,
          keyword: form.keyword,
          altText: form.altText || undefined,
          location: form.location || undefined,
        },
      }),
    );
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('caption')}</CardTitle>
        <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void run(e)}>
          <Field label={t('caption')} htmlFor="ss-caption">
            <Textarea
              id="ss-caption"
              className="min-h-28 bg-card"
              value={form.caption}
              onChange={(e) => setForm({ ...form, caption: e.target.value })}
              maxLength={3000}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('platform')} htmlFor="ss-platform">
              <SelectField
                id="ss-platform"
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {PLATFORM_LABEL[p] ?? p}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('targetKeyword')} htmlFor="ss-kw">
              <Input
                id="ss-kw"
                value={form.keyword}
                onChange={(e) => setForm({ ...form, keyword: e.target.value })}
                maxLength={80}
                required
              />
            </Field>
            <Field label={t('altText')} htmlFor="ss-alt">
              <Input
                id="ss-alt"
                value={form.altText}
                onChange={(e) => setForm({ ...form, altText: e.target.value })}
                maxLength={300}
              />
            </Field>
            <Field label={t('placeName')} htmlFor="ss-loc">
              <Input
                id="ss-loc"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                maxLength={120}
              />
            </Field>
          </div>
          <div>
            <Button type="submit" disabled={act.busy}>
              {t('score')}
            </Button>
          </div>
          <ActionResult error={act.error} />
        </form>
      </Card>
      <Card>
        <CardTitle>{t('findability')}</CardTitle>
        {r ? (
          <div className="mt-2 flex flex-col gap-3">
            <p className="text-3xl font-semibold text-foreground">
              {r.score}
              <span className="text-base text-ink-soft">/100</span>
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {r.checks.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  <Badge tone={c.ok ? 'ok' : 'warn'}>{c.ok ? t('pass') : t('toImprove')}</Badge>
                  <span>
                    {t(`check.${c.id}` as 'check.hashtag_count', {
                      lo: r.hashtagRange[0],
                      hi: r.hashtagRange[1],
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Empty>{t('scoreHelp')}</Empty>
        )}
      </Card>
    </div>
  );
}

interface Rankings {
  days: number;
  sample: boolean;
  keywords: {
    id: string;
    keyword: string;
    language: string;
    volume: number | null;
    position: number | null;
    best: number | null;
    change: number | null;
    url: string | null;
    series: { day: string; position: number | null }[];
  }[];
}

/** SEO › Rank Tracking: daily Google positions of tracked keywords. */
export function RankTracking({ me }: { me: Me }) {
  return <WithSite me={me}>{(site) => <RanksBody site={site} me={me} />}</WithSite>;
}
function RanksBody({ site, me }: { site: Site; me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const [days, setDays] = useState('30');
  const res = useResource<Rankings>(`/seo/sites/${site.id}/rankings?days=${days}`);
  const act = useAction();
  const [open, setOpen] = useState<string | null>(null);
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="split" />;
  const sel = res.data.keywords.find((k) => k.id === open) ?? res.data.keywords[0] ?? null;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Label htmlFor="rk-days">{t('period')}</Label>
        <SelectField
          id="rk-days"
          className="h-9 w-auto"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        >
          {['7', '30', '90'].map((d) => (
            <option key={d} value={d}>
              {t('lastDays', { n: d })}
            </option>
          ))}
        </SelectField>
        {can(me.roles, 'seo:manage') ? (
          <Button
            variant="outline"
            disabled={act.busy}
            onClick={() =>
              void act.run(`/seo/sites/${site.id}/rank-check`, { method: 'POST' }, t('rankCheckQueued'))
            }
          >
            {t('checkNow')}
          </Button>
        ) : null}
        {res.data.sample ? <span className="text-xs text-ink-faint">{t('sampleData')}</span> : null}
      </div>
      <ActionResult error={act.error} />
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardTitle>{t('trackedKeywords')}</CardTitle>
          {res.data.keywords.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('keyword')}</TableHead>
                  <TableHead className="text-right">{t('position')}</TableHead>
                  <TableHead className="text-right">{t('best')}</TableHead>
                  <TableHead className="text-right">{t('change')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.data.keywords.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell>{k.keyword}</TableCell>
                    <TableCell className="text-right tabular-nums">{k.position ?? t('notIn100')}</TableCell>
                    <TableCell className="text-right tabular-nums">{k.best ?? '–'}</TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${(k.change ?? 0) > 0 ? 'text-ok' : (k.change ?? 0) < 0 ? 'text-bad' : ''}`}
                    >
                      {k.change ? (k.change > 0 ? `▲ ${k.change}` : `▼ ${Math.abs(k.change)}`) : '–'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setOpen(k.id)}
                        aria-label={t('showHistoryOf', { k: k.keyword })}
                      >
                        {t('history')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Empty>{t('noTracked')}</Empty>
          )}
        </Card>
        <Card>
          <CardTitle>{sel ? t('positionOf', { k: sel.keyword }) : t('history')}</CardTitle>
          {sel ? (
            <>
              {/* Position 1 is best: plotted as 101 minus the position so up means better; the table shows real positions. */}
              <LineChart
                points={sel.series
                  .filter((s) => s.position !== null)
                  .map((s) => ({ day: s.day, value: 101 - s.position! }))}
                label={t('rankScore')}
              />
              <p className="text-xs text-ink-faint">{t('rankScoreHelp')}</p>
              {sel.url ? (
                <p className="mt-1 text-xs [overflow-wrap:anywhere]">
                  {t('rankingPage')}: <span className="font-mono">{sel.url}</span>
                </p>
              ) : null}
              <p className="text-xs text-ink-soft">
                {t('monthlySearches')}: {f.num(sel.volume)}
              </p>
            </>
          ) : null}
        </Card>
      </div>
    </>
  );
}

interface LocalRow {
  id: string;
  name: string;
  city: string | null;
  checks: { id: string; ok: boolean }[];
  score: number;
  nap: {
    consistent: boolean;
    fields: Record<string, boolean>;
    missingHours: string[];
    differences: { field: string; source: string; value: string }[];
  };
}

/** SEO › Local SEO: each place's listing basics, and whether name, address and phone read the same everywhere. */
export function LocalSeo() {
  const t = useTranslations('grw');
  const act = useAction();
  const [rows, setRows] = useState<LocalRow[] | null>(null);
  const [l, setL] = useState({ source: 'Google', name: '', address: '', phone: '', hours: '' });
  const [listings, setListings] = useState<
    { source: string; name: string; address: string; phone: string; hours?: string }[]
  >([]);
  const check = async (ls = listings) => {
    const r = await act.run<LocalRow[]>('/seo/local', { method: 'POST', body: { listings: ls } });
    if (r) setRows(r);
  };
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  useEffect(() => {
    let alive = true;
    api<LocalRow[]>('/seo/local', { method: 'POST', body: { listings: [] } }).then(
      (r) => alive && setRows(r),
      (e: ApiError) => alive && setLoadError(e),
    );
    return () => {
      alive = false;
    };
  }, []);
  const addListing = (e: React.FormEvent) => {
    e.preventDefault();
    const next = [...listings, { ...l, hours: l.hours || undefined }].slice(0, 10);
    setListings(next);
    setL({ source: '', name: '', address: '', phone: '', hours: '' });
    void check(next);
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Card>
        <CardTitle>{t('places')}</CardTitle>
        {!rows ? (
          loadError ? (
            <Failed error={loadError} />
          ) : (
            <Loading />
          )
        ) : rows.length ? (
          <ul className="mt-2 flex flex-col gap-3">
            {rows.map((r) => (
              <Card as="li" variant="item" key={r.id}>
                <div className="flex items-center justify-between">
                  <b>
                    {r.name} {r.city ? <span className="font-normal text-ink-soft">· {r.city}</span> : null}
                  </b>
                  <span className="tabular-nums">{r.score}/100</span>
                </div>
                <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
                  {r.checks.map((c) => (
                    <li key={c.id} className="flex items-center gap-1">
                      <Badge tone={c.ok ? 'ok' : 'warn'}>{c.ok ? t('pass') : t('missing')}</Badge>{' '}
                      {t(`local.${c.id}` as never)}
                    </li>
                  ))}
                </ul>
                {listings.length ? (
                  r.nap.consistent ? (
                    <Alert tone="ok" className="mt-2">
                      {t('napConsistent')}
                    </Alert>
                  ) : (
                    <Alert tone="warn" className="mt-2">
                      {t('napDiffers')}
                      <ul className="mt-1 list-disc pl-5 text-xs">
                        {r.nap.differences.map((d, i) => (
                          <li key={i}>
                            {d.source}: {t(`napField.${d.field}` as never)} “{d.value}”
                          </li>
                        ))}
                      </ul>
                    </Alert>
                  )
                ) : null}
              </Card>
            ))}
          </ul>
        ) : (
          <Empty>{t('noPlacesSeo')}</Empty>
        )}
      </Card>
      <Card>
        <CardTitle>{t('compareListings')}</CardTitle>
        <p className="text-xs text-ink-soft">{t('compareHelp')}</p>
        <form method="post" className="mt-2 flex flex-col gap-2" onSubmit={addListing}>
          <Field label={t('whereListed')} htmlFor="ls-src">
            <Input
              id="ls-src"
              value={l.source}
              onChange={(e) => setL({ ...l, source: e.target.value })}
              maxLength={60}
              required
            />
          </Field>
          <Field label={t('name')} htmlFor="ls-name">
            <Input
              id="ls-name"
              value={l.name}
              onChange={(e) => setL({ ...l, name: e.target.value })}
              maxLength={160}
              required
            />
          </Field>
          <Field label={t('address')} htmlFor="ls-addr">
            <Input
              id="ls-addr"
              value={l.address}
              onChange={(e) => setL({ ...l, address: e.target.value })}
              maxLength={300}
            />
          </Field>
          <Field label={t('phone')} htmlFor="ls-phone">
            <Input
              id="ls-phone"
              value={l.phone}
              onChange={(e) => setL({ ...l, phone: e.target.value })}
              maxLength={30}
            />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" disabled={act.busy || listings.length >= 10}>
              {t('addAndCompare')}
            </Button>
          </div>
        </form>
        {listings.length ? (
          <ul className="mt-2 text-xs text-ink-soft">
            {listings.map((x, i) => (
              <li key={i}>
                {x.source}: {x.name}
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}

interface Visibility {
  id: string;
  question: string;
  language: string;
  answer: string;
  brandPosition: number | null;
  competitors: { name: string; position: number | null }[];
  provider: string;
  checkedAt: string;
}

/** SEO › AI Search Visibility: ask an assistant what a customer would ask, and see whether the brand is named. */
export function AiSearchVisibility({ me }: { me: Me }) {
  return <WithSite me={me}>{(site) => <VisibilityBody site={site} me={me} />}</WithSite>;
}
function VisibilityBody({ site, me }: { site: Site; me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const res = useResource<Visibility[]>(`/seo/sites/${site.id}/ai-visibility`);
  const act = useAction();
  const [q, setQ] = useState('');
  const [language, setLanguage] = useState<'fr' | 'en' | 'pcm'>(site.language);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      await act.run(
        '/seo/ai-visibility',
        { method: 'POST', body: { siteId: site.id, question: q, language } },
        t('checkDone'),
      )
    ) {
      setQ('');
      void res.reload();
    }
  };
  const latest = res.data?.[0];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('askAssistant')}</CardTitle>
        {can(me.roles, 'ai:use') ? (
          <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void run(e)}>
            <Field label={t('customerQuestion')} htmlFor="av-q" hint={t('customerQuestionHint')}>
              <Input id="av-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} required />
            </Field>
            <Field label={t('language')} htmlFor="av-lang">
              <SelectField
                id="av-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'fr' | 'en' | 'pcm')}
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
                <option value="pcm">{t('lang.pcm')}</option>
              </SelectField>
            </Field>
            <div>
              <Button type="submit" disabled={act.busy}>
                {t('ask')}
              </Button>
            </div>
            <p className="text-xs text-ink-faint">{t('visibilityCost')}</p>
            <ActionResult error={act.error} />
          </form>
        ) : (
          <p className="text-sm text-ink-soft">{t('needsAi')}</p>
        )}
        {latest ? (
          <Card as="div" variant="item" className="mt-4">
            <p className="font-semibold">“{latest.question}”</p>
            <p className="mt-1 whitespace-pre-wrap text-ink-soft">{latest.answer}</p>
            <p className="mt-2">
              <b>{site.brand}</b>:{' '}
              {latest.brandPosition ? t('namedAt', { n: latest.brandPosition }) : t('notNamed')}
            </p>
            {latest.competitors.length ? (
              <ul className="mt-1 text-xs">
                {latest.competitors.map((c) => (
                  <li key={c.name}>
                    {c.name}: {c.position ? t('namedAt', { n: c.position }) : t('notNamed')}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ) : null}
      </Card>
      <Card>
        <CardTitle>{t('checks')}</CardTitle>
        {res.error ? (
          <Failed error={res.error} />
        ) : !res.data ? (
          <Loading as="table" />
        ) : res.data.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('question')}</TableHead>
                <TableHead>{site.brand}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.map((v) => (
                <TableRow key={v.id}>
                  <TableCell>{f.day(v.checkedAt)}</TableCell>
                  <TableCell>{v.question}</TableCell>
                  <TableCell>
                    {v.brandPosition ? (
                      <Badge tone="ok">{t('namedAt', { n: v.brandPosition })}</Badge>
                    ) : (
                      <Badge tone="warn">{t('notNamed')}</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noChecks')}</Empty>
        )}
      </Card>
    </div>
  );
}

interface Task {
  id: string;
  title: string;
  issueCode: string | null;
  url: string | null;
  status: 'open' | 'in_progress' | 'done' | 'dismissed';
  priority: 'high' | 'medium' | 'low';
  dueDate: string | null;
}

/** SEO › Recommendations & Tasks: every finding becomes a task with a priority and an owner. */
export function RecommendationsTasks({ me }: { me: Me }) {
  return <WithSite me={me}>{(site) => <TasksBody site={site} me={me} />}</WithSite>;
}
function TasksBody({ site, me }: { site: Site; me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const res = useResource<Task[]>(`/seo/sites/${site.id}/tasks`);
  const act = useAction();
  const manage = can(me.roles, 'seo:manage');
  const [show, setShow] = useState<'active' | 'all'>(
    useQueryValue<'active' | 'all'>('show', ['active', 'all'], 'active'),
  );
  const [n, setN] = useState({ title: '', url: '', priority: 'medium' as Task['priority'], dueDate: '' });
  const patch = async (id: string, body: object) => {
    if ((await act.run(`/seo/tasks/${id}`, { method: 'PATCH', body })) !== null) void res.reload();
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      await act.run(
        '/seo/tasks',
        {
          method: 'POST',
          body: {
            siteId: site.id,
            title: n.title,
            url: n.url || undefined,
            priority: n.priority,
            dueDate: n.dueDate || undefined,
          },
        },
        t('taskAdded'),
      )
    ) {
      setN({ title: '', url: '', priority: 'medium', dueDate: '' });
      void res.reload();
    }
  };
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="split" />;
  const rows = res.data.filter((x) => show === 'all' || x.status === 'open' || x.status === 'in_progress');
  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_1fr]">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{t('tasks')}</CardTitle>
          <div className="flex items-center gap-2">
            <Label htmlFor="tk-show">{t('show')}</Label>
            <SelectField
              id="tk-show"
              className="h-9 w-auto"
              value={show}
              onChange={(e) => setShow(e.target.value as 'active' | 'all')}
            >
              <option value="active">{t('activeTasks')}</option>
              <option value="all">{t('all')}</option>
            </SelectField>
          </div>
        </div>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('task')}</TableHead>
                <TableHead>{t('priority')}</TableHead>
                <TableHead>{t('due')}</TableHead>
                <TableHead>{t('statusLabel')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((x) => (
                <TableRow key={x.id}>
                  <TableCell>
                    {x.title}
                    {x.url ? (
                      <span className="block font-mono text-xs text-ink-soft [overflow-wrap:anywhere]">
                        {x.url}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge tone={x.priority === 'high' ? 'bad' : x.priority === 'medium' ? 'warn' : 'navy'}>
                      {t(`prio.${x.priority}` as never)}
                    </Badge>
                  </TableCell>
                  <TableCell>{x.dueDate ? f.day(x.dueDate) : '–'}</TableCell>
                  <TableCell>
                    <SelectField
                      aria-label={t('statusOf', { task: x.title.slice(0, 40) })}
                      className="h-8"
                      value={x.status}
                      disabled={!manage || act.busy}
                      onChange={(e) => void patch(x.id, { status: e.target.value })}
                    >
                      {(['open', 'in_progress', 'done', 'dismissed'] as const).map((s) => (
                        <option key={s} value={s}>
                          {t(`taskStatus.${s}` as never)}
                        </option>
                      ))}
                    </SelectField>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noTasks')}</Empty>
        )}
        <ActionResult error={act.error} />
      </Card>
      {manage ? (
        <Card>
          <CardTitle>{t('addTask')}</CardTitle>
          <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void add(e)}>
            <Field label={t('task')} htmlFor="tk-title">
              <Input
                id="tk-title"
                value={n.title}
                onChange={(e) => setN({ ...n, title: e.target.value })}
                maxLength={160}
                required
              />
            </Field>
            <Field label={t('page')} htmlFor="tk-url">
              <Input
                id="tk-url"
                value={n.url}
                onChange={(e) => setN({ ...n, url: e.target.value })}
                maxLength={300}
              />
            </Field>
            <Field label={t('priority')} htmlFor="tk-prio">
              <SelectField
                id="tk-prio"
                value={n.priority}
                onChange={(e) => setN({ ...n, priority: e.target.value as Task['priority'] })}
              >
                {(['high', 'medium', 'low'] as const).map((p) => (
                  <option key={p} value={p}>
                    {t(`prio.${p}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('due')} htmlFor="tk-due">
              <Input
                id="tk-due"
                type="date"
                value={n.dueDate}
                onChange={(e) => setN({ ...n, dueDate: e.target.value })}
              />
            </Field>
            <div className="flex justify-end">
              <Button type="submit" disabled={act.busy}>
                {t('add')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

interface Report {
  site: { url: string; brand: string; sample: boolean };
  month: string;
  score: { start: number | null; end: number | null; crawls: number };
  tasks: { done: number; open: number };
  keywords: { keyword: string; start: number | null; end: number | null; change: number | null }[];
  aiVisibility: { checks: number; named: number };
  generatedAt: string;
  dataSource: string;
}

/** SEO › SEO Reports: a month in one page, ready to print or save as PDF. */
export function SeoReports({ me }: { me: Me }) {
  return <WithSite me={me}>{(site) => <ReportBody site={site} />}</WithSite>;
}
function ReportBody({ site }: { site: Site }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const now = new Date();
  const [month, setMonth] = useState(
    `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
  );
  const res = useResource<Report>(`/seo/sites/${site.id}/report?month=${month}`);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Label htmlFor="rp-month">{t('month')}</Label>
        <Input
          id="rp-month"
          type="month"
          className="h-9 w-auto"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
        <Button variant="outline" onClick={() => window.print()}>
          {t('printOrPdf')}
        </Button>
      </div>
      {res.error ? (
        <Failed error={res.error} />
      ) : !res.data ? (
        <Loading as="dashboard" />
      ) : (
        <Card>
          <CardTitle>{t('reportTitle', { brand: res.data.site.brand, month: res.data.month })}</CardTitle>
          <p className="text-xs text-ink-soft">
            {res.data.site.url}
            {res.data.site.sample ? ` · ${t('sampleSite')}` : ''} ·{' '}
            {t('generated', { at: f.day(res.data.generatedAt) })}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi
              icon={Gauge}
              label={t('healthScore')}
              value={res.data.score.end === null ? '–' : `${res.data.score.end}/100`}
              note={res.data.score.start !== null ? t('fromScore', { n: res.data.score.start }) : undefined}
              href="/seo/site-audit"
            />
            <Kpi
              icon={FileSearch}
              label={t('auditsRun')}
              value={res.data.score.crawls}
              href="/seo/site-audit"
            />
            <Kpi
              icon={ListTodo}
              label={t('tasksDone')}
              value={res.data.tasks.done}
              note={t('stillOpen', { n: res.data.tasks.open })}
              href="/seo/recommendations-tasks?show=all"
            />
            <Kpi
              icon={Sparkles}
              label={t('aiNamed')}
              value={`${res.data.aiVisibility.named} / ${res.data.aiVisibility.checks}`}
              href="/seo/ai-search-visibility"
            />
          </div>
          <h4 className="mt-4 text-sm font-semibold">{t('keywordsThisMonth')}</h4>
          {res.data.keywords.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('keyword')}</TableHead>
                  <TableHead className="text-right">{t('start')}</TableHead>
                  <TableHead className="text-right">{t('end')}</TableHead>
                  <TableHead className="text-right">{t('change')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {res.data.keywords.map((k) => (
                  <TableRow key={k.keyword}>
                    <TableCell>{k.keyword}</TableCell>
                    <TableCell className="text-right tabular-nums">{k.start ?? '–'}</TableCell>
                    <TableCell className="text-right tabular-nums">{k.end ?? '–'}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {k.change ? (k.change > 0 ? `▲ ${k.change}` : `▼ ${Math.abs(k.change)}`) : '–'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Empty>{t('noTracked')}</Empty>
          )}
        </Card>
      )}
    </>
  );
}
