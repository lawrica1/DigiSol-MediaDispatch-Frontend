'use client';
import { Calculator, Wallet, Coins, Clock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import { useLiveStatus } from '@/lib/publishing';
import {
  LANG_LABEL,
  setCurrent,
  useCurrent,
  xaf,
  type Brief,
  type Check,
  type JobStart,
  type Lang,
  type PresetId,
  type ProviderInfo,
  type RenderSummary,
  type Scene,
  type SceneProvider,
  type TemplateSummary,
  type VideoProject,
  type VideoSettings,
  type VideoSummary,
} from '@/lib/studio';
import type { Me } from '@/lib/types';
import { cn, short } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { useTemplate } from '@/components/studio/data';
import { RenderResult, useRenderJob } from '@/components/studio/render-job';
import { allowed, CheckList, Chips, Notice, Steps, useRun } from '@/components/studio/ui';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';

const BUSY = new Set(['generating', 'rendering']);
const ROLES: Scene['role'][] = ['hook', 'problem', 'guide', 'plan', 'success', 'cta'];

/** The open video project (shared by the seven Video Studio tabs), followed live while a job runs. */
function useVideo() {
  const { id, ready } = useCurrent('video');
  const [v, setV] = useState<VideoProject | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => {
    if (!id) return Promise.resolve();
    return api<VideoProject>(`/video/projects/${id}`).then(
      (x) => {
        setV(x);
        setError(null);
      },
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 404) setCurrent('video', null);
        else setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e)));
      },
    );
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  const video = v && v.id === id ? v : null;
  const busy = !!video && BUSY.has(video.status);
  useEffect(() => {
    if (!busy) return;
    const h = setInterval(() => void load(), 3000);
    return () => clearInterval(h);
  }, [busy, load]);
  useLiveStatus(
    useCallback(() => void load(), [load]),
    ['render.updated', 'video.updated'],
  );
  const patch = (
    body: Partial<{
      name: string;
      brief: Brief;
      script: { scenes: Scene[] };
      settings: VideoSettings;
      restoryboard: boolean;
    }>,
  ) =>
    api<VideoProject>(`/video/projects/${id}`, { method: 'PATCH', body }).then((x) => {
      setV(x);
      return x;
    });
  return { id, ready, video, error, busy, reload: load, patch, setVideo: setV };
}

function useProviders() {
  return useResource<{ scenes: ProviderInfo[]; voices: ProviderInfo[] }>('/video/providers');
}

/** Cost first (module rule): estimate in credits and XAF, and what is left of the month's video budget. */
function CostBar({ v }: { v: VideoProject }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Kpi
        icon={Calculator}
        label={t('estimate')}
        value={Math.round(v.estimate.total.xaf)}
        unit="XAF"
        note={t('nCredits', { n: v.estimate.total.credits })}
        href="/video/generate-scenes"
      />
      <Kpi
        icon={Wallet}
        label={t('budgetLeftLabel')}
        value={Math.round(v.budget.leftXaf)}
        unit="XAF"
        note={t('ofBudget', { xaf: short(Math.round(v.budget.budgetXaf), locale) })}
        href="/billing/credits?kind=video"
        fallback="/video/generate-scenes"
      />
      <Kpi
        icon={Coins}
        label={t('spentOnVideo')}
        value={Math.round(v.spentXaf)}
        unit="XAF"
        href="/video/generate-scenes"
      />
      <Kpi
        icon={Clock}
        label={t('length')}
        value={`${v.script.scenes.reduce((s, x) => s + x.seconds, 0)} s`}
        note={t('target', { n: v.brief.seconds })}
        href="/video/script-storyboard"
      />
    </div>
  );
}

function Header({ v, at }: { v: VideoProject; at: number }) {
  const t = useTranslations('cs');
  const steps = [
    ['video-wizard', t('vstep.brief')],
    ['script-storyboard', t('vstep.script')],
    ['generate-scenes', t('vstep.scenes')],
    ['edit-timeline', t('vstep.timeline')],
    ['voice-music-captions', t('vstep.voice')],
    ['brand-compliance-check', t('vstep.check')],
    ['render-export', t('vstep.render')],
  ].map(([slug, label]) => ({ label: label!, href: `/video/${slug}` }));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-foreground">{v.name}</b>
        <span className="tabular-nums text-xs text-ink-faint">
          {v.brief.templateCode} · {v.brief.aspect} · {LANG_LABEL[v.brief.lang]}
        </span>
        <Badge
          tone={BUSY.has(v.status) ? 'info' : v.status === 'done' ? 'ok' : 'navy'}
          role="status"
          aria-live="polite"
        >
          {t(`vstatus.${v.status}` as never)}
        </Badge>
      </div>
      <Steps steps={steps} at={at} />
      {BUSY.has(v.status) ? <Alert tone="info">{t('videoBusy')}</Alert> : null}
    </div>
  );
}

function NeedVideo() {
  const t = useTranslations('cs');
  return (
    <Empty>
      {t('noVideoOpen')}{' '}
      <Link className="text-info underline" href="/video/video-wizard">
        {t('openVideoWizard')}
      </Link>
    </Empty>
  );
}

/** Gate for the tabs that need an open project. */
function WithVideo({
  at,
  children,
}: {
  at: number;
  children: (h: ReturnType<typeof useVideo>, v: VideoProject) => React.ReactNode;
}) {
  const h = useVideo();
  if (!h.ready) return <Loading as="cards" />;
  if (!h.id) return <NeedVideo />;
  if (h.error) return <Failed error={h.error} />;
  if (!h.video) return <Loading as="cards" />;
  return (
    <div className="flex flex-col gap-4">
      <Header v={h.video} at={at} />
      <CostBar v={h.video} />
      {children(h, h.video)}
    </div>
  );
}

// ── Video Wizard ─────────────────────────────────────────────────────────────────────────────────────────────────
export function VideoWizard({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const date = useDate();
  const router = useRouter();
  const { id: tplFromStudio } = useCurrent('template');
  const list = useResource<VideoSummary[]>('/video/projects');
  const all = useResource<{ total: number; items: TemplateSummary[] }>('/studio/templates?limit=240');
  const templates = {
    data: all.data
      ? {
          ...all.data,
          items: all.data.items.filter((x) =>
            x.formats.some((f) => f.startsWith('video-') || f === 'bumper-6'),
          ),
        }
      : null,
  };
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const [aspect, setAspect] = useState<Brief['aspect']>('9:16');
  const [seconds, setSeconds] = useState(30);
  const [goal, setGoal] = useState('');
  const [voice, setVoice] = useState<VideoSettings['voice']>('none');
  const [music, setMusic] = useState<VideoSettings['music']>('calm');
  const r = useRun();
  const chosen = code || tplFromStudio || '';
  const tpl = useTemplate(chosen || null);
  const providers = useProviders();
  const canCreate = allowed(me, 'design:create');
  const langs = tpl.data?.master.langs ?? ['en'];
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Card>
        <CardTitle>{t('newVideo')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void r
              .run(() =>
                api<VideoProject>('/video/projects', {
                  method: 'POST',
                  body: {
                    name: name.trim() || tpl.data?.name || chosen,
                    brief: {
                      templateCode: chosen,
                      lang: langs.includes(lang) ? lang : 'en',
                      aspect,
                      seconds,
                      goal: goal.trim(),
                    },
                    settings: { voice, music },
                  },
                }),
              )
              .then((v) => {
                if (!v) return;
                setCurrent('video', v.id);
                router.push(`/video/script-storyboard?video=${v.id}`);
              });
          }}
        >
          <Field label={t('template')} htmlFor="vw-tpl" hint={t('videoTemplateHint')}>
            <SelectField id="vw-tpl" required value={chosen} onChange={(e) => setCode(e.target.value)}>
              <option value="">{t('choose')}</option>
              {tplFromStudio && !templates.data?.items.some((x) => x.id === tplFromStudio) ? (
                <option value={tplFromStudio}>{tplFromStudio}</option>
              ) : null}
              {templates.data?.items.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id} · {x.name}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label={t('videoName')} htmlFor="vw-name">
            <Input
              id="vw-name"
              maxLength={120}
              value={name}
              placeholder={tpl.data?.name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={t('videoGoal')} htmlFor="vw-goal" hint={t('videoGoalHint')}>
            <Input id="vw-goal" maxLength={300} value={goal} onChange={(e) => setGoal(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1 text-[13px] font-semibold text-ink-soft">{t('language')}</p>
            <Chips
              label={t('language')}
              options={(['en', 'fr', 'pcm'] as Lang[]).map((l) => ({
                id: l,
                label: LANG_LABEL[l],
                disabled: !langs.includes(l),
              }))}
              value={[lang]}
              onChange={([x]) => setLang(x ?? 'en')}
            />
          </div>
          <div>
            <p className="mb-1 text-[13px] font-semibold text-ink-soft">{t('shape')}</p>
            <Chips
              label={t('shape')}
              options={[
                { id: '9:16' as const, label: t('aspect916') },
                { id: '16:9' as const, label: t('aspect169') },
                { id: '1:1' as const, label: t('aspect11') },
              ]}
              value={[aspect]}
              onChange={([x]) => setAspect(x ?? '9:16')}
            />
          </div>
          <Field label={t('lengthSeconds', { n: seconds })} htmlFor="vw-sec">
            <Slider
              id="vw-sec"
              aria-label={t('lengthSeconds', { n: seconds })}
              min={6}
              max={60}
              step={1}
              value={[seconds]}
              onValueChange={([n]) => setSeconds(n!)}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('voiceOver')} htmlFor="vw-voice">
              <SelectField
                id="vw-voice"
                value={voice}
                onChange={(e) => setVoice(e.target.value as VideoSettings['voice'])}
              >
                {providers.data?.voices.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.live}>
                    {p.name}
                    {!p.live ? ` · ${t('comingLater')}` : ''}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('music')} htmlFor="vw-music">
              <SelectField
                id="vw-music"
                value={music}
                onChange={(e) => setMusic(e.target.value as VideoSettings['music'])}
              >
                {(['none', 'calm', 'upbeat'] as const).map((x) => (
                  <option key={x} value={x}>
                    {t(`musicName.${x}`)}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
          <Notice msg={r.msg} />
          <Button type="submit" disabled={!canCreate || r.busy || !chosen}>
            {t('writeScript')}
          </Button>
          <p className="text-xs text-ink-soft">{t('videoRules')}</p>
        </form>
      </Card>
      <Card>
        <CardTitle>{t('videoProjects')}</CardTitle>
        {list.error ? <Failed error={list.error} /> : null}
        {list.data && !list.data.length ? (
          <p className="mt-2 text-sm text-ink-soft">{t('noVideos')}</p>
        ) : null}
        <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
          {list.data?.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span>
                <Link
                  className="text-info underline"
                  href={`/video/script-storyboard?video=${v.id}`}
                  onClick={() => setCurrent('video', v.id)}
                >
                  {v.name}
                </Link>{' '}
                <span className="text-xs text-ink-soft">
                  {v.aspect} · {v.seconds} s · {date(v.updatedAt)}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Badge tone={v.status === 'done' ? 'ok' : 'navy'}>{t(`vstatus.${v.status}` as never)}</Badge>
                {allowed(me, 'design:edit') ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('deleteNamed', { name: v.name })}
                    onClick={() =>
                      void r.run(
                        () => api(`/video/projects/${v.id}`, { method: 'DELETE' }).then(() => list.reload()),
                        t('videoDeleted'),
                      )
                    }
                  >
                    {t('delete')}
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ── Script & Storyboard ──────────────────────────────────────────────────────────────────────────────────────────
function SceneEditor({
  me,
  h,
  v,
  mode,
}: {
  me: Me;
  h: ReturnType<typeof useVideo>;
  v: VideoProject;
  mode: 'script' | 'timeline' | 'captions';
}) {
  const t = useTranslations('cs');
  const locale = useLocale();
  const providers = useProviders();
  // Edits are a draft over the saved script until saved (a saved or rebuilt script shows through again).
  const [draft, setDraft] = useState<Scene[] | null>(null);
  const scenes = draft ?? v.script.scenes;
  const dirty = draft !== null;
  const setScenes = (fn: Scene[] | ((s: Scene[]) => Scene[])) =>
    setDraft((d) => (typeof fn === 'function' ? fn(d ?? v.script.scenes) : fn));
  const setDirty = (x: boolean) => {
    if (!x) setDraft(null);
  };
  const r = useRun();
  const canEdit = allowed(me, 'design:edit') && !h.busy;
  const set = (i: number, p: Partial<Scene>) => {
    setScenes((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)));
    setDirty(true);
  };
  const move = (i: number, d: -1 | 1) => {
    setScenes((s) => {
      const n = [...s];
      const [x] = n.splice(i, 1);
      n.splice(i + d, 0, x!);
      return n;
    });
    setDirty(true);
  };
  const save = () =>
    r.run(async () => {
      await h.patch({ script: { scenes: scenes.map(({ clipUrl: _u, ...s }) => (void _u, s)) as Scene[] } });
      setDirty(false);
    }, t('saved'));
  const total = scenes.reduce((s, x) => s + x.seconds, 0);
  const cost = (id: string) => v.estimate.scenes.find((x) => x.id === id);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>
          {mode === 'timeline'
            ? t('timeline')
            : mode === 'captions'
              ? t('captionsPerScene')
              : t('scriptStoryboard')}
        </CardTitle>
        <span className="flex flex-wrap gap-2">
          {mode === 'script' && canEdit ? (
            <Button
              size="sm"
              variant="outline"
              disabled={r.busy}
              onClick={() =>
                void r.run(
                  () => h.patch({ restoryboard: true }).then(() => setDirty(false)),
                  t('storyboardRebuilt'),
                )
              }
            >
              {t('rebuildStoryboard')}
            </Button>
          ) : null}
          {mode === 'script' && canEdit && scenes.length < 12 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setScenes([
                  ...scenes,
                  {
                    id: `s${Date.now().toString(36)}`,
                    role: 'plan',
                    line: '',
                    caption: '',
                    visual: '',
                    provider: 'template',
                    seconds: 4,
                    clipKey: null,
                    clipFor: null,
                    clipUrl: null,
                  },
                ]);
                setDirty(true);
              }}
            >
              {t('addScene')}
            </Button>
          ) : null}
          <Button size="sm" disabled={!canEdit || !dirty || r.busy} onClick={() => void save()}>
            {t('saveChanges')}
          </Button>
        </span>
      </div>
      <Notice msg={r.msg} />
      {mode === 'timeline' ? (
        <div
          className="mt-3 flex h-10 w-full overflow-hidden rounded-md border border-line"
          aria-hidden="true"
        >
          {scenes.map((s, i) => (
            <span
              key={s.id}
              className={cn(
                'flex items-center justify-center border-r border-line text-[11px] font-semibold',
                i % 2 ? 'bg-navy-soft text-navy' : 'bg-panel text-ink',
              )}
              style={{ width: `${(s.seconds / Math.max(total, 1)) * 100}%` }}
            >
              {i + 1}
            </span>
          ))}
        </div>
      ) : null}
      <ol className="mt-3 flex flex-col gap-3">
        {scenes.map((s, i) => (
          <Card as="li" variant="item" key={s.id}>
            <div className="flex flex-wrap items-center gap-2">
              <b className="tabular-nums text-sm">{i + 1}</b>
              <Badge tone="navy">{t(`sceneRole.${s.role}`)}</Badge>
              <span className="text-xs text-ink-soft">{s.seconds} s</span>
              {s.provider !== 'template' ? <Badge tone="info">{t('aiScene')}</Badge> : null}
              {s.clipKey ? <Badge tone="ok">{t('previewReady')}</Badge> : null}
              {cost(s.id)?.xaf ? (
                <span className="text-xs text-ink-soft">{xaf(cost(s.id)!.xaf, locale)}</span>
              ) : null}
              {mode !== 'captions' && canEdit ? (
                <span className="ml-auto flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label={t('moveUp', { n: i + 1 })}
                  >
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={i === scenes.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={t('moveDown', { n: i + 1 })}
                  >
                    ↓
                  </Button>
                  {mode === 'script' && scenes.length > 1 ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => (setScenes(scenes.filter((_, j) => j !== i)), setDirty(true))}
                      aria-label={t('removeScene', { n: i + 1 })}
                    >
                      {t('remove')}
                    </Button>
                  ) : null}
                </span>
              ) : null}
            </div>
            {mode === 'script' ? (
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                <Field label={t('sceneRoleLabel')} htmlFor={`sc-role-${i}`}>
                  <SelectField
                    id={`sc-role-${i}`}
                    value={s.role}
                    disabled={!canEdit}
                    onChange={(e) => set(i, { role: e.target.value as Scene['role'] })}
                  >
                    {ROLES.map((x) => (
                      <option key={x} value={x}>
                        {t(`sceneRole.${x}`)}
                      </option>
                    ))}
                  </SelectField>
                </Field>
                <Field label={t('sceneSource')} htmlFor={`sc-prov-${i}`}>
                  <SelectField
                    id={`sc-prov-${i}`}
                    value={s.provider}
                    disabled={!canEdit}
                    onChange={(e) => set(i, { provider: e.target.value as SceneProvider })}
                  >
                    {providers.data?.scenes.map((p) => (
                      <option key={p.id} value={p.id} disabled={!p.live}>
                        {p.name}
                        {!p.live ? ` · ${t('comingLater')}` : ''}
                      </option>
                    ))}
                  </SelectField>
                </Field>
                <Field label={t('voiceLine')} htmlFor={`sc-line-${i}`}>
                  <Textarea
                    id={`sc-line-${i}`}
                    maxLength={300}
                    value={s.line}
                    disabled={!canEdit}
                    onChange={(e) => set(i, { line: e.target.value })}
                  />
                </Field>
                <Field label={t('whatWeSee')} htmlFor={`sc-vis-${i}`} hint={t('visualHint')}>
                  <Textarea
                    id={`sc-vis-${i}`}
                    maxLength={600}
                    value={s.visual}
                    disabled={!canEdit}
                    onChange={(e) => set(i, { visual: e.target.value })}
                  />
                </Field>
              </div>
            ) : null}
            {mode === 'captions' ? (
              <Field
                label={t('captionText')}
                htmlFor={`sc-cap-${i}`}
                hint={s.line ? t('voiceSays', { line: s.line }) : undefined}
              >
                <Input
                  id={`sc-cap-${i}`}
                  maxLength={300}
                  value={s.caption}
                  disabled={!canEdit}
                  onChange={(e) => set(i, { caption: e.target.value })}
                />
              </Field>
            ) : null}
            {mode === 'timeline' ? (
              <Field label={t('sceneSeconds', { n: s.seconds })} htmlFor={`sc-sec-${i}`}>
                <Slider
                  id={`sc-sec-${i}`}
                  aria-label={t('sceneSeconds', { n: s.seconds })}
                  min={2}
                  max={15}
                  step={0.5}
                  value={[s.seconds]}
                  disabled={!canEdit}
                  onValueChange={([n]) => set(i, { seconds: n! })}
                />
              </Field>
            ) : null}
          </Card>
        ))}
      </ol>
      <p
        className={cn('mt-2 text-sm', Math.abs(total - v.brief.seconds) > 3 ? 'text-warn' : 'text-ink-soft')}
      >
        {t('totalLength', { n: total, target: v.brief.seconds })}
      </p>
    </Card>
  );
}

export function ScriptStoryboard({ me }: { me: Me }) {
  return <WithVideo at={1}>{(h, v) => <SceneEditor me={me} h={h} v={v} mode="script" />}</WithVideo>;
}

// ── Generate Scenes ──────────────────────────────────────────────────────────────────────────────────────────────
function JobPanel({
  h,
  v,
  me,
  body,
  label,
  title,
}: {
  h: ReturnType<typeof useVideo>;
  v: VideoProject;
  me: Me;
  body: () => object;
  label: string;
  title: string;
}) {
  const t = useTranslations('cs');
  const [jobId, setJobId] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<Check[] | null>(null);
  const r = useRun();
  const { job } = useRenderJob(jobId);
  const history = useResource<RenderSummary[]>(`/studio/renders?videoId=${v.id}&kind=video&limit=10`);
  const date = useDate();
  useEffect(() => {
    if (job && (job.status === 'done' || job.status === 'failed')) {
      void h.reload();
      void history.reload();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh once the job ends
  }, [job?.status]);
  const start = () =>
    r.run(async () => {
      setBlocked(null);
      const out = await api<JobStart>(`/video/projects/${v.id}/jobs`, { method: 'POST', body: body() });
      if (out.status === 'blocked') setBlocked(out.checks);
      else {
        setJobId(out.jobId);
        void h.reload();
      }
    });
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={!allowed(me, 'design:edit') || r.busy || h.busy || !v.budget.ok}
          onClick={() => void start()}
          data-testid="video-job"
        >
          {label}
        </Button>
        {!v.budget.ok ? <span className="text-sm text-bad">{t('overBudget')}</span> : null}
      </div>
      <Notice msg={r.msg} />
      {blocked ? (
        <Card>
          <CardTitle>{t('cannotStart')}</CardTitle>
          <CheckList checks={blocked} />
        </Card>
      ) : null}
      {job ? <RenderResult job={job} title={title} /> : null}
      {history.data?.length ? (
        <Card>
          <CardTitle>{t('earlierJobs')}</CardTitle>
          <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
            {history.data.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  {date(x.createdAt)} · {t('nFiles', { n: x.outputs })}
                </span>
                <span className="flex items-center gap-2">
                  <Badge
                    tone={
                      x.status === 'done'
                        ? 'ok'
                        : x.status === 'failed' || x.status === 'blocked'
                          ? 'bad'
                          : 'info'
                    }
                  >
                    {t(`job.${x.status}`)}
                  </Badge>
                  <Button size="sm" variant="ghost" onClick={() => setJobId(x.id)}>
                    {t('open')}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

export function GenerateScenes({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  return (
    <WithVideo at={2}>
      {(h, v) => (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {v.script.scenes.map((s, i) => (
              <li key={s.id}>
                <Card className="flex h-full flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <b className="tabular-nums text-sm">{i + 1}</b>
                    <Badge tone="navy">{t(`sceneRole.${s.role}`)}</Badge>
                    <Badge tone={s.provider === 'template' ? 'navy' : 'info'}>
                      {s.provider === 'template' ? t('templateScene') : t('aiScene')}
                    </Badge>
                  </div>
                  {s.clipUrl ? (
                    <video
                      src={s.clipUrl}
                      controls
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full rounded bg-panel"
                      aria-label={t('scenePreview', { n: i + 1 })}
                    />
                  ) : (
                    <p className="grid min-h-24 place-items-center rounded bg-panel p-2 text-center text-xs text-ink-soft">
                      {s.visual || t('noPreviewYet')}
                    </p>
                  )}
                  <p className="text-sm">{s.line}</p>
                  <p className="text-xs text-ink-soft">
                    {s.seconds} s · {xaf(v.estimate.scenes.find((x) => x.id === s.id)?.xaf ?? 0, locale)}
                    {s.clipKey ? ` · ${t('alreadyMade')}` : ''}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-soft">{t('scenesNote')}</p>
          <JobPanel
            h={h}
            v={v}
            me={me}
            body={() => ({ mode: 'scenes' })}
            label={t('generatePreviews', { xaf: xaf(v.estimate.total.xaf, locale) })}
            title={t('scenePreviews')}
          />
        </>
      )}
    </WithVideo>
  );
}

export function EditTimeline({ me }: { me: Me }) {
  const t = useTranslations('cs');
  return (
    <WithVideo at={3}>
      {(h, v) => (
        <>
          <SceneEditor me={me} h={h} v={v} mode="timeline" />
          <SettingsForm me={me} h={h} v={v} only={['transition']} title={t('transitions')} />
        </>
      )}
    </WithVideo>
  );
}

// ── Voice, Music & Captions ──────────────────────────────────────────────────────────────────────────────────────
function SettingsForm({
  me,
  h,
  v,
  only,
  title,
}: {
  me: Me;
  h: ReturnType<typeof useVideo>;
  v: VideoProject;
  only: (keyof VideoSettings)[];
  title: string;
}) {
  const t = useTranslations('cs');
  const providers = useProviders();
  const [draft, setS] = useState<VideoSettings | null>(null);
  const s = draft ?? v.settings;
  const r = useRun();
  const canEdit = allowed(me, 'design:edit') && !h.busy;
  const show = (k: keyof VideoSettings) => only.includes(k);
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <form
        method="post"
        className="mt-2 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void r.run(() => h.patch({ settings: s }).then(() => setS(null)), t('saved'));
        }}
      >
        {show('voice') ? (
          <Field label={t('voiceOver')} htmlFor="vs-voice">
            <SelectField
              id="vs-voice"
              value={s.voice}
              disabled={!canEdit}
              onChange={(e) => setS({ ...s, voice: e.target.value as VideoSettings['voice'] })}
            >
              {providers.data?.voices.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.live}>
                  {p.name}
                  {!p.live ? ` · ${t('comingLater')}` : ''}
                </option>
              ))}
            </SelectField>
          </Field>
        ) : null}
        {show('voiceName') && s.voice !== 'none' ? (
          <Field label={t('voiceName')} htmlFor="vs-vname">
            <Input
              id="vs-vname"
              maxLength={60}
              value={s.voiceName}
              disabled={!canEdit}
              onChange={(e) => setS({ ...s, voiceName: e.target.value })}
            />
          </Field>
        ) : null}
        {show('music') ? (
          <Field label={t('music')} htmlFor="vs-music">
            <SelectField
              id="vs-music"
              value={s.music}
              disabled={!canEdit}
              onChange={(e) => setS({ ...s, music: e.target.value as VideoSettings['music'] })}
            >
              {(['none', 'calm', 'upbeat'] as const).map((x) => (
                <option key={x} value={x}>
                  {t(`musicName.${x}`)}
                </option>
              ))}
            </SelectField>
          </Field>
        ) : null}
        {show('transition') ? (
          <Field label={t('transition')} htmlFor="vs-tr">
            <SelectField
              id="vs-tr"
              value={s.transition}
              disabled={!canEdit}
              onChange={(e) => setS({ ...s, transition: e.target.value as VideoSettings['transition'] })}
            >
              <option value="fade">{t('fade')}</option>
              <option value="cut">{t('cut')}</option>
            </SelectField>
          </Field>
        ) : null}
        {show('burnCaptions') ? (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={s.burnCaptions}
              disabled={!canEdit}
              onCheckedChange={(checked) => setS({ ...s, burnCaptions: checked === true })}
            />{' '}
            {t('burnCaptions')}
          </label>
        ) : null}
        <Notice msg={r.msg} />
        {canEdit ? (
          <Button type="submit" className="self-end justify-self-start" disabled={r.busy}>
            {t('save')}
          </Button>
        ) : null}
      </form>
    </Card>
  );
}

export function VoiceMusicCaptions({ me }: { me: Me }) {
  const t = useTranslations('cs');
  return (
    <WithVideo at={4}>
      {(h, v) => (
        <>
          <SettingsForm
            me={me}
            h={h}
            v={v}
            only={['voice', 'voiceName', 'music', 'burnCaptions']}
            title={t('voiceMusic')}
          />
          <SceneEditor me={me} h={h} v={v} mode="captions" />
          <p className="text-xs text-ink-soft">{t('captionsNote')}</p>
        </>
      )}
    </WithVideo>
  );
}

// ── Brand & Compliance Check ─────────────────────────────────────────────────────────────────────────────────────
export function BrandComplianceCheck() {
  const t = useTranslations('cs');
  return (
    <WithVideo at={5}>
      {(h, v) => (
        <>
          {v.blocked ? (
            <Alert tone="warn">{t('videoBlocked', { n: v.checks.filter((c) => c.blocks).length })}</Alert>
          ) : (
            <Alert tone="ok">{t('videoClear')}</Alert>
          )}
          <Card>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>{t('complianceChecks')}</CardTitle>
              <Button size="sm" variant="outline" onClick={() => void h.reload()}>
                {t('runAgain')}
              </Button>
            </div>
            <CheckList checks={v.checks} />
          </Card>
          <p className="text-xs text-ink-soft">{t('videoCheckNote')}</p>
        </>
      )}
    </WithVideo>
  );
}

// ── Render & Export ──────────────────────────────────────────────────────────────────────────────────────────────
export function RenderExport({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const [presets, setPresets] = useState<PresetId[]>(['standard', 'lite']);
  const [target, setTarget] = useState('');
  const [campaign, setCampaign] = useState('');
  return (
    <WithVideo at={6}>
      {(h, v) => (
        <>
          {v.blocked ? (
            <Alert tone="warn">
              {t('videoBlocked', { n: v.checks.filter((c) => c.blocks).length })}{' '}
              <Link className="font-semibold underline" href="/video/brand-compliance-check">
                {t('openCheck')}
              </Link>
            </Alert>
          ) : null}
          <Card>
            <CardTitle>{t('renderSettings')}</CardTitle>
            <div className="mt-2 flex flex-col gap-3">
              <Chips
                multi
                label={t('presets')}
                options={(['standard', 'lite', 'ultra'] as PresetId[]).map((p) => ({
                  id: p,
                  label: t(`presetName.${p}`),
                }))}
                value={presets}
                onChange={(x) => setPresets(x.length ? x : presets)}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('campaignName')} htmlFor="rv-camp">
                  <Input
                    id="rv-camp"
                    maxLength={80}
                    value={campaign}
                    placeholder={v.name}
                    onChange={(e) => setCampaign(e.target.value)}
                  />
                </Field>
                <Field label={t('targetSize')} htmlFor="rv-target" hint={t('targetHint')}>
                  <Input
                    id="rv-target"
                    type="number"
                    min={0.5}
                    max={500}
                    step={0.5}
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  />
                </Field>
              </div>
              <p className="text-xs text-ink-soft">{t('renderNote')}</p>
            </div>
          </Card>
          <JobPanel
            h={h}
            v={v}
            me={me}
            body={() => ({
              mode: 'render',
              presets,
              targetMb: target ? Number(target) : null,
              campaign: (campaign.trim() || v.name).slice(0, 80),
            })}
            label={t('renderVideo')}
            title={t('renderedFiles')}
          />
        </>
      )}
    </WithVideo>
  );
}
