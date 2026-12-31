'use client';
import { Pencil } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { applyDocument, newDocument, type Format } from '@md/creative-library/shared';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { PREF, readCookie } from '@/lib/cookies';
import {
  LANG_LABEL,
  setCurrent,
  useCurrent,
  type Design,
  type Lang,
  type StudioMeta,
  type TemplateSummary,
} from '@/lib/studio';
import type { Me } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Field } from '@/components/ui/label';
import { FrameView, useWidth } from '@/components/studio/frame-view';
import { formatOf, useMeta, useTemplate } from '@/components/studio/data';
import { allowed, Chips, Notice, Steps, useRun } from '@/components/studio/ui';
import { Empty, Failed, Loading } from '../states';
import { useResource } from '../use-resource';

const lowBandwidth = () => readCookie(PREF.lowBandwidth) === '1';

/** Thumbnail of a master in its first (or chosen) format, rendered only when it scrolls into view. */
export function TemplateThumb({
  code,
  format,
  width,
  lang = 'en',
}: {
  code: string;
  format?: string;
  width: number;
  lang?: Lang;
}) {
  const t = useTranslations('cs');
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || lowBandwidth()) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const { data } = useTemplate(seen ? code : null);
  const view = useMemo(() => {
    if (!data) return null;
    const f = formatOf(data, format ?? data.thumbFormat);
    const doc = newDocument(
      data.master,
      { fm: Object.fromEntries(data.formats.map((x) => [x.id, x])) },
      { format: f.id, lang },
    );
    return { master: applyDocument(data.master, doc), format: f, lang: doc.lang, variant: doc.variant };
  }, [data, format, lang]);
  return (
    <div ref={box} style={{ width, minHeight: Math.round(width * 1.25) }} className="grid place-items-center">
      {view ? (
        <FrameView
          master={view.master}
          format={view.format}
          frame={0}
          lang={view.lang}
          variant={view.variant}
          width={Math.min(width, Math.round((width * 1.25 * view.format.W) / view.format.H))}
          label={data?.master.alt_text[view.lang as Lang] ?? data?.name ?? code}
        />
      ) : (
        <span className="text-xs text-ink-faint">
          {lowBandwidth() ? t('thumbOffLowBandwidth') : t('loadingPreview')}
        </span>
      )}
    </div>
  );
}

/** Creates a design from a template and opens it in the Canvas Editor. */
function useCreateDesign() {
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations('cs');
  const r = useRun();
  const create = (body: {
    templateCode: string;
    format?: string;
    lang?: Lang;
    campaign?: string;
    name?: string;
  }) =>
    r.run(async () => {
      const d = await api<Design>('/studio/designs', { method: 'POST', body });
      setCurrent('design', d.id);
      setCurrent('template', body.templateCode);
      router.push(`/studio/canvas-editor?design=${d.id}&from=${pathname}`);
      return d;
    }, t('designCreated'));
  return { ...r, create };
}

// ── Start Wizard ─────────────────────────────────────────────────────────────────────────────────────────────────
const GOALS: { act: string; key: string }[] = [
  { act: 'A9', key: 'promote' },
  { act: 'A11', key: 'boost' },
  { act: 'A10', key: 'event' },
  { act: 'A6', key: 'result' },
  { act: 'A3', key: 'tip' },
  { act: 'A17', key: 'hire' },
];

/** Creative Studio › Start Wizard: goal, unit and activity, platforms and language, template, then the editor. */
export function StartWizard({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const { meta, error } = useMeta();
  const [step, setStep] = useState(0);
  const [act, setAct] = useState('');
  const [unit, setUnit] = useState('');
  const [offer, setOffer] = useState('');
  const [family, setFamily] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const [campaign, setCampaign] = useState('');
  const c = useCreateDesign();
  const q = new URLSearchParams({ limit: '24' });
  if (unit) q.set('unit', unit);
  if (act) q.set('act', act);
  if (offer) q.set('offer', offer);
  if (family) q.set('family', family);
  q.set('lang', lang);
  const list = useResource<{ total: number; items: TemplateSummary[] }>(
    step >= 1 ? `/studio/templates?${q}` : null,
  );
  if (error) return <Failed error={error} />;
  if (!meta) return <Loading as="cards" />;
  const canCreate = allowed(me, 'design:create');
  const steps = [
    t('wiz.goal'),
    t('wiz.unit'),
    t('wiz.platforms'),
    t('wiz.template'),
    t('wiz.personalise'),
    t('wiz.check'),
  ].map((label) => ({ label }));
  const acts = meta.activities;
  const fmtFor = (s: TemplateSummary) =>
    family
      ? (s.formats.find((f) => meta.formats.find((x) => x.id === f)?.family === family) ?? s.thumbFormat)
      : s.thumbFormat;
  return (
    <div className="flex flex-col gap-4">
      <Steps steps={steps} at={step} />
      {!canCreate ? <Notice msg={{ tone: 'info', text: t('readOnlyStudio') }} /> : null}
      {step === 0 ? (
        <Card>
          <CardTitle>{t('wiz.goalQ')}</CardTitle>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {GOALS.filter((g) => acts.some((a) => a.id === g.act)).map((g) => (
              <Button
                variant="outline"
                key={g.act}
                aria-pressed={act === g.act}
                onClick={() => {
                  setAct(g.act);
                  setStep(1);
                }}
                className="h-auto flex-col items-start gap-0 p-3 text-left whitespace-normal aria-pressed:border-primary aria-pressed:bg-accent"
              >
                <b className="block text-sm text-foreground">{t(`goal.${g.key}` as never)}</b>
                <span className="text-xs text-ink-soft">
                  {g.act} · {acts.find((a) => a.id === g.act)?.name}
                </span>
              </Button>
            ))}
          </div>
          <div className="mt-3 max-w-md">
            <Field label={t('wiz.otherActivity')} htmlFor="wiz-act">
              <SelectField
                id="wiz-act"
                value={act}
                onChange={(e) => {
                  setAct(e.target.value);
                  if (e.target.value) setStep(1);
                }}
              >
                <option value="">{t('choose')}</option>
                {acts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} · {a.name}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
        </Card>
      ) : null}
      {step === 1 ? (
        <Card>
          <CardTitle>{t('wiz.unitQ')}</CardTitle>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <Field label={meta.kind === 'client' ? t('client') : t('unit')} htmlFor="wiz-unit">
              <SelectField id="wiz-unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="">{t('any')}</option>
                {meta.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('activity')} htmlFor="wiz-act2">
              <SelectField id="wiz-act2" value={act} onChange={(e) => setAct(e.target.value)}>
                <option value="">{t('any')}</option>
                {acts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} · {a.name}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('offer')} htmlFor="wiz-offer">
              <SelectField id="wiz-offer" value={offer} onChange={(e) => setOffer(e.target.value)}>
                <option value="">{t('any')}</option>
                {meta.offers.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
          <p className="mt-2 text-xs text-ink-soft" aria-live="polite">
            {list.data ? t('matching', { n: list.data.total }) : ''}
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="outline" onClick={() => setStep(0)}>
              {t('back')}
            </Button>
            <Button onClick={() => setStep(2)}>{t('next')}</Button>
          </div>
        </Card>
      ) : null}
      {step === 2 ? (
        <Card>
          <CardTitle>{t('wiz.platformsQ')}</CardTitle>
          <div className="mt-3 flex flex-col gap-3">
            <Chips
              label={t('formatFamily')}
              options={[
                { id: '', label: t('any') },
                ...meta.families.map((f) => ({ id: f.id, label: f.name })),
              ]}
              value={[family]}
              onChange={([v]) => setFamily(v ?? '')}
            />
            <Chips
              label={t('language')}
              options={(['en', 'fr', 'pcm'] as Lang[]).map((l) => ({ id: l, label: LANG_LABEL[l] }))}
              value={[lang]}
              onChange={([v]) => setLang(v ?? 'en')}
            />
            <p className="text-xs text-ink-soft" aria-live="polite">
              {list.data ? t('matching', { n: list.data.total }) : ''}
            </p>
            {lang === 'pcm' ? <p className="text-xs text-ink-soft">{t('pidginNote')}</p> : null}
          </div>
          <div className="mt-3 flex gap-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              {t('back')}
            </Button>
            <Button onClick={() => setStep(3)}>{t('wiz.chooseTemplate')}</Button>
          </div>
        </Card>
      ) : null}
      {step === 3 ? (
        <Card>
          <CardTitle>{t('wiz.templateQ')}</CardTitle>
          <div className="mt-3 max-w-md">
            <Field label={t('campaignName')} htmlFor="wiz-campaign" hint={t('campaignHint')}>
              <Input
                id="wiz-campaign"
                value={campaign}
                maxLength={80}
                onChange={(e) => setCampaign(e.target.value)}
              />
            </Field>
          </div>
          <Notice msg={c.msg} />
          {list.loading && !list.data ? <Loading as="tiles" /> : null}
          {list.error ? <Failed error={list.error} /> : null}
          {list.data && !list.data.items.length ? <Empty>{t('noTemplatesMatch')}</Empty> : null}
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {list.data?.items.map((s) => (
              <li key={s.id}>
                <Card className="flex h-full flex-col gap-2 p-3">
                  <TemplateThumb
                    code={s.id}
                    format={fmtFor(s)}
                    width={200}
                    lang={s.langs.includes(lang) ? lang : 'en'}
                  />
                  <b className="text-sm text-foreground">{s.name}</b>
                  <span className="tabular-nums text-xs text-ink-faint">{s.id}</span>
                  <p className="line-clamp-2 text-xs text-ink-soft">{s.headline}</p>
                  <Button
                    className="mt-auto"
                    size="sm"
                    disabled={!canCreate || c.busy}
                    onClick={() =>
                      void c.create({
                        templateCode: s.id,
                        format: fmtFor(s),
                        lang: s.langs.includes(lang) ? lang : 'en',
                        ...(campaign.trim() ? { campaign: campaign.trim() } : {}),
                      })
                    }
                  >
                    {t('useTemplateNamed', { name: s.id })}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <Button variant="outline" onClick={() => setStep(2)}>
              {t('back')}
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

// ── Template Library ─────────────────────────────────────────────────────────────────────────────────────────────
export function TemplateLibrary({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const { meta, error } = useMeta();
  const [f, setF] = useState({ unit: '', act: '', family: '', offer: '', funnel: '', lang: '', q: '' });
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const h = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q })), 300);
    return () => clearTimeout(h);
  }, [q]);
  const params = new URLSearchParams({ limit: '24', offset: String(offset) });
  for (const [k, v] of Object.entries(f)) if (v) params.set(k, v);
  const list = useResource<{ total: number; items: TemplateSummary[] }>(`/studio/templates?${params}`);
  const c = useCreateDesign();
  const router = useRouter();
  if (error) return <Failed error={error} />;
  if (!meta) return <Loading as="tiles" />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setOffset(0);
    setF({ ...f, [k]: e.target.value });
  };
  const sel = (k: keyof typeof f, label: string, opts: { id: string; name: string }[]) => (
    <Field label={label} htmlFor={`lib-${k}`}>
      <SelectField id={`lib-${k}`} value={f[k]} onChange={set(k)}>
        <option value="">{t('any')}</option>
        {opts.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </SelectField>
    </Field>
  );
  const canCreate = allowed(me, 'design:create');
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">
        {meta.kind === 'client'
          ? t('libraryIntroClient', { n: meta.total })
          : t('libraryIntro', { n: meta.total })}
      </p>
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <Field label={t('search')} htmlFor="lib-q">
            <Input
              id="lib-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('searchHint')}
            />
          </Field>
          {sel('unit', meta.kind === 'client' ? t('client') : t('unit'), meta.units)}
          {sel(
            'act',
            t('activity'),
            meta.activities.map((a) => ({ id: a.id, name: `${a.id} · ${a.name}` })),
          )}
          {sel('family', t('formatFamily'), meta.families)}
          {sel(
            'offer',
            t('offer'),
            meta.offers.map((o) => ({ id: o, name: o })),
          )}
          {sel(
            'funnel',
            t('funnel'),
            meta.funnels.map((o) => ({
              id: o,
              name: t.has(`funnelName.${o}` as never) ? t(`funnelName.${o}` as never) : o,
            })),
          )}
          {sel(
            'lang',
            t('language'),
            (['en', 'fr', 'pcm'] as Lang[]).map((l) => ({ id: l, name: LANG_LABEL[l] })),
          )}
        </div>
      </Card>
      <Notice msg={c.msg} />
      {list.error ? <Failed error={list.error} /> : null}
      {list.loading && !list.data ? <Loading as="tiles" /> : null}
      {list.data ? (
        <>
          <p className="text-sm text-ink-soft" aria-live="polite">
            {t('showing', {
              from: list.data.total ? offset + 1 : 0,
              to: Math.min(offset + 24, list.data.total),
              total: list.data.total,
            })}
          </p>
          {!list.data.items.length ? <Empty>{t('noTemplatesMatch')}</Empty> : null}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {list.data.items.map((s) => (
              <li key={s.id}>
                <Card className="flex h-full flex-col gap-2 p-3">
                  <TemplateThumb code={s.id} format={s.thumbFormat} width={220} />
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge tone="navy">{s.act}</Badge>
                    <Badge tone="info">{s.funnel}</Badge>
                    {s.langs.map((l) => (
                      <Badge key={l} tone="ok">
                        {l.toUpperCase()}
                      </Badge>
                    ))}
                  </div>
                  <b className="text-sm text-foreground">{s.name}</b>
                  <span className="tabular-nums text-xs text-ink-faint">
                    {s.id} · v{s.version} · {t('nFormats', { n: s.formats.length })}
                  </span>
                  <p className="line-clamp-2 text-xs text-ink-soft">{s.headline}</p>
                  <div className="mt-auto flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCurrent('template', s.id);
                        router.push(`/studio/template-detail?template=${s.id}`);
                      }}
                    >
                      {t('details')}
                    </Button>
                    <Button
                      size="sm"
                      disabled={!canCreate || c.busy}
                      onClick={() => void c.create({ templateCode: s.id, format: s.thumbFormat })}
                      aria-label={t('editTemplateNamed', { name: s.id })}
                    >
                      <Pencil aria-hidden />
                      {t('editTemplate')}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - 24))}
            >
              {t('previous')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offset + 24 >= list.data.total}
              onClick={() => setOffset(offset + 24)}
            >
              {t('next')}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}

// ── Template Detail ──────────────────────────────────────────────────────────────────────────────────────────────
export function TemplateDetail({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  const { id: code, ready } = useCurrent('template');
  const { data, error, loading } = useTemplate(code);
  const [format, setFormat] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const [variant, setVariant] = useState<string>('');
  const [frame, setFrame] = useState(0);
  const [boxRef, boxW] = useWidth<HTMLDivElement>(420);
  const c = useCreateDesign();
  const router = useRouter();
  const view = useMemo(() => {
    if (!data) return null;
    const f: Format = formatOf(data, format || data.thumbFormat);
    const doc = newDocument(
      data.master,
      { fm: Object.fromEntries(data.formats.map((x) => [x.id, x])) },
      { format: f.id, lang, ...(variant ? { variant: variant as 'light' } : {}) },
    );
    return { master: applyDocument(data.master, doc), f, doc };
  }, [data, format, lang, variant]);
  if (!ready) return <Loading as="split" />;
  if (!code)
    return (
      <Empty>
        {t('noTemplateOpen')}{' '}
        <Link className="text-info underline" href="/studio/template-library">
          {t('openLibrary')}
        </Link>
      </Empty>
    );
  if (error) return <Failed error={error} />;
  if (loading || !data || !view) return <Loading as="split" />;
  const m = data.master;
  const frames = view.f.frames.length;
  const photoSlots = m.slots.filter((s) => s.type === 'photo');
  const textSlots = m.slots.filter((s) => s.type === 'text');
  const sb = m.storybrand as Record<string, string | string[] | undefined>;
  const approvals = Object.entries(m.approval) as [
    string,
    { date?: string; by?: string; decision?: string },
  ][];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <Button
          disabled={!allowed(me, 'design:create') || c.busy}
          onClick={() =>
            void c.create({ templateCode: m.id, format: view.f.id, lang: view.doc.lang as Lang })
          }
        >
          <Pencil aria-hidden />
          {t('editTemplate')}
        </Button>
        {view.f.fam === 'video' || m.formats.some((x) => x.startsWith('video-')) ? (
          <Button
            variant="outline"
            onClick={() => {
              setCurrent('template', m.id);
              router.push(`/video/video-wizard?template=${m.id}`);
            }}
          >
            {t('makeVideo')}
          </Button>
        ) : null}
      </div>
      <Notice msg={c.msg} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{data.name}</CardTitle>
            <span className="tabular-nums text-xs text-ink-faint">
              {m.id} · v{m.version}
            </span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label={t('format')} htmlFor="td-format">
              <SelectField
                id="td-format"
                value={view.f.id}
                onChange={(e) => {
                  setFormat(e.target.value);
                  setFrame(0);
                }}
              >
                {data.formats.map((x) => (
                  <option key={x.id} value={x.id}>
                    {(x.label as string | undefined) ?? x.id} · {x.W}×{x.H}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('language')} htmlFor="td-lang">
              <SelectField
                id="td-lang"
                value={view.doc.lang}
                onChange={(e) => setLang(e.target.value as Lang)}
              >
                {m.langs.map((l) => (
                  <option key={l} value={l}>
                    {LANG_LABEL[l]}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('colourVariant')} htmlFor="td-variant">
              <SelectField
                id="td-variant"
                value={view.doc.variant}
                onChange={(e) => setVariant(e.target.value)}
              >
                {(m.kit ? ['kit-light', 'kit-dark'] : ['light', 'navy']).map((v) => (
                  <option key={v} value={v}>
                    {t(`variant.${v}` as never)}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
          {frames > 1 ? (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <Button size="sm" variant="outline" disabled={frame === 0} onClick={() => setFrame(frame - 1)}>
                {t('previous')}
              </Button>
              <span aria-live="polite">{t('frameOf', { n: frame + 1, total: frames })}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={frame >= frames - 1}
                onClick={() => setFrame(frame + 1)}
              >
                {t('next')}
              </Button>
            </div>
          ) : null}
          <div ref={boxRef} className="mt-3 flex justify-center">
            <FrameView
              master={view.master}
              format={view.f}
              frame={Math.min(frame, frames - 1)}
              lang={view.doc.lang}
              variant={view.doc.variant}
              width={Math.min(boxW, Math.round((560 * view.f.W) / view.f.H))}
              label={m.alt_text[view.doc.lang] ?? data.name}
            />
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle>{t('aboutTemplate')}</CardTitle>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ink-soft">{m.kit ? t('client') : t('unit')}</dt>
              <dd>{data.unitName}</dd>
              <dt className="text-ink-soft">{t('activity')}</dt>
              <dd>
                {m.act} · {data.activityName}
              </dd>
              <dt className="text-ink-soft">{t('funnel')}</dt>
              <dd>{m.funnel}</dd>
              <dt className="text-ink-soft">{t('offer')}</dt>
              <dd>{m.oname}</dd>
              <dt className="text-ink-soft">{t('languages')}</dt>
              <dd>{m.langs.map((l) => LANG_LABEL[l]).join(', ')}</dd>
              <dt className="text-ink-soft">{t('owner')}</dt>
              <dd>{m.owner}</dd>
              <dt className="text-ink-soft">{t('whenToUse')}</dt>
              <dd>{String((m.usage as { when?: string }).when ?? '')}</dd>
            </dl>
          </Card>
          <Card>
            <CardTitle>{t('storyBrand')}</CardTitle>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {(['character', 'problem', 'cta_direct', 'cta_transitional'] as const).map((k) =>
                sb[k] ? (
                  <div key={k} className="contents">
                    <dt className="text-ink-soft">{t(`sb.${k}`)}</dt>
                    <dd>{Array.isArray(sb[k]) ? (sb[k] as string[]).join(' · ') : sb[k]}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </Card>
          <Card>
            <CardTitle>{t('editableAndLocked')}</CardTitle>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {textSlots.map((s) => (
                <li key={s.key}>
                  <b>{t.has(`role.${s.key}` as never) ? t(`role.${s.key}` as never) : s.key}</b>{' '}
                  <span className="text-ink-soft">
                    {s.max_chars ? t('maxChars', { n: s.max_chars }) : ''}
                  </span>
                </li>
              ))}
              {photoSlots.map((s) => (
                <li key={s.key}>
                  <b>{t('photoSlot', { key: s.key })}</b> <span className="text-ink-soft">{s.shot}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm">
              <b>{t('locked')}:</b>{' '}
              {m.locked.map((l) => (t.has(`lock.${l}` as never) ? t(`lock.${l}` as never) : l)).join(', ')}
            </p>
          </Card>
          <Card>
            <CardTitle>{t('approvals')}</CardTitle>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {approvals.map(([k, a]) => (
                <li key={k}>
                  <b>{a.decision ?? k}</b> · <span className="text-ink-soft">{a.by}</span>{' '}
                  <span className="tabular-nums text-xs text-ink-faint">{a.date}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-soft">
              {t('auditLine', { renders: m.renders, fails: m.fails })} · {t('alt')}:{' '}
              {m.alt_text[locale === 'fr' ? 'fr' : 'en']}
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ── Campaign Kits ────────────────────────────────────────────────────────────────────────────────────────────────
export function CampaignKits({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const { meta, error } = useMeta();
  const [open, setOpen] = useState<string | null>(null);
  const [campaign, setCampaign] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const r = useRun();
  const [made, setMade] = useState<{
    campaign: string;
    designs: { id: string; name: string; templateCode: string | null }[];
  } | null>(null);
  if (error) return <Failed error={error} />;
  if (!meta) return <Loading as="cards" />;
  if (!meta.kits.length) return <Empty>{t('noKits')}</Empty>;
  const canCreate = allowed(me, 'design:create');
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">{t('kitsIntro')}</p>
      <Notice msg={r.msg} />
      {made ? (
        <Card>
          <CardTitle>{t('kitDesignsMade', { n: made.designs.length, campaign: made.campaign })}</CardTitle>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {made.designs.map((d) => (
              <li key={d.id}>
                <Link
                  className="text-info underline"
                  href={`/studio/canvas-editor?design=${d.id}&from=/studio/campaign-kits`}
                  onClick={() => setCurrent('design', d.id)}
                >
                  {d.name}
                </Link>{' '}
                <span className="tabular-nums text-xs text-ink-faint">{d.templateCode}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {meta.kits.map((k: StudioMeta['kits'][number]) => (
          <Card key={k.id}>
            <div className="flex items-start justify-between gap-2">
              <CardTitle>{k.name}</CardTitle>
              <Badge tone="navy">{t('weeks', { n: k.weeks })}</Badge>
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              {k.offer} · {k.goal}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              {t('budget')}: {k.budget} · KPIs: {k.kpis.join(', ')}
            </p>
            <ol className="mt-2 flex flex-col gap-1 text-sm">
              {k.flights.map((f) => (
                <li key={`${f.when}-${f.stage}`}>
                  <b>{f.when}</b> · {f.stage}{' '}
                  <span className="tabular-nums text-xs text-ink-faint">{f.templates.join(', ')}</span>
                </li>
              ))}
            </ol>
            {open === k.id ? (
              <form
                method="post"
                className="mt-3 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void r
                    .run(
                      () =>
                        api<{
                          campaign: string;
                          designs: { id: string; name: string; templateCode: string | null }[];
                        }>(`/studio/kits/${encodeURIComponent(k.id)}/use`, {
                          method: 'POST',
                          body: { campaign: campaign.trim(), lang },
                        }),
                      t('kitStarted'),
                    )
                    .then((out) => {
                      if (out) {
                        setMade(out);
                        setOpen(null);
                      }
                    });
                }}
              >
                <Field label={t('campaignName')} htmlFor={`kit-c-${k.id}`}>
                  <Input
                    id={`kit-c-${k.id}`}
                    required
                    maxLength={80}
                    value={campaign}
                    onChange={(e) => setCampaign(e.target.value)}
                  />
                </Field>
                <Chips
                  label={t('language')}
                  options={(['en', 'fr', 'pcm'] as Lang[]).map((l) => ({ id: l, label: LANG_LABEL[l] }))}
                  value={[lang]}
                  onChange={([v]) => setLang(v ?? 'en')}
                />
                <div className="flex gap-2">
                  <Button type="submit" disabled={r.busy || !campaign.trim()}>
                    {t('createKitDesigns')}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setOpen(null)}>
                    {t('cancel')}
                  </Button>
                </div>
              </form>
            ) : (
              <Button className="mt-3" size="sm" disabled={!canCreate} onClick={() => setOpen(k.id)}>
                {t('startCampaign')}
              </Button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
