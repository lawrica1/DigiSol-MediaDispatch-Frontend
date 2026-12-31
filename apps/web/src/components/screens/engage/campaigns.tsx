'use client';
/** Campaigns (3.4): list, builder, content plan, A/B variants, Boost & Paid Ads, results; Dashboard › Campaign Pulse. */
import { Eye, Heart, Percent, Wallet } from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL, type PostSummary } from '@/lib/publishing';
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
import {
  ActionResult,
  addDays,
  BarList,
  isoDay,
  PLATFORMS,
  Progress,
  toMinor,
  useAction,
  useFmt,
  useSelected,
  type Totals,
} from './shared';

export interface Campaign {
  id: string;
  name: string;
  goal: string;
  status: string;
  startDate: string;
  endDate: string;
  budgetMinor: number | null;
  currency: string;
  description: string | null;
  offerCode: string | null;
  channels: string[];
  kpis: Partial<Record<'views' | 'engagements' | 'clicks' | 'posts', number>>;
  posts: number;
  published: number;
  spentMinor: number;
}
interface Kpi {
  key: string;
  target: number;
  actual: number;
  progress: number;
}
interface PlanPost {
  id: string;
  title: string;
  status: string;
  platforms: string[];
  versions: { id: string; platform: string; status: string; externalUrl: string | null }[];
  runAt: string | null;
}
interface Variant {
  id: string;
  name: string;
  masterPostId: string | null;
  isWinner: boolean;
  stats: { views: number; engagements: number; clicks: number; rate: number | null };
}
interface Boost {
  id: string;
  campaignId: string | null;
  postVersionId: string;
  objective: string;
  budgetMinor: number;
  currency: string;
  startAt: string;
  endAt: string;
  audience: { cities?: string[]; countries?: string[]; ageMin?: number; ageMax?: number };
  status: string;
  requestedBy: string;
  requestedByName: string | null;
  approvedByName: string | null;
  decisionNote: string | null;
  spendMinor: number;
  expectedMinor: number;
  results: { reach?: number; impressions?: number; engagements?: number };
  sandbox: boolean;
  error: { message?: string } | null;
}

const GOALS = ['awareness', 'traffic', 'leads', 'sales', 'engagement'] as const;
const STATUSES = ['planning', 'active', 'paused', 'completed', 'archived'] as const;
export const campaignTone = (s: string) =>
  s === 'active' ? 'ok' : s === 'paused' ? 'warn' : s === 'completed' ? 'info' : 'navy';
const boostTone = (s: string) =>
  ['running', 'approved', 'completed'].includes(s)
    ? 'ok'
    : ['rejected', 'failed', 'cancelled'].includes(s)
      ? 'bad'
      : s === 'pending_approval' || s === 'paused'
        ? 'warn'
        : 'navy';

/** The campaign the Campaigns tabs work on, chosen from the list. */
function useCampaign() {
  const [id, setId] = useSelected('campaign');
  const list = useResource<Campaign[]>('/campaigns');
  return { id, setId, list };
}

function CampaignPicker({ id, setId, list }: ReturnType<typeof useCampaign>) {
  const t = useTranslations('eng');
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex min-w-64 flex-col gap-1.5">
        <Label htmlFor="pick-campaign">{t('campaign')}</Label>
        <SelectField id="pick-campaign" value={id ?? ''} onChange={(e) => setId(e.target.value || null)}>
          <option value="">{t('chooseCampaign')}</option>
          {(list.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>
    </div>
  );
}

/** Campaigns › Campaign List */
export function CampaignList({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const [status, setStatus] = useState('');
  const { data, error, loading } = useResource<Campaign[]>(`/campaigns${status ? `?status=${status}` : ''}`);
  const [, setSel] = useSelected('campaign');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="c-status">{t('status')}</Label>
          <SelectField
            id="c-status"
            className="h-9 w-auto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">{t('all')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`cstatus.${s}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {can(me.roles, 'campaign:manage') ? (
          <Button asChild size="sm">
            <Link href="/campaigns/campaign-builder" onClick={() => setSel(null)}>
              {t('newCampaign')}
            </Link>
          </Button>
        ) : null}
      </div>
      {loading && !data ? (
        <Loading as="table" />
      ) : error ? (
        <Failed error={error} />
      ) : !data?.length ? (
        <Empty>{t('noCampaigns')}</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('name')}</TableHead>
              <TableHead>{t('goal')}</TableHead>
              <TableHead>{t('status')}</TableHead>
              <TableHead>{t('dates')}</TableHead>
              <TableHead className="text-right">{t('postsPublished')}</TableHead>
              <TableHead className="text-right">{t('budgetSpent')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link
                    className="font-semibold text-navy hover:underline"
                    href={`/campaigns/results?campaign=${c.id}`}
                    onClick={() => setSel(c.id)}
                  >
                    {c.name}
                  </Link>
                </TableCell>
                <TableCell>{t(`goals.${c.goal}` as never)}</TableCell>
                <TableCell>
                  <Badge tone={campaignTone(c.status)}>{t(`cstatus.${c.status}` as never)}</Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums text-xs">
                  {f.day(c.startDate)} – {f.day(c.endDate)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.posts} / {c.published}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs">
                  {f.money(c.budgetMinor, c.currency)} / {f.money(c.spentMinor, c.currency)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

/** Campaigns › Campaign Builder: create a campaign, or edit the chosen one. */
export function CampaignBuilder({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const sel = useCampaign();
  const current = sel.id ? (sel.list.data ?? []).find((c) => c.id === sel.id) : undefined;
  const allowed = can(me.roles, 'campaign:manage');
  const a = useAction();
  const blank = {
    name: '',
    goal: 'awareness',
    startDate: isoDay(addDays(new Date(), 1)),
    endDate: isoDay(addDays(new Date(), 30)),
    budget: '',
    currency: 'XAF',
    description: '',
    offerCode: '',
    channels: [] as string[],
    views: '',
    engagements: '',
    clicks: '',
    posts: '',
    status: 'planning',
  };
  const fromCampaign = (c: Campaign | undefined): typeof blank =>
    c
      ? {
          name: c.name,
          goal: c.goal,
          startDate: c.startDate,
          endDate: c.endDate,
          budget:
            c.budgetMinor == null ? '' : String(c.currency === 'XAF' ? c.budgetMinor : c.budgetMinor / 100),
          currency: c.currency,
          description: c.description ?? '',
          offerCode: c.offerCode ?? '',
          channels: c.channels,
          views: String(c.kpis.views ?? ''),
          engagements: String(c.kpis.engagements ?? ''),
          clicks: String(c.kpis.clicks ?? ''),
          posts: String(c.kpis.posts ?? ''),
          status: c.status,
        }
      : blank;
  const [v, setV] = useState(() => fromCampaign(current));
  // Reload the form when another campaign is chosen (state adjusted during render, not in an effect).
  const [shownId, setShownId] = useState(current?.id);
  if (shownId !== current?.id) {
    setShownId(current?.id);
    setV(fromCampaign(current));
  }
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));
  const fe = (k: string) =>
    a.error?.fields?.[k]
      ? t.has(`reason.${a.error.fields[k]}` as never)
        ? t(`reason.${a.error.fields[k]}` as never)
        : a.error.fields[k]
      : undefined;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const kpis = Object.fromEntries(
      (['views', 'engagements', 'clicks', 'posts'] as const)
        .filter((k) => v[k] !== '')
        .map((k) => [k, Number(v[k])]),
    );
    const body = {
      name: v.name.trim(),
      goal: v.goal,
      startDate: v.startDate,
      endDate: v.endDate,
      ...(v.budget !== '' ? { budgetMinor: toMinor(v.budget, v.currency) } : {}),
      currency: v.currency,
      ...(v.description ? { description: v.description } : {}),
      ...(v.offerCode ? { offerCode: v.offerCode } : {}),
      channels: v.channels,
      kpis,
      ...(current ? { status: v.status } : {}),
    };
    const r = await a.run<Campaign>(
      current ? `/campaigns/${current.id}` : '/campaigns',
      { method: current ? 'PATCH' : 'POST', body },
      current ? t('campaignSaved', { name: body.name }) : t('campaignCreated', { name: body.name }),
    );
    if (r) {
      sel.setId(r.id);
      await sel.list.reload();
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <CampaignPicker {...sel} />
        {current ? (
          <Button variant="outline" size="sm" onClick={() => sel.setId(null)}>
            {t('newCampaign')}
          </Button>
        ) : null}
      </div>
      {!allowed ? <p className="text-sm text-ink-soft">{t('readOnly')}</p> : null}
      <Card>
        <CardTitle>{current ? t('editCampaign') : t('newCampaign')}</CardTitle>
        <form method="post" className="mt-3 grid gap-3 md:grid-cols-2" onSubmit={save}>
          <fieldset disabled={!allowed || a.busy} className="contents">
            <Field label={t('name')} htmlFor="cb-name" error={fe('name')}>
              <Input id="cb-name" required maxLength={120} value={v.name} onChange={set('name')} />
            </Field>
            <Field label={t('goal')} htmlFor="cb-goal">
              <SelectField id="cb-goal" value={v.goal} onChange={set('goal')}>
                {GOALS.map((g) => (
                  <option key={g} value={g}>
                    {t(`goals.${g}`)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('startDate')} htmlFor="cb-start" error={fe('startDate')}>
              <Input id="cb-start" type="date" required value={v.startDate} onChange={set('startDate')} />
            </Field>
            <Field label={t('endDate')} htmlFor="cb-end" error={fe('endDate')}>
              <Input id="cb-end" type="date" required value={v.endDate} onChange={set('endDate')} />
            </Field>
            <Field label={t('budget')} htmlFor="cb-budget" hint={t('budgetHint')} error={fe('budgetMinor')}>
              <div className="flex gap-2">
                <Input id="cb-budget" inputMode="decimal" value={v.budget} onChange={set('budget')} />
                <SelectField
                  aria-label={t('currency')}
                  className="w-28"
                  value={v.currency}
                  onChange={set('currency')}
                >
                  {['XAF', 'USD', 'EUR'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </SelectField>
              </div>
            </Field>
            {current ? (
              <Field label={t('status')} htmlFor="cb-status" error={fe('status')}>
                <SelectField id="cb-status" value={v.status} onChange={set('status')}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`cstatus.${s}`)}
                    </option>
                  ))}
                </SelectField>
              </Field>
            ) : (
              <Field label={t('offerCode')} htmlFor="cb-offer" hint={t('offerCodeHint')}>
                <Input id="cb-offer" maxLength={40} value={v.offerCode} onChange={set('offerCode')} />
              </Field>
            )}
            <div className="md:col-span-2">
              <Field label={t('description')} htmlFor="cb-desc">
                <Textarea
                  id="cb-desc"
                  rows={3}
                  maxLength={2000}
                  value={v.description}
                  onChange={set('description')}
                />
              </Field>
            </div>
            <fieldset className="md:col-span-2">
              <legend className="text-[13px] font-semibold text-ink-soft">{t('channelsPlanned')}</legend>
              <div className="mt-1 flex flex-wrap gap-3">
                {PLATFORMS.map((p) => (
                  <label key={p} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={v.channels.includes(p)}
                      onCheckedChange={(checked) =>
                        setV((s) => ({
                          ...s,
                          channels: checked === true ? [...s.channels, p] : s.channels.filter((x) => x !== p),
                        }))
                      }
                    />
                    {PLATFORM_LABEL[p]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="grid gap-3 md:col-span-2 md:grid-cols-4">
              <legend className="mb-1 text-[13px] font-semibold text-ink-soft">{t('targets')}</legend>
              {(['views', 'engagements', 'clicks', 'posts'] as const).map((k) => (
                <Field key={k} label={t(`metric.${k}`)} htmlFor={`cb-k-${k}`}>
                  <Input id={`cb-k-${k}`} type="number" min={0} value={v[k]} onChange={set(k)} />
                </Field>
              ))}
            </fieldset>
            <div className="flex items-center gap-2 md:col-span-2">
              <Button type="submit">{current ? t('save') : t('create')}</Button>
            </div>
          </fieldset>
        </form>
        <div className="mt-3">
          <ActionResult error={a.error} />
        </div>
      </Card>
    </div>
  );
}

/** Campaigns › Content Plan: the posts that belong to the campaign. */
export function ContentPlan({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tp = useTranslations('pub');
  const f = useFmt();
  const sel = useCampaign();
  const plan = useResource<PlanPost[]>(sel.id ? `/campaigns/${sel.id}/plan` : null);
  const posts = useResource<PostSummary[]>(sel.id ? '/posts?limit=100' : null);
  const [add, setAdd] = useState('');
  const a = useAction();
  const allowed = can(me.roles, 'campaign:manage');
  const inPlan = new Set((plan.data ?? []).map((p) => p.id));
  const change = async (body: { add?: string[]; remove?: string[] }, msg: string) => {
    if (await a.run(`/campaigns/${sel.id}/plan`, { method: 'PUT', body }, msg)) {
      setAdd('');
      await plan.reload();
      await sel.list.reload();
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <CampaignPicker {...sel} />
      {!sel.id ? (
        <Empty>{t('pickCampaignFirst')}</Empty>
      ) : plan.error ? (
        <Failed error={plan.error} />
      ) : !plan.data ? (
        <Loading />
      ) : (
        <>
          {allowed ? (
            <form
              method="post"
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (add) void change({ add: [add] }, t('postAdded'));
              }}
            >
              <div className="flex min-w-72 flex-col gap-1.5">
                <Label htmlFor="plan-add">{t('addExistingPost')}</Label>
                <SelectField id="plan-add" value={add} onChange={(e) => setAdd(e.target.value)}>
                  <option value="">{t('choosePost')}</option>
                  {(posts.data ?? [])
                    .filter((p) => !inPlan.has(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title ?? p.excerpt}
                      </option>
                    ))}
                </SelectField>
              </div>
              <Button className="ml-auto" type="submit" size="sm" disabled={!add || a.busy}>
                {t('add')}
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/compose/master-post">{t('writeNewPost')}</Link>
              </Button>
            </form>
          ) : null}
          <ActionResult error={a.error} />
          {!plan.data.length ? (
            <Empty>{t('noPlanPosts')}</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('post')}</TableHead>
                  <TableHead>{t('status')}</TableHead>
                  <TableHead>{t('channels')}</TableHead>
                  <TableHead>{t('when')}</TableHead>
                  {allowed ? <TableHead>{t('actions')}</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {plan.data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link className="hover:underline" href={`/compose/schedule-publish?post=${p.id}`}>
                        {p.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge>{tp(`status.${p.status}` as never)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {p.platforms.map((x) => PLATFORM_LABEL[x] ?? x).join(', ')}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">{p.runAt ? f.day(p.runAt) : '–'}</TableCell>
                    {allowed ? (
                      <TableCell>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={a.busy}
                          onClick={() => void change({ remove: [p.id] }, t('postRemoved'))}
                        >
                          {t('removeFromCampaign')}
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}

/** Campaigns › A/B Variants: up to five versions of one message, compared on engagement rate. */
export function AbVariants({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const sel = useCampaign();
  const vs = useResource<Variant[]>(sel.id ? `/campaigns/${sel.id}/variants` : null);
  const plan = useResource<PlanPost[]>(sel.id ? `/campaigns/${sel.id}/plan` : null);
  const [name, setName] = useState('');
  const [post, setPost] = useState('');
  const a = useAction();
  const allowed = can(me.roles, 'campaign:manage');
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      await a.run(
        `/campaigns/${sel.id}/variants`,
        { method: 'POST', body: { name, ...(post ? { masterPostId: post } : {}) } },
        t('variantAdded'),
      )
    ) {
      setName('');
      setPost('');
      await vs.reload();
    }
  };
  const winner = async (id: string, force = false) => {
    if (
      await a.run(
        `/campaigns/${sel.id}/variants/${id}/winner`,
        { method: 'POST', body: { force } },
        t('winnerChosen'),
      )
    )
      await vs.reload();
  };
  const best = Math.max(0, ...(vs.data ?? []).map((v) => v.stats.rate ?? 0));
  return (
    <div className="flex flex-col gap-3">
      <CampaignPicker {...sel} />
      {!sel.id ? (
        <Empty>{t('pickCampaignFirst')}</Empty>
      ) : vs.error ? (
        <Failed error={vs.error} />
      ) : !vs.data ? (
        <Loading />
      ) : (
        <>
          <p className="text-sm text-ink-soft">{t('variantsIntro')}</p>
          {allowed && vs.data.length < 5 ? (
            <form method="post" className="flex flex-wrap items-end gap-2" onSubmit={create}>
              <Field label={t('variantName')} htmlFor="v-name">
                <Input
                  id="v-name"
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <div className="flex min-w-64 flex-col gap-1.5">
                <Label htmlFor="v-post">{t('post')}</Label>
                <SelectField id="v-post" value={post} onChange={(e) => setPost(e.target.value)}>
                  <option value="">{t('noPostYet')}</option>
                  {(plan.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button className="ml-auto" type="submit" size="sm" disabled={a.busy}>
                {t('addVariant')}
              </Button>
            </form>
          ) : null}
          <ActionResult error={a.error} />
          {a.error?.fields?.variant === 'not_enough_views' && allowed ? (
            <p className="text-sm text-ink-soft">{t('forceWinnerHint')}</p>
          ) : null}
          {!vs.data.length ? (
            <Empty>{t('noVariants')}</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('variant')}</TableHead>
                  <TableHead className="text-right">{t('metric.views')}</TableHead>
                  <TableHead className="text-right">{t('metric.engagements')}</TableHead>
                  <TableHead className="text-right">{t('metric.clicks')}</TableHead>
                  <TableHead className="text-right">{t('engagementRate')}</TableHead>
                  {allowed ? <TableHead>{t('actions')}</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {vs.data.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      {v.name} {v.isWinner ? <Badge tone="ok">{t('winner')}</Badge> : null}
                      {!v.isWinner && v.stats.rate !== null && v.stats.rate === best && best > 0 ? (
                        <Badge tone="info">{t('leading')}</Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(v.stats.views)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(v.stats.engagements)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(v.stats.clicks)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.pct(v.stats.rate)}</TableCell>
                    {allowed ? (
                      <TableCell className="flex gap-1">
                        {!v.isWinner ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={a.busy}
                              onClick={() => void winner(v.id)}
                            >
                              {t('chooseWinner')}
                            </Button>
                            {a.error?.fields?.variant === 'not_enough_views' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={a.busy}
                                onClick={() => void winner(v.id, true)}
                              >
                                {t('chooseAnyway')}
                              </Button>
                            ) : null}
                          </>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}

/** Campaigns › Boost & Paid Ads: Meta boosts with two-person approval; this version runs in sandbox only. */
export function BoostPaidAds({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const sel = useCampaign();
  const boosts = useResource<Boost[]>(`/boosts${sel.id ? `?campaignId=${sel.id}` : ''}`);
  const plan = useResource<PlanPost[]>(sel.id ? `/campaigns/${sel.id}/plan` : null);
  const a = useAction();
  const canRequest = can(me.roles, 'boost:request');
  const canApprove = can(me.roles, 'boost:approve');
  const [note, setNote] = useState<Record<string, string>>({});
  const published = (plan.data ?? []).flatMap((p) =>
    p.versions
      .filter((v) => v.status === 'published' && (v.platform === 'facebook' || v.platform === 'instagram'))
      .map((v) => ({ id: v.id, label: `${p.title} · ${PLATFORM_LABEL[v.platform]}` })),
  );
  const [v, setV] = useState({
    postVersionId: '',
    objective: 'engagement',
    budget: '20000',
    startAt: isoDay(addDays(new Date(), 1)),
    endAt: isoDay(addDays(new Date(), 8)),
    cities: 'Buea, Limbe, Douala',
    ageMin: '18',
    ageMax: '55',
  });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }));
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      postVersionId: v.postVersionId,
      ...(sel.id ? { campaignId: sel.id } : {}),
      objective: v.objective,
      budgetMinor: toMinor(v.budget),
      currency: 'XAF',
      startAt: new Date(`${v.startAt}T00:00:00Z`).toISOString(),
      endAt: new Date(`${v.endAt}T00:00:00Z`).toISOString(),
      audience: {
        countries: ['CM'],
        cities: v.cities
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        ageMin: Number(v.ageMin),
        ageMax: Number(v.ageMax),
      },
    };
    if (await a.run('/boosts', { method: 'POST', body }, t('boostDrafted'))) await boosts.reload();
  };
  const act = async (b: Boost, action: string) => {
    if (
      await a.run(
        `/boosts/${b.id}/${action}`,
        { method: 'POST', body: note[b.id] ? { note: note[b.id] } : {} },
        t(`boostDone.${action}` as never),
      )
    )
      await boosts.reload();
  };
  return (
    <div className="flex flex-col gap-3">
      <CampaignPicker {...sel} />
      <div className="rounded-md border-l-4 border-warn bg-warn-soft px-3 py-2 text-sm">
        <b>{t('boostSandboxTitle')}</b> {t('boostSandboxBody')}
      </div>
      <p className="text-sm text-ink-soft">{t('twoPersonRule')}</p>
      {canRequest && sel.id ? (
        <Card>
          <CardTitle>{t('newBoost')}</CardTitle>
          {!published.length ? (
            <p className="mt-2 text-sm text-ink-soft">{t('noBoostablePosts')}</p>
          ) : (
            <form method="post" className="mt-3 grid gap-3 md:grid-cols-3" onSubmit={create}>
              <Field label={t('publishedPost')} htmlFor="b-post">
                <SelectField id="b-post" required value={v.postVersionId} onChange={set('postVersionId')}>
                  <option value="">{t('choosePost')}</option>
                  {published.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('objective')} htmlFor="b-obj">
                <SelectField id="b-obj" value={v.objective} onChange={set('objective')}>
                  {['awareness', 'engagement', 'traffic', 'leads', 'messages'].map((o) => (
                    <option key={o} value={o}>
                      {t(`objectives.${o}` as never)}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('budgetXaf')} htmlFor="b-budget" hint={t('boostMinHint')}>
                <Input id="b-budget" inputMode="numeric" required value={v.budget} onChange={set('budget')} />
              </Field>
              <Field label={t('startDate')} htmlFor="b-start">
                <Input id="b-start" type="date" required value={v.startAt} onChange={set('startAt')} />
              </Field>
              <Field label={t('endDate')} htmlFor="b-end">
                <Input id="b-end" type="date" required value={v.endAt} onChange={set('endAt')} />
              </Field>
              <Field label={t('cities')} htmlFor="b-cities" hint={t('citiesHint')}>
                <Input id="b-cities" value={v.cities} onChange={set('cities')} />
              </Field>
              <Field label={t('ageMin')} htmlFor="b-amin">
                <Input
                  id="b-amin"
                  type="number"
                  min={13}
                  max={65}
                  value={v.ageMin}
                  onChange={set('ageMin')}
                />
              </Field>
              <Field label={t('ageMax')} htmlFor="b-amax">
                <Input
                  id="b-amax"
                  type="number"
                  min={13}
                  max={65}
                  value={v.ageMax}
                  onChange={set('ageMax')}
                />
              </Field>
              <div className="flex items-end">
                <Button type="submit" disabled={a.busy}>
                  {t('saveDraft')}
                </Button>
              </div>
            </form>
          )}
        </Card>
      ) : null}
      <ActionResult error={a.error} />
      {boosts.error ? (
        <Failed error={boosts.error} />
      ) : !boosts.data ? (
        <Loading as="table" />
      ) : !boosts.data.length ? (
        <Empty>{t('noBoosts')}</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('objective')}</TableHead>
              <TableHead>{t('status')}</TableHead>
              <TableHead>{t('dates')}</TableHead>
              <TableHead className="text-right">{t('budgetSpent')}</TableHead>
              <TableHead>{t('people')}</TableHead>
              <TableHead className="text-right">{t('reach')}</TableHead>
              <TableHead>{t('actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {boosts.data.map((b) => {
              const mine = b.requestedBy === me.id;
              const actions: string[] = [];
              if (b.status === 'draft' && (mine || canRequest)) actions.push('submit', 'cancel');
              if (b.status === 'pending_approval' && canApprove && !mine) actions.push('approve', 'reject');
              if (b.status === 'pending_approval' && mine) actions.push('cancel');
              if (b.status === 'running' && canApprove) actions.push('pause');
              if (b.status === 'paused' && canApprove) actions.push('resume', 'cancel');
              return (
                <TableRow key={b.id}>
                  <TableCell>
                    {t(`objectives.${b.objective}` as never)}{' '}
                    {b.sandbox ? <Badge tone="info">{t('sandbox')}</Badge> : null}
                    {b.error?.message ? <p className="text-xs text-bad">{b.error.message}</p> : null}
                  </TableCell>
                  <TableCell>
                    <Badge tone={boostTone(b.status)}>{t(`bstatus.${b.status}` as never)}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-xs">
                    {f.day(b.startAt)} – {f.day(b.endAt)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-xs">
                    {f.money(b.budgetMinor, b.currency)} / {f.money(b.spendMinor, b.currency)}
                  </TableCell>
                  <TableCell className="text-xs">
                    {t('requestedBy', { name: b.requestedByName ?? '–' })}
                    {b.approvedByName ? <br /> : null}
                    {b.approvedByName ? t('approvedBy', { name: b.approvedByName }) : null}
                    {b.decisionNote ? <p className="italic text-ink-soft">“{b.decisionNote}”</p> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.results.reach ? f.num(b.results.reach) : '–'}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      {actions.includes('reject') ? (
                        <Input
                          aria-label={t('decisionNote')}
                          placeholder={t('decisionNote')}
                          className="h-8 w-40"
                          value={note[b.id] ?? ''}
                          onChange={(e) => setNote((n) => ({ ...n, [b.id]: e.target.value }))}
                        />
                      ) : null}
                      {actions.map((x) => (
                        <Button
                          key={x}
                          size="sm"
                          variant={x === 'approve' || x === 'submit' ? 'default' : 'outline'}
                          disabled={a.busy}
                          onClick={() => void act(b, x)}
                        >
                          {t(`boostAction.${x}` as never)}
                        </Button>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

interface Results {
  campaign: Campaign;
  window: { from: string; to: string; days: number };
  totals: Totals;
  kpis: Kpi[];
  byPlatform: { platform: string; totals: Totals }[];
  posts: {
    postVersionId: string;
    postId: string;
    title: string;
    platform: string;
    publishedAt: string;
    views: number;
    engagements: number;
    clicks: number;
    rate: number | null;
    url: string | null;
  }[];
  budget: { budgetMinor: number | null; spentMinor: number; currency: string };
}

/** Campaigns › Results: progress against the targets, by platform and by post. */
export function CampaignResults() {
  const t = useTranslations('eng');
  const f = useFmt();
  const sel = useCampaign();
  const r = useResource<Results>(sel.id ? `/campaigns/${sel.id}/results` : null);
  const d = r.data;
  const [sort, setSort] = useState<'views' | 'engagements' | 'rate' | null>(null);
  const posts = sort ? [...(d?.posts ?? [])].sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1)) : d?.posts;
  return (
    <div className="flex flex-col gap-3">
      <CampaignPicker {...sel} />
      {!sel.id ? (
        <Empty>{t('pickCampaignFirst')}</Empty>
      ) : r.error ? (
        <Failed error={r.error} />
      ) : !d ? (
        <Loading as="dashboard" />
      ) : (
        <>
          <p className="tabular-nums text-xs text-ink-faint">
            {t('window', { from: f.day(d.window.from), to: f.day(d.window.to), days: d.window.days })}
          </p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi
              icon={Eye}
              label={t('metric.views')}
              value={d.totals.views}
              onClick={d.posts.length ? () => setSort(sort === 'views' ? null : 'views') : undefined}
              active={sort === 'views'}
              target="campaign-posts"
            />
            <Kpi
              icon={Heart}
              label={t('metric.engagements')}
              value={d.totals.engagements}
              onClick={
                d.posts.length ? () => setSort(sort === 'engagements' ? null : 'engagements') : undefined
              }
              active={sort === 'engagements'}
              target="campaign-posts"
            />
            <Kpi
              icon={Percent}
              label={t('engagementRate')}
              value={f.pct(d.totals.engagementRate)}
              onClick={d.posts.length ? () => setSort(sort === 'rate' ? null : 'rate') : undefined}
              active={sort === 'rate'}
              target="campaign-posts"
            />
            <Kpi
              icon={Wallet}
              label={t('budgetSpent')}
              value={d.budget.spentMinor / (d.budget.currency === 'XAF' ? 1 : 100)}
              unit={d.budget.currency}
              href="/campaigns/boost-paid-ads"
              note={
                d.budget.budgetMinor != null
                  ? t('ofBudget', {
                      budget: f.short(d.budget.budgetMinor / (d.budget.currency === 'XAF' ? 1 : 100)),
                    })
                  : undefined
              }
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardTitle>{t('targets')}</CardTitle>
              {!d.kpis.length ? (
                <p className="mt-2 text-sm text-ink-soft">{t('noTargets')}</p>
              ) : (
                <ul className="mt-2 flex flex-col gap-3">
                  {d.kpis.map((k) => (
                    <li key={k.key} className="text-sm">
                      <span className="flex justify-between">
                        <span>{t(`metric.${k.key}` as never)}</span>
                        <span className="tabular-nums text-xs text-ink-soft">
                          {f.num(k.actual)} / {f.num(k.target)}
                        </span>
                      </span>
                      <Progress value={k.progress} label={t(`metric.${k.key}` as never)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardTitle>{t('viewsByPlatform')}</CardTitle>
              {d.byPlatform.length ? (
                <BarList
                  label={t('viewsByPlatform')}
                  rows={d.byPlatform.map((p) => ({
                    name: PLATFORM_LABEL[p.platform] ?? p.platform,
                    value: p.totals.views,
                    note: f.pct(p.totals.engagementRate),
                  }))}
                />
              ) : (
                <p className="mt-2 text-sm text-ink-soft">{t('noDataYet')}</p>
              )}
            </Card>
          </div>
          {posts?.length ? (
            <Table id="campaign-posts">
              <TableHeader>
                <TableRow>
                  <TableHead>{t('post')}</TableHead>
                  <TableHead>{t('platform')}</TableHead>
                  <TableHead>{t('published')}</TableHead>
                  <TableHead className="text-right">{t('metric.views')}</TableHead>
                  <TableHead className="text-right">{t('metric.engagements')}</TableHead>
                  <TableHead className="text-right">{t('engagementRate')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {posts.map((p) => (
                  <TableRow key={p.postVersionId}>
                    <TableCell>
                      {p.url ? (
                        <a className="hover:underline" href={p.url} target="_blank" rel="noreferrer">
                          {p.title}
                        </a>
                      ) : (
                        p.title
                      )}
                    </TableCell>
                    <TableCell>{PLATFORM_LABEL[p.platform] ?? p.platform}</TableCell>
                    <TableCell className="tabular-nums text-xs">{f.day(p.publishedAt)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(p.views)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.num(p.engagements)}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.pct(p.rate)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </>
      )}
    </div>
  );
}

interface Pulse {
  active: number;
  campaigns: {
    id: string;
    name: string;
    goal: string;
    startDate: string;
    endDate: string;
    timeElapsed: number;
    posts: number;
    published: number;
    views: number;
    engagements: number;
    engagementRate: number | null;
    kpis: Kpi[];
    budgetMinor: number | null;
    spentMinor: number;
    currency: string;
    boostsWaiting: number;
    nextPostAt: string | null;
    behind: boolean;
  }[];
}

/** Dashboard › Campaign Pulse: every running campaign at a glance, with the ones falling behind flagged. */
export function CampaignPulse() {
  const t = useTranslations('eng');
  const f = useFmt();
  const { data, error, loading } = useResource<Pulse>('/campaigns/pulse');
  const [, setSel] = useSelected('campaign');
  if (loading && !data) return <Loading as="cards" />;
  if (error) return <Failed error={error} />;
  if (!data?.campaigns.length) return <Empty>{t('noActiveCampaigns')}</Empty>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {data.campaigns.map((c) => (
        <Card key={c.id}>
          <div className="flex items-start justify-between gap-2">
            <CardTitle>
              <Link
                className="hover:underline"
                href={`/campaigns/results?campaign=${c.id}`}
                onClick={() => setSel(c.id)}
              >
                {c.name}
              </Link>
            </CardTitle>
            {c.behind ? <Badge tone="warn">{t('behind')}</Badge> : <Badge tone="ok">{t('onTrack')}</Badge>}
          </div>
          <p className="tabular-nums text-xs text-ink-faint">
            {f.day(c.startDate)} – {f.day(c.endDate)}
          </p>
          <div className="mt-2">
            <p className="text-xs text-ink-soft">{t('timeElapsed')}</p>
            <Progress value={c.timeElapsed} label={t('timeElapsed')} />
          </div>
          <ul className="mt-2 flex flex-col gap-2">
            {c.kpis.map((k) => (
              <li key={k.key} className="text-xs">
                <span className="flex justify-between text-ink-soft">
                  <span>{t(`metric.${k.key}` as never)}</span>
                  <span className="tabular-nums">
                    {f.num(k.actual)} / {f.num(k.target)}
                  </span>
                </span>
                <Progress value={k.progress} label={t(`metric.${k.key}` as never)} />
              </li>
            ))}
          </ul>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <dt className="text-ink-soft">{t('postsPublished')}</dt>
            <dd className="text-right tabular-nums">
              {c.posts} / {c.published}
            </dd>
            <dt className="text-ink-soft">{t('engagementRate')}</dt>
            <dd className="text-right tabular-nums">{f.pct(c.engagementRate)}</dd>
            <dt className="text-ink-soft">{t('budgetSpent')}</dt>
            <dd className="text-right tabular-nums">
              {f.money(c.spentMinor, c.currency)}
              {c.budgetMinor != null ? ` / ${f.money(c.budgetMinor, c.currency)}` : ''}
            </dd>
            <dt className="text-ink-soft">{t('nextPost')}</dt>
            <dd className="text-right tabular-nums">{c.nextPostAt ? f.day(c.nextPostAt) : '–'}</dd>
          </dl>
          {c.boostsWaiting ? (
            <p className="mt-2 text-xs">
              <Link
                className="text-info hover:underline"
                href={`/campaigns/boost-paid-ads?campaign=${c.id}`}
                onClick={() => setSel(c.id)}
              >
                {t('boostsWaiting', { n: c.boostsWaiting })}
              </Link>
            </p>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
