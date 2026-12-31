'use client';
import { OctagonAlert, Contrast, Frame, LayoutTemplate } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  downloadPanel,
  estimate,
  renderChecks,
  type AuditResult,
  type Format,
  type Master,
} from '@md/creative-library/shared';
import { applyDocument } from '@md/creative-library/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import {
  isMessagingFormat,
  LANG_LABEL,
  xaf,
  type Check,
  type JobStart,
  type Lang,
  type PresetId,
  type RenderSummary,
} from '@/lib/studio';
import type { Me } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { usePhotoUrls } from '@/components/studio/data';
import { loadRenderer } from '@/components/studio/frame-view';
import { RenderResult, useRenderJob } from '@/components/studio/render-job';
import { useDesign } from '@/components/studio/use-design';
import { allowed, CheckList, Chips, NeedDesign, Notice, useRun } from '@/components/studio/ui';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';

// ── Brand Check ──────────────────────────────────────────────────────────────────────────────────────────────────
interface CheckOut {
  checks: Check[];
  byLang: { lang: string; checks: Check[] }[];
  blocked: boolean;
  logoUrl: string | null;
}

/**
 * Renders every frame of a format offscreen with the audited renderer and runs the in-page audit (contrast, minimum
 * size, safe zone, Signal Arc, overflow). The export worker runs the same audit again on the files it makes.
 */
async function auditFrames(p: {
  master: Master;
  format: Format;
  lang: string;
  variant: string;
  photos: Record<string, string>;
  logoUrl: string | null;
}): Promise<AuditResult[]> {
  const mod = await loadRenderer();
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none';
  document.body.appendChild(host);
  try {
    const out: AuditResult[] = [];
    for (let i = 0; i < p.format.frames.length; i++) {
      const r = mod.renderFrame(host, { ...p, frame: i, overlay: null, audit: true });
      if (r.audit) out.push(r.audit);
    }
    return out;
  } finally {
    host.remove();
  }
}

export function BrandCheck({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const d = useDesign();
  const photos = usePhotoUrls(d.doc?.photos ?? {});
  const [data, setData] = useState<CheckOut | null>(null);
  const [audit, setAudit] = useState<{ checks: Check[]; frames: number; min: number } | null>(null);
  const r = useRun();
  const langs = useMemo(() => d.template?.master.langs ?? [], [d.template]);
  const run = useCallback(async () => {
    if (!d.id || !d.doc || !d.template || !d.view) return;
    await d.flush();
    const out = await api<CheckOut>(`/studio/designs/${d.id}/check`, { method: 'POST', body: { langs } });
    setData(out);
    const frames: AuditResult[] = [];
    for (const lang of langs) {
      const doc = { ...d.doc, lang };
      frames.push(
        ...(await auditFrames({
          master: applyDocument(d.template.master, doc),
          format: d.view.format,
          lang,
          variant: d.doc.variant,
          photos: photos.map,
          logoUrl: out.logoUrl,
        })),
      );
    }
    const rc = renderChecks(frames).map((c) => ({
      rule: c.rule,
      status: c.status,
      detail: c.detail as unknown as { en: string; fr: string },
      blocks: c.blocks,
    }));
    const min = frames.filter((f) => f.texts).reduce((m, f) => Math.min(m, f.min_ratio), 99);
    setAudit({ checks: rc, frames: frames.length, min });
  }, [d, langs, photos.map]);
  // Run once the design, its template and its photo links are ready.
  const readyKey =
    d.doc && d.template && d.view ? `${d.id}:${d.design?.version}:${Object.keys(photos.map).length}` : null;
  useEffect(() => {
    if (readyKey) void r.run(run);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run when the saved design or its photos change
  }, [readyKey]);
  if (!d.ready) return <Loading as="dashboard" />;
  if (!d.id) return <NeedDesign />;
  if (d.error) return <Failed error={d.error} />;
  if (d.loading || !d.template || !d.view || !d.design) return <Loading as="dashboard" />;
  const all = [
    ...(data?.byLang.flatMap((b) => b.checks.map((c) => ({ ...c, lang: b.lang }))) ?? []),
    ...(audit?.checks ?? []),
  ];
  const blocking = all.filter((c) => c.blocks);
  const unique = dedupe(all);
  const m = d.template.master;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={OctagonAlert}
          label={t('blockingItems')}
          value={data ? String(dedupe(blocking).length) : '…'}
          note={blocking.length ? t('mustFix') : t('readyToExport')}
          href="#brand-checks"
        />
        <Kpi
          icon={Contrast}
          label={t('lowestContrast')}
          value={audit && audit.min < 99 ? `${audit.min.toFixed(2)} : 1` : '…'}
          note={t('aaTarget')}
          href="#brand-checks"
        />
        <Kpi
          icon={Frame}
          label={t('framesChecked')}
          value={audit ? String(audit.frames) : '…'}
          note={langs.map((l) => l.toUpperCase()).join(' · ')}
          href="/studio/canvas-editor?from=/studio/brand-check"
        />
        <Kpi
          icon={LayoutTemplate}
          label={t('templateAudit')}
          value={t('nFails', { n: m.fails })}
          note={t('nRenders', { n: m.renders })}
          href={`/studio/template-detail?template=${m.id}`}
        />
      </div>
      <Notice msg={r.msg} />
      <Card id="brand-checks">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('checksFor', { id: m.id, format: d.view.format.id })}</CardTitle>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={r.busy}
              onClick={() => void r.run(run, t('checkedAgain'))}
            >
              {r.busy ? t('checking') : t('runAgain')}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/studio/canvas-editor?from=/studio/brand-check">{t('fixInEditor')}</Link>
            </Button>
          </div>
        </div>
        {r.busy && !data ? <Loading /> : <CheckList checks={unique} />}
      </Card>
      {data ? (
        blocking.length ? (
          <Alert tone="warn">{t('exportLocked', { n: dedupe(blocking).length })}</Alert>
        ) : (
          <Alert tone="ok">
            {t('allClear')}{' '}
            <Link className="font-semibold underline" href="/studio/export-resize">
              {t('goExport')}
            </Link>
          </Alert>
        )
      ) : null}
      {!allowed(me, 'design:edit') ? <p className="text-xs text-ink-soft">{t('readOnlyStudio')}</p> : null}
      <p className="text-xs text-ink-faint">{t('checkFootnote')}</p>
    </div>
  );
}

/** One line per rule and language (the per-language data checks repeat rules that passed everywhere). */
function dedupe(list: (Check & { lang?: string })[]): Check[] {
  const seen = new Map<string, Check>();
  for (const c of list) {
    const k = `${c.rule}:${c.status}:${c.blocks ? (c.lang ?? '') : ''}`;
    if (!seen.has(k))
      seen.set(
        k,
        c.blocks && c.lang
          ? {
              ...c,
              detail: {
                en: `${c.lang.toUpperCase()}: ${c.detail.en}`,
                fr: `${c.lang.toUpperCase()} : ${c.detail.fr}`,
              },
            }
          : c,
      );
  }
  return [...seen.values()];
}

// ── Export & Resize ──────────────────────────────────────────────────────────────────────────────────────────────
export function ExportResize({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  const d = useDesign();
  const [formats, setFormats] = useState<string[] | null>(null);
  const [langs, setLangs] = useState<Lang[] | null>(null);
  const [presets, setPresets] = useState<PresetId[] | null>(null);
  const [targetMb, setTargetMb] = useState('');
  const [campaign, setCampaign] = useState('');
  const [pack, setPack] = useState(true);
  const [burn, setBurn] = useState(true);
  const [music, setMusic] = useState<'none' | 'calm' | 'upbeat'>('none');
  const [jobId, setJobId] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<Check[] | null>(null);
  const r = useRun();
  const { job } = useRenderJob(jobId);
  if (!d.ready) return <Loading as="split" />;
  if (!d.id) return <NeedDesign />;
  if (d.error) return <Failed error={d.error} />;
  if (d.loading || !d.template || !d.doc || !d.design) return <Loading as="split" />;
  const m = d.template.master;
  const fmts = d.template.formats;
  const chosenFormats = formats ?? [d.doc.format];
  const messaging = chosenFormats.some((id) => isMessagingFormat(id, fmts.find((f) => f.id === id)?.fam));
  // Module rule: messaging exports (WhatsApp, SMS links) default to Lite.
  const chosenPresets = presets ?? (messaging ? (['lite'] as PresetId[]) : (['standard'] as PresetId[]));
  const chosenLangs = langs ?? [d.doc.lang as Lang];
  const camp = campaign || d.design.campaign || d.design.name;
  const target = targetMb ? Number(targetMb) : null;
  const hasVideo = chosenFormats.some((id) => !!fmts.find((f) => f.id === id)?.video);
  const rows = chosenFormats.flatMap((id) => {
    const f = fmts.find((x) => x.id === id)!;
    return chosenPresets.map((p) => ({ id, f, p, e: estimate(id, f, p, target) }));
  });
  const canExport = allowed(me, 'design:edit');
  const start = () =>
    r.run(async () => {
      await d.flush();
      setBlocked(null);
      const out = await api<JobStart>(`/studio/designs/${d.id}/export`, {
        method: 'POST',
        body: {
          formats: chosenFormats,
          langs: chosenLangs,
          presets: chosenPresets,
          targetMb: target,
          campaign: camp.slice(0, 80),
          pack,
          burnCaptions: burn,
          music,
        },
      });
      if (out.status === 'blocked') {
        setBlocked(out.checks);
        return;
      }
      setJobId(out.jobId);
    });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card>
          <CardTitle>{t('exportWhat', { name: d.design.name })}</CardTitle>
          <div className="mt-3 flex flex-col gap-4">
            <div>
              <p className="mb-1 text-[13px] font-semibold text-ink-soft">{t('sizes')}</p>
              <Chips
                multi
                label={t('sizes')}
                options={fmts.map((f) => ({
                  id: f.id,
                  label: `${(f.label as string | undefined) ?? f.id} · ${f.W}×${f.H}`,
                }))}
                value={chosenFormats}
                onChange={(v) => setFormats(v.length ? v : chosenFormats)}
              />
            </div>
            <div>
              <p className="mb-1 text-[13px] font-semibold text-ink-soft">{t('languages')}</p>
              <Chips
                multi
                label={t('languages')}
                options={m.langs.map((l) => ({ id: l, label: LANG_LABEL[l] }))}
                value={chosenLangs}
                onChange={(v) => setLangs(v.length ? (v as Lang[]) : chosenLangs)}
              />
            </div>
            <div>
              <p className="mb-1 text-[13px] font-semibold text-ink-soft">{t('presets')}</p>
              <Chips
                multi
                label={t('presets')}
                options={m.export_presets.map((p) => ({ id: p, label: t(`presetName.${p}`) }))}
                value={chosenPresets}
                onChange={(v) => setPresets(v.length ? (v as PresetId[]) : chosenPresets)}
              />
              {messaging ? <p className="mt-1 text-xs text-ink-soft">{t('liteDefaultNote')}</p> : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('campaignName')} htmlFor="ex-camp" hint={t('fileNameHint')}>
                <Input
                  id="ex-camp"
                  value={camp}
                  maxLength={80}
                  onChange={(e) => setCampaign(e.target.value)}
                />
              </Field>
              <Field label={t('targetSize')} htmlFor="ex-target" hint={t('targetHint')}>
                <Input
                  id="ex-target"
                  type="number"
                  min={0.5}
                  max={500}
                  step={0.5}
                  inputMode="decimal"
                  value={targetMb}
                  onChange={(e) => setTargetMb(e.target.value)}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={pack} onCheckedChange={(checked) => setPack(checked === true)} />{' '}
              {t('lbPack')}
            </label>
            {hasVideo ? (
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={burn} onCheckedChange={(checked) => setBurn(checked === true)} />{' '}
                  {t('burnCaptions')}
                </label>
                <Field label={t('music')} htmlFor="ex-music">
                  <SelectField
                    id="ex-music"
                    value={music}
                    onChange={(e) => setMusic(e.target.value as typeof music)}
                  >
                    {(['none', 'calm', 'upbeat'] as const).map((x) => (
                      <option key={x} value={x}>
                        {t(`musicName.${x}`)}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              </div>
            ) : null}
            <Notice msg={r.msg} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={!canExport || r.busy} onClick={() => void start()} data-testid="start-export">
                {t('exportFiles', { n: rows.length * chosenLangs.length })}
              </Button>
              <Button variant="outline" asChild>
                <Link href="/studio/brand-check">{t('openBrandCheck')}</Link>
              </Button>
            </div>
          </div>
        </Card>
        <Card>
          <CardTitle>{t('sizeEstimate')}</CardTitle>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('format')}</TableHead>
                <TableHead>{t('preset')}</TableHead>
                <TableHead>{t('fileType')}</TableHead>
                <TableHead>{t('upTo')}</TableHead>
                <TableHead>{t('at1mbps')}</TableHead>
                <TableHead>{t('dataCost')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((x) => {
                const panel = x.e.maxKb ? downloadPanel(x.e.maxKb) : null;
                return (
                  <TableRow key={`${x.id}-${x.p}`}>
                    <TableCell className="tabular-nums text-xs">{x.id}</TableCell>
                    <TableCell>{t(`presetName.${x.p}`)}</TableCell>
                    <TableCell className="uppercase">{x.e.ext}</TableCell>
                    <TableCell>{panel ? `${panel.sizeMb} MB` : t('fullQuality')}</TableCell>
                    <TableCell>{panel ? `${panel.seconds['1']} s` : '—'}</TableCell>
                    <TableCell>{panel ? xaf(panel.costXaf, locale) : '—'}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <p className="mt-2 text-xs text-ink-soft">{t('estimateNote')}</p>
        </Card>
      </div>
      {blocked ? (
        <Card>
          <CardTitle>{t('exportBlocked')}</CardTitle>
          <CheckList checks={blocked.filter((c) => c.blocks)} />
          <Link
            className="mt-2 inline-block text-sm text-info underline"
            href="/studio/canvas-editor?from=/studio/export-resize"
          >
            {t('fixInEditor')}
          </Link>
        </Card>
      ) : null}
      {job ? <RenderResult job={job} title={t('thisExport')} /> : null}
      {/* Remounted when an export finishes, so the list includes it. */}
      <ExportHistory
        key={job && !['queued', 'running'].includes(job.status) ? job.id : 'live'}
        designId={d.id}
        onOpen={setJobId}
      />
    </div>
  );
}

function ExportHistory({ designId, onOpen }: { designId: string; onOpen: (id: string) => void }) {
  const t = useTranslations('cs');
  const date = useDate();
  const history = useResource<RenderSummary[]>(`/studio/renders?designId=${designId}&kind=design&limit=10`);
  return (
    <Card>
      <CardTitle>{t('earlierExports')}</CardTitle>
      {history.data?.length ? (
        <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
          {history.data.map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>
                {date(h.createdAt)} · {t('nFiles', { n: h.outputs })}
              </span>
              <span className="flex items-center gap-2">
                <Badge
                  tone={
                    h.status === 'done'
                      ? 'ok'
                      : h.status === 'failed' || h.status === 'blocked'
                        ? 'bad'
                        : 'info'
                  }
                >
                  {t(`job.${h.status}`)}
                </Badge>
                <Button size="sm" variant="ghost" onClick={() => onOpen(h.id)}>
                  {t('open')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">{t('noExportsYet')}</p>
      )}
    </Card>
  );
}

// ── AI Generate ──────────────────────────────────────────────────────────────────────────────────────────────────
export function AiGenerate({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [provider, setProvider] = useState<'sandbox' | 'flux'>('sandbox');
  const [aspect, setAspect] = useState<'1:1' | '4:5' | '9:16' | '16:9'>('4:5');
  const [count, setCount] = useState(2);
  const [campaign, setCampaign] = useState('AI images');
  const [est, setEst] = useState<{
    xaf: number;
    credits: number;
    budget: { ok: boolean; leftXaf: number };
  } | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const r = useRun();
  const { job } = useRenderJob(jobId);
  const history = useResource<RenderSummary[]>('/studio/renders?kind=ai_image&limit=10');
  const date = useDate();
  const canUse = allowed(me, 'ai:use');
  useEffect(() => {
    if (!canUse) return;
    let alive = true;
    const h = setTimeout(
      () =>
        void api<typeof est>('/studio/ai/images/estimate', {
          method: 'POST',
          body: { provider, count },
        }).then(
          (x) => alive && setEst(x),
          () => alive && setEst(null),
        ),
      200,
    );
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [provider, count, canUse]);
  if (!canUse) return <Empty>{t('noAiPermission')}</Empty>;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardTitle>{t('describeImage')}</CardTitle>
          <form
            method="post"
            className="mt-3 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void r
                .run(() =>
                  api<{ jobId: string; xaf: number; credits: number }>('/studio/ai/images', {
                    method: 'POST',
                    body: {
                      prompt: prompt.trim(),
                      provider,
                      aspect,
                      count,
                      campaign: campaign.trim() || 'AI images',
                    },
                  }),
                )
                .then((out) => out && setJobId(out.jobId));
            }}
          >
            <Field label={t('prompt')} htmlFor="ai-prompt" hint={t('promptHint')}>
              <Textarea
                id="ai-prompt"
                required
                minLength={3}
                maxLength={600}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t('model')} htmlFor="ai-provider">
                <SelectField
                  id="ai-provider"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as typeof provider)}
                >
                  <option value="sandbox">{t('providerSandbox')}</option>
                  <option value="flux">{t('providerFlux')}</option>
                </SelectField>
              </Field>
              <Field label={t('shape')} htmlFor="ai-aspect">
                <SelectField
                  id="ai-aspect"
                  value={aspect}
                  onChange={(e) => setAspect(e.target.value as typeof aspect)}
                >
                  {(['1:1', '4:5', '9:16', '16:9'] as const).map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('variations')} htmlFor="ai-count">
                <SelectField id="ai-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </SelectField>
              </Field>
            </div>
            <Field label={t('saveToFolder')} htmlFor="ai-campaign">
              <Input
                id="ai-campaign"
                value={campaign}
                maxLength={80}
                onChange={(e) => setCampaign(e.target.value)}
              />
            </Field>
            {provider === 'flux' ? <Alert tone="info">{t('fluxLater')}</Alert> : null}
            <p className="text-sm" aria-live="polite">
              {est ? (
                <>
                  <b>{t('costFirst', { credits: est.credits, xaf: xaf(est.xaf, locale) })}</b> ·{' '}
                  {t('budgetLeft', { xaf: xaf(est.budget.leftXaf, locale) })}
                  {!est.budget.ok ? <span className="text-bad"> · {t('overBudget')}</span> : null}
                </>
              ) : (
                t('pricing')
              )}
            </p>
            <Notice msg={r.msg} />
            <Button
              type="submit"
              disabled={r.busy || prompt.trim().length < 3 || !est?.budget.ok || provider === 'flux'}
            >
              {t('generate')}
            </Button>
            <p className="text-xs text-ink-soft">{t('aiLabelNote')}</p>
          </form>
        </Card>
        <div className="flex flex-col gap-4">
          {job ? <RenderResult job={job} title={t('generatedImages')} /> : <Empty>{t('aiEmpty')}</Empty>}
          {job?.status === 'done' ? (
            <Button variant="outline" onClick={() => router.push('/media/stock-ai-images')}>
              {t('openInMedia')}
            </Button>
          ) : null}
        </div>
      </div>
      <Card>
        <CardTitle>{t('history')}</CardTitle>
        {history.data?.length ? (
          <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
            {history.data.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  {date(h.createdAt)} · {t('nFiles', { n: h.outputs })}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setJobId(h.id)}>
                  {t('open')}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">{t('noAiYet')}</p>
        )}
      </Card>
    </div>
  );
}
