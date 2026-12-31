'use client';
/**
 * AI Hub (3.5): copywriter, image generator (the Creative Studio generator), voice-over, hashtag and caption
 * optimiser, translator (English, French, Cameroonian Pidgin), provider keys and usage, and the prompt library.
 * Every run shows its credit cost first; answers are suggestions a person accepts before they enter a post.
 */
import { Sparkles, Activity, Wallet, Cpu } from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { Me } from '@/lib/types';
import { api } from '@/lib/api';
import type { RenderJob } from '@/lib/studio';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { Alert } from '@/components/ui/alert';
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
import { ActionResult, LineChart, PLATFORMS, useAction, useFmt } from '../engage/shared';
import { AiGenerate } from '../studio/check-export';
import { SandboxBanner, StatusBadge } from './shared';

type Lang = 'en' | 'fr' | 'pcm';
interface Issue {
  code: string;
  severity: 'block' | 'warn' | string;
  excerpt?: string;
}
const LANGS: Lang[] = ['fr', 'en', 'pcm'];
interface Result<O> {
  requestId: string;
  status: 'ok' | 'blocked' | 'error';
  output: O | null;
  issues: Issue[] | null;
  outputIssues: Issue[][] | null;
  credits: number;
  provider: string;
  model: string | null;
  sandbox: boolean;
  byoKey: boolean;
  fallbackUsed: boolean;
}
interface Prompt {
  id: string;
  title: string;
  capability: string;
  body: string;
  language: Lang;
  platform: string | null;
  tags: string[];
  uses: number;
  shared: boolean;
  mine: boolean;
}

function LangSelect({
  id,
  value,
  onChange,
  label,
}: {
  id: string;
  value: Lang;
  onChange: (v: Lang) => void;
  label: string;
}) {
  const t = useTranslations('grw');
  return (
    <Field label={label} htmlFor={id}>
      <SelectField id={id} value={value} onChange={(e) => onChange(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l} value={l}>
            {t(`lang.${l}` as never)}
          </option>
        ))}
      </SelectField>
    </Field>
  );
}

function PlatformSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const t = useTranslations('grw');
  return (
    <Field label={t('platform')} htmlFor={id}>
      <SelectField id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {PLATFORMS.map((p) => (
          <option key={p} value={p}>
            {PLATFORM_LABEL[p] ?? p}
          </option>
        ))}
      </SelectField>
    </Field>
  );
}

/** What happened on a run: blocked by the brand or safety rules, an error, or a suggestion with notes. */
function RunInfo({ r }: { r: Result<unknown> }) {
  const t = useTranslations('grw');
  const issueText = (i: Issue) =>
    `${t.has(`rule.${i.code}` as never) ? t(`rule.${i.code}` as never) : i.code}${i.excerpt ? `: “${i.excerpt}”` : ''}`;
  const notes = (r.outputIssues ?? []).flat().filter((i) => i.severity !== 'block');
  return (
    <div className="flex flex-col gap-2">
      <SandboxBanner show={r.sandbox} kind="ai" />
      {r.status === 'blocked' ? (
        <Alert tone="bad">
          {t('aiBlocked')}
          <ul className="mt-1 list-disc pl-5 text-xs">
            {[...(r.issues ?? []), ...(r.outputIssues ?? []).flat()]
              .filter((i) => i.severity === 'block')
              .map((i, n) => (
                <li key={n}>{issueText(i)}</li>
              ))}
          </ul>
        </Alert>
      ) : r.status === 'error' ? (
        <Alert tone="bad">{t('aiError')}</Alert>
      ) : null}
      {notes.length ? (
        <Alert tone="warn">
          {t('aiCheckNotes')}
          <ul className="mt-1 list-disc pl-5 text-xs">
            {notes.map((i, n) => (
              <li key={n}>{issueText(i)}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <p className="text-xs text-ink-faint">
        {t('aiMeta', { credits: r.credits, model: r.model ?? r.provider })}
        {r.byoKey ? ` · ${t('ownKeyUsed')}` : ''}
        {r.fallbackUsed ? ` · ${t('fallbackUsed')}` : ''}
      </p>
      <p className="text-xs text-ink-soft">{t('humanAccepts')}</p>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useTranslations('grw');
  const [ok, setOk] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      type="button"
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 2000);
        })
      }
    >
      {ok ? t('copied') : t('copy')}
    </Button>
  );
}

/** Credits a request will cost, shown before running it. */
function useQuote(capability: 'copywriter' | 'hashtags' | 'translate', input: object, ready: boolean) {
  const [credits, setCredits] = useState<number | null>(null);
  const key = JSON.stringify(input);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const h = setTimeout(() => {
      api<{ credits: number }>('/ai/quote', { method: 'POST', body: { capability, input } }).then(
        (r) => alive && setCredits(r.credits),
        () => alive && setCredits(null),
      );
    }, 400);
    return () => {
      alive = false;
      clearTimeout(h);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capability, key, ready]);
  return ready ? credits : null;
}

function PromptPicker({ capability, onPick }: { capability: string; onPick: (p: Prompt) => void }) {
  const t = useTranslations('grw');
  const res = useResource<Prompt[]>(`/ai/prompts?capability=${capability}`);
  if (!res.data?.length) return null;
  return (
    <Field label={t('startFromPrompt')} htmlFor={`pp-${capability}`}>
      <SelectField
        id={`pp-${capability}`}
        value=""
        onChange={(e) => {
          const p = res.data!.find((x) => x.id === e.target.value);
          if (p) {
            onPick(p);
            void api(`/ai/prompts/${p.id}/use`, { method: 'POST' }).catch(() => undefined);
          }
        }}
      >
        <option value="">{t('choosePrompt')}</option>
        {res.data.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </SelectField>
    </Field>
  );
}

/** AI Hub › Copywriter: post variants in the brand voice. */
export function Copywriter() {
  const t = useTranslations('grw');
  const act = useAction();
  const [brief, setBrief] = useState('');
  const [goal, setGoal] = useState('');
  const [platform, setPlatform] = useState('facebook');
  const [language, setLanguage] = useState<Lang>('fr');
  const [count, setCount] = useState(3);
  const [r, setR] = useState<Result<{ variants: { hook: string; text: string }[] }> | null>(null);
  const input = { brief, platform, language, count, ...(goal ? { goal } : {}) };
  const credits = useQuote('copywriter', input, brief.trim().length > 3);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setR(await act.run('/ai/copywriter', { method: 'POST', body: input }));
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('brief')}</CardTitle>
        <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void run(e)}>
          <PromptPicker
            capability="copywriter"
            onPick={(p) => {
              setBrief(p.body);
              setLanguage(p.language);
              if (p.platform) setPlatform(p.platform);
            }}
          />
          <Field label={t('whatToSay')} htmlFor="cw-brief" hint={t('briefHint')}>
            <Textarea
              id="cw-brief"
              className="min-h-28 bg-card"
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              maxLength={4000}
              required
            />
          </Field>
          <Field label={t('goal')} htmlFor="cw-goal">
            <Input id="cw-goal" value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <PlatformSelect id="cw-platform" value={platform} onChange={setPlatform} />
            <LangSelect id="cw-lang" value={language} onChange={setLanguage} label={t('language')} />
            <Field label={t('variants')} htmlFor="cw-count">
              <SelectField id="cw-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={act.busy || !brief.trim()}>
              {act.busy ? t('writing') : t('write')}
            </Button>
            <span className="text-xs text-ink-soft" aria-live="polite">
              {credits !== null ? t('costCredits', { n: credits }) : ''}
            </span>
          </div>
          <ActionResult error={act.error} />
        </form>
      </Card>
      <Card>
        <CardTitle>{t('suggestions')}</CardTitle>
        {r ? (
          <div className="mt-2 flex flex-col gap-3">
            {(r.output?.variants ?? []).map((v, i) => (
              <Card as="article" variant="item" key={i}>
                <p className="font-semibold">{v.hook}</p>
                <p className="mt-1 whitespace-pre-wrap">{v.text}</p>
                <div className="mt-2">
                  <CopyButton text={v.text} />
                </div>
              </Card>
            ))}
            <RunInfo r={r} />
          </div>
        ) : (
          <Empty>{t('noSuggestions')}</Empty>
        )}
      </Card>
    </div>
  );
}

/** AI Hub › Image Generator: the Creative Studio generator (watermarked, Content Credentials, review before use). */
export function ImageGenerator({ me }: { me: Me }) {
  return <AiGenerate me={me} />;
}

/** AI Hub › Voice-over: a narration file from text, saved to the Media Library. */
export function VoiceOver() {
  const t = useTranslations('grw');
  const voices =
    useResource<
      { provider: string; label: string; languages: string[]; available: boolean; free: boolean }[]
    >('/ai/voices');
  const act = useAction();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [pickedLang, setLang] = useState<Lang | null>(null);
  const [picked, setProvider] = useState('');
  const [job, setJob] = useState<RenderJob | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  // Until the person chooses, prefer French and a voice that speaks the chosen language.
  const want: Lang = pickedLang ?? 'fr';
  const usable = voices.data?.filter((x) => x.available) ?? [];
  const provider = picked || ((usable.find((x) => x.languages.includes(want)) ?? usable[0])?.provider ?? '');
  const voiceLangs = usable.find((x) => x.provider === provider)?.languages ?? [];
  const lang: Lang =
    pickedLang ?? (voiceLangs.includes('fr') || !voiceLangs.length ? 'fr' : (voiceLangs[0] as Lang));
  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    let n = 0;
    const tick = async () => {
      const j = await api<RenderJob>(`/studio/renders/${jobId}`).catch(() => null);
      if (!alive) return;
      if (j) setJob(j);
      if (j && ['done', 'failed', 'blocked'].includes(j.status)) return;
      if (++n < 90) h = setTimeout(() => void tick(), 2000);
    };
    let h = setTimeout(() => void tick(), 1000);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [jobId]);
  if (voices.error) return <Failed error={voices.error} />;
  if (!voices.data) return <Loading as="split" />;
  const v = voices.data.find((x) => x.provider === provider);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setJob(null);
    const r = await act.run<{ jobId: string }>('/ai/voice-over', {
      method: 'POST',
      body: { text, lang, provider, title: title || undefined },
    });
    if (r) setJobId(r.jobId);
  };
  const out = job?.outputs[0];
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('script')}</CardTitle>
        <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void run(e)}>
          <Field label={t('textToRead')} htmlFor="vo-text" hint={t('voHint')}>
            <Textarea
              id="vo-text"
              className="min-h-28 bg-card"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1200}
              required
            />
          </Field>
          <Field label={t('fileTitle')} htmlFor="vo-title">
            <Input id="vo-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <LangSelect id="vo-lang" value={lang} onChange={setLang} label={t('language')} />
            <Field label={t('voice')} htmlFor="vo-voice">
              <SelectField id="vo-voice" value={provider} onChange={(e) => setProvider(e.target.value)}>
                {voices.data.map((x) => (
                  <option key={x.provider} value={x.provider} disabled={!x.available}>
                    {x.label}
                    {!x.available ? ` (${t('notConnected')})` : ''}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
          {v && !v.languages.includes(lang) ? <Alert tone="warn">{t('voiceLangMissing')}</Alert> : null}
          {!voices.data.some((x) => x.available) ? <Alert tone="warn">{t('noVoices')}</Alert> : null}
          <div>
            <Button
              type="submit"
              disabled={act.busy || !provider || !text.trim() || (!!v && !v.languages.includes(lang))}
            >
              {t('makeVoiceOver')}
            </Button>
          </div>
          <ActionResult error={act.error} />
        </form>
      </Card>
      <Card>
        <CardTitle>{t('result')}</CardTitle>
        {job ? (
          <div className="mt-2 flex flex-col gap-2 text-sm">
            <StatusBadge
              status={job.status}
              tone={
                job.status === 'done'
                  ? 'ok'
                  : job.status === 'failed' || job.status === 'blocked'
                    ? 'bad'
                    : 'warn'
              }
            />
            {job.error ? <Alert tone="bad">{job.error.message}</Alert> : null}
            {out?.url ? (
              <>
                <audio controls src={out.url} className="w-full">
                  <track kind="captions" />
                </audio>
                {out.downloadUrl ? (
                  <a className="text-info underline" href={out.downloadUrl}>
                    {t('download')}
                  </a>
                ) : null}
                <p className="text-xs text-ink-soft">{t('savedToLibrary')}</p>
              </>
            ) : null}
          </div>
        ) : jobId ? (
          <Loading />
        ) : (
          <Empty>{t('noVoiceYet')}</Empty>
        )}
      </Card>
    </div>
  );
}

/** AI Hub › Hashtag & Caption Optimizer. */
export function HashtagCaptionOptimizer() {
  const t = useTranslations('grw');
  const act = useAction();
  const [caption, setCaption] = useState('');
  const [platform, setPlatform] = useState('instagram');
  const [language, setLanguage] = useState<Lang>('fr');
  const [r, setR] = useState<Result<{ caption: string; hashtags: string[]; notes: string[] }> | null>(null);
  const input = { caption, platform, language };
  const credits = useQuote('hashtags', input, caption.trim().length > 3);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setR(await act.run('/ai/hashtags', { method: 'POST', body: input }));
  };
  const full = r?.output
    ? `${r.output.caption}\n\n${r.output.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}`
    : '';
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('yourCaption')}</CardTitle>
        <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void run(e)}>
          <Field label={t('caption')} htmlFor="hc-caption">
            <Textarea
              id="hc-caption"
              className="min-h-28 bg-card"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={3000}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <PlatformSelect id="hc-platform" value={platform} onChange={setPlatform} />
            <LangSelect id="hc-lang" value={language} onChange={setLanguage} label={t('language')} />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={act.busy || !caption.trim()}>
              {t('optimise')}
            </Button>
            <span className="text-xs text-ink-soft" aria-live="polite">
              {credits !== null ? t('costCredits', { n: credits }) : ''}
            </span>
          </div>
          <ActionResult error={act.error} />
        </form>
      </Card>
      <Card>
        <CardTitle>{t('suggestions')}</CardTitle>
        {r ? (
          <div className="mt-2 flex flex-col gap-3 text-sm">
            {r.output ? (
              <>
                <p className="whitespace-pre-wrap">{r.output.caption}</p>
                <p className="flex flex-wrap gap-1">
                  {r.output.hashtags.map((h) => (
                    <Badge key={h} tone="info">
                      {h.startsWith('#') ? h : `#${h}`}
                    </Badge>
                  ))}
                </p>
                {r.output.notes.length ? (
                  <ul className="list-disc pl-5 text-xs text-ink-soft">
                    {r.output.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                ) : null}
                <div>
                  <CopyButton text={full} />
                </div>
              </>
            ) : null}
            <RunInfo r={r} />
          </div>
        ) : (
          <Empty>{t('noSuggestions')}</Empty>
        )}
      </Card>
    </div>
  );
}

/** AI Hub › Translator: English, French and Cameroonian Pidgin (Pidgin needs a native reviewer before publishing). */
export function Translator() {
  const t = useTranslations('grw');
  const act = useAction();
  const [text, setText] = useState('');
  const [from, setFrom] = useState<Lang | ''>('');
  const [to, setTo] = useState<Lang>('fr');
  const [r, setR] = useState<Result<{ text: string; notes: string[] }> | null>(null);
  const input = { text, to, ...(from ? { from } : {}) };
  const credits = useQuote('translate', input, text.trim().length > 1);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setR(await act.run('/ai/translate', { method: 'POST', body: input }));
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('original')}</CardTitle>
        <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void run(e)}>
          <Field label={t('text')} htmlFor="tr-text">
            <Textarea
              id="tr-text"
              className="min-h-32 bg-card"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={5000}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('from')} htmlFor="tr-from">
              <SelectField id="tr-from" value={from} onChange={(e) => setFrom(e.target.value as Lang | '')}>
                <option value="">{t('detect')}</option>
                {LANGS.map((l) => (
                  <option key={l} value={l}>
                    {t(`lang.${l}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <LangSelect id="tr-to" value={to} onChange={setTo} label={t('to')} />
          </div>
          {to === 'pcm' ? <Alert tone="info">{t('pidginReview')}</Alert> : null}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={act.busy || !text.trim()}>
              {t('translate')}
            </Button>
            <span className="text-xs text-ink-soft" aria-live="polite">
              {credits !== null ? t('costCredits', { n: credits }) : ''}
            </span>
          </div>
          <ActionResult error={act.error} />
        </form>
      </Card>
      <Card>
        <CardTitle>{t('translation')}</CardTitle>
        {r ? (
          <div className="mt-2 flex flex-col gap-3 text-sm">
            {r.output ? (
              <>
                <p className="whitespace-pre-wrap" lang={to === 'pcm' ? 'pcm' : to}>
                  {r.output.text}
                </p>
                {r.output.notes.length ? (
                  <ul className="list-disc pl-5 text-xs text-ink-soft">
                    {r.output.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                ) : null}
                <div>
                  <CopyButton text={r.output.text} />
                </div>
              </>
            ) : null}
            <RunInfo r={r} />
          </div>
        ) : (
          <Empty>{t('noTranslation')}</Empty>
        )}
      </Card>
    </div>
  );
}

interface Usage {
  days: number;
  provider: { id: string; label: string; model: string; sandbox: boolean; fallbacks: boolean };
  balance: number;
  requests: number;
  thisWorkspace: number;
  costUsd: number;
  byCapability: Record<string, { requests: number; credits: number; blocked: number; errors: number }>;
  byDay: { day: string; credits: number }[];
  keys: { id: string; provider: string; last4: string; createdAt: string }[];
  canManageKeys: boolean;
}

/** AI Hub › Provider Keys & Usage. */
export function ProviderKeysUsage({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const f = useFmt();
  const [days, setDays] = useState('30');
  const res = useResource<Usage>(`/ai/usage?days=${days}`);
  const hist = useResource<
    {
      id: string;
      capability: string;
      status: string;
      credits: number;
      model: string | null;
      byoKey: boolean;
      createdAt: string;
    }[]
  >('/ai/requests');
  const act = useAction();
  const [key, setKey] = useState('');
  const manageKeys = can(me.roles, 'ai:keys_manage');
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="dashboard" />;
  const u = res.data;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act.run('/ai/keys', { method: 'POST', body: { provider: 'claude', key } }, t('keySaved'))) {
      setKey('');
      void res.reload();
    }
  };
  const revoke = async (id: string) => {
    if ((await act.run(`/ai/keys/${id}`, { method: 'DELETE' }, t('keyRevoked'))) !== null) void res.reload();
  };
  return (
    <div className="mt-4 flex flex-col gap-4">
      <SandboxBanner show={u.provider.sandbox} kind="ai" />
      <div className="flex items-center gap-2">
        <Label htmlFor="ai-days">{t('period')}</Label>
        <SelectField
          id="ai-days"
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
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={Sparkles}
          label={t('aiBalance')}
          value={u.balance}
          href="/billing/credits?kind=ai"
          fallback="#ai-per-day"
        />
        <Kpi
          icon={Activity}
          label={t('requests')}
          value={u.requests}
          note={t('inThisWorkspace', { n: f.short(u.thisWorkspace) })}
          href="#ai-tools"
        />
        <Kpi
          icon={Wallet}
          label={t('providerCost')}
          value={`$${u.costUsd.toFixed(2)}`}
          unit="USD"
          href="#ai-per-day"
        />
        <Kpi
          icon={Cpu}
          label={t('model')}
          value={u.provider.model}
          note={u.provider.fallbacks ? t('fallbacksOn') : u.provider.label}
          href="#ai-keys"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card id="ai-per-day">
          <CardTitle>{t('creditsPerDay')}</CardTitle>
          {u.byDay.length ? (
            <LineChart
              points={u.byDay.map((d) => ({ day: d.day, value: d.credits }))}
              label={t('creditsLabel')}
            />
          ) : (
            <Empty>{t('noUsage')}</Empty>
          )}
        </Card>
        <Card id="ai-tools">
          <CardTitle>{t('byTool')}</CardTitle>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('tool')}</TableHead>
                <TableHead className="text-right">{t('requests')}</TableHead>
                <TableHead className="text-right">{t('creditsLabel')}</TableHead>
                <TableHead className="text-right">{t('blocked')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.entries(u.byCapability).map(([k, v]) => (
                <TableRow key={k}>
                  <TableCell>{t.has(`cap.${k}` as never) ? t(`cap.${k}` as never) : k}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(v.requests)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(v.credits)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(v.blocked)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
      <Card id="ai-keys">
        <CardTitle>{t('ownKeys')}</CardTitle>
        <p className="text-xs text-ink-soft">{t('ownKeysHelp')}</p>
        {u.keys.length ? (
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {u.keys.map((k) => (
              <Card as="li" variant="item" key={k.id} className="flex items-center justify-between px-3 py-2">
                <span>
                  Claude · <span className="tabular-nums">••••{k.last4}</span>{' '}
                  <span className="text-xs text-ink-faint">{f.day(k.createdAt)}</span>
                </span>
                {manageKeys ? (
                  <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => void revoke(k.id)}>
                    {t('revoke')}
                  </Button>
                ) : null}
              </Card>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">{t('noKeys')}</p>
        )}
        {manageKeys ? (
          <form method="post" className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => void save(e)}>
            <Field label={t('claudeKey')} htmlFor="ai-key" hint={t('keyHint')}>
              <Input
                id="ai-key"
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                minLength={20}
                maxLength={300}
                required
              />
            </Field>
            <Button type="submit" disabled={act.busy}>
              {t('saveKey')}
            </Button>
          </form>
        ) : null}
        <ActionResult error={act.error} />
      </Card>
      <Card>
        <CardTitle>{t('recentRequests')}</CardTitle>
        {hist.data?.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('tool')}</TableHead>
                <TableHead>{t('statusLabel')}</TableHead>
                <TableHead className="text-right">{t('creditsLabel')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hist.data.slice(0, 20).map((h) => (
                <TableRow key={h.id}>
                  <TableCell>{f.day(h.createdAt)}</TableCell>
                  <TableCell>
                    {t.has(`cap.${h.capability}` as never) ? t(`cap.${h.capability}` as never) : h.capability}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={h.status}
                      tone={h.status === 'ok' ? 'ok' : h.status === 'blocked' ? 'warn' : 'bad'}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.num(h.credits)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noUsage')}</Empty>
        )}
      </Card>
    </div>
  );
}

const CAPS = ['copywriter', 'hashtags', 'translate', 'image', 'voice'] as const;
const blankPrompt = {
  title: '',
  capability: 'copywriter' as string,
  body: '',
  language: 'fr' as Lang,
  platform: '',
  tags: '',
  shared: false,
};

/** AI Hub › Prompt Library: tested prompts, shared across the organisation or kept in this workspace. */
export function PromptLibrary({ me }: { me: Me }) {
  const t = useTranslations('grw');
  const [cap, setCap] = useState('');
  const res = useResource<Prompt[]>(`/ai/prompts${cap ? `?capability=${cap}` : ''}`);
  const act = useAction();
  const [form, setForm] = useState(blankPrompt);
  const [editing, setEditing] = useState<string | null>(null);
  const share = can(me.roles, 'template:manage');
  if (res.error) return <Failed error={res.error} />;
  if (!res.data) return <Loading as="split" />;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      title: form.title,
      capability: form.capability,
      body: form.body,
      language: form.language,
      platform: form.platform || null,
      tags: form.tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      shared: form.shared,
    };
    if (
      await act.run(
        editing ? `/ai/prompts/${editing}` : '/ai/prompts',
        { method: editing ? 'PUT' : 'POST', body },
        t('promptSaved'),
      )
    ) {
      setForm(blankPrompt);
      setEditing(null);
      void res.reload();
    }
  };
  const remove = async (id: string) => {
    if ((await act.run(`/ai/prompts/${id}`, { method: 'DELETE' }, t('promptDeleted'))) !== null)
      void res.reload();
  };
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{t('prompts')}</CardTitle>
          <div className="flex items-center gap-2">
            <Label htmlFor="pl-cap">{t('tool')}</Label>
            <SelectField
              id="pl-cap"
              className="h-9 w-auto"
              value={cap}
              onChange={(e) => setCap(e.target.value)}
            >
              <option value="">{t('all')}</option>
              {CAPS.map((c) => (
                <option key={c} value={c}>
                  {t(`cap.${c}` as never)}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
        {res.data.length ? (
          <ul className="mt-2 flex flex-col gap-2">
            {res.data.map((p) => (
              <Card as="li" variant="item" key={p.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b>{p.title}</b>
                  <span className="flex gap-1">
                    <Badge tone="navy">{t(`cap.${p.capability}` as never)}</Badge>
                    <Badge tone="info">{t(`lang.${p.language}` as never)}</Badge>
                    {p.shared ? <Badge tone="ok">{t('shared')}</Badge> : null}
                  </span>
                </div>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-ink-soft">{p.body}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-faint">
                  <span>{t('usedTimes', { n: p.uses })}</span>
                  {p.mine || (p.shared && share) ? (
                    <span className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(p.id);
                          setForm({
                            title: p.title,
                            capability: p.capability,
                            body: p.body,
                            language: p.language,
                            platform: p.platform ?? '',
                            tags: p.tags.join(', '),
                            shared: p.shared,
                          });
                        }}
                        aria-label={t('editNamed', { name: p.title })}
                      >
                        {t('edit')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={act.busy}
                        onClick={() => void remove(p.id)}
                        aria-label={t('removeNamed', { name: p.title })}
                      >
                        {t('remove')}
                      </Button>
                    </span>
                  ) : null}
                </div>
              </Card>
            ))}
          </ul>
        ) : (
          <Empty>{t('noPrompts')}</Empty>
        )}
      </Card>
      <Card>
        <CardTitle>{editing ? t('editPrompt') : t('newPrompt')}</CardTitle>
        <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={(e) => void save(e)}>
          <Field label={t('title')} htmlFor="pr-title">
            <Input
              id="pr-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              maxLength={120}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('tool')} htmlFor="pr-cap">
              <SelectField
                id="pr-cap"
                value={form.capability}
                onChange={(e) => setForm({ ...form, capability: e.target.value })}
              >
                {CAPS.map((c) => (
                  <option key={c} value={c}>
                    {t(`cap.${c}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <LangSelect
              id="pr-lang"
              value={form.language}
              onChange={(v) => setForm({ ...form, language: v })}
              label={t('language')}
            />
          </div>
          <Field label={t('promptText')} htmlFor="pr-body" hint={t('promptHint')}>
            <Textarea
              id="pr-body"
              className="min-h-28 bg-card"
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              maxLength={4000}
              required
            />
          </Field>
          <Field label={t('tags')} htmlFor="pr-tags" hint={t('tagsHint')}>
            <Input
              id="pr-tags"
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
            />
          </Field>
          {share ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.shared}
                onCheckedChange={(checked) => setForm({ ...form, shared: checked === true })}
              />
              {t('shareWithOrg')}
            </label>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={act.busy}>
              {t('save')}
            </Button>
            {editing ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditing(null);
                  setForm(blankPrompt);
                }}
              >
                {t('cancel')}
              </Button>
            ) : null}
          </div>
          <ActionResult error={act.error} />
        </form>
      </Card>
    </div>
  );
}
