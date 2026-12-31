'use client';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
  EDITABLE_LISTS,
  EDITABLE_ROLES,
  noteColours,
  PALETTE,
  type DesignDocument,
  type OverlayNode,
  type PaletteKey,
} from '@md/creative-library/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { LANG_LABEL, setCurrent, UNDO_STEPS, type Design, type Lang, type MediaAsset } from '@/lib/studio';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Textarea } from '@/components/ui/textarea';
import { Field, Label } from '@/components/ui/label';
import type { DoodleTool } from '@/components/studio/doodle-stage';
import { FrameView, useWidth } from '@/components/studio/frame-view';
import { usePhotoUrls } from '@/components/studio/data';
import { PhotoPicker } from '@/components/studio/photo-picker';
import { useDesign, useUndoKeys } from '@/components/studio/use-design';
import { allowed, Chips, NeedDesign, Notice, useRun } from '@/components/studio/ui';
import { Failed, Loading, useDate } from '../states';

type D = ReturnType<typeof useDesign>;

function SaveState({ d }: { d: D }) {
  const t = useTranslations('cs');
  const tone = d.saveState === 'error' ? 'bad' : d.saveState === 'saved' ? 'ok' : 'info';
  return (
    <Badge tone={tone} role="status" aria-live="polite">
      {t(`saveState.${d.saveState}`)}
    </Badge>
  );
}

function Toolbar({ d, me, children }: { d: D; me: Me; children?: React.ReactNode }) {
  const t = useTranslations('cs');
  const canEdit = allowed(me, 'design:edit');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={!canEdit || !d.canUndo} onClick={d.undo} title="Ctrl+Z">
        {t('undo')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!canEdit || !d.canRedo}
        onClick={d.redo}
        title="Ctrl+Shift+Z"
      >
        {t('redo')}
      </Button>
      <SaveState d={d} />
      <span className="text-xs text-ink-faint">{t('autosaveNote', { n: UNDO_STEPS })}</span>
      <span className="ml-auto flex flex-wrap gap-2">{children}</span>
    </div>
  );
}

/** Frame chooser for multi-frame formats (carousels, documents, video cards). */
function FramePicker({ n, frame, setFrame }: { n: number; frame: number; setFrame: (i: number) => void }) {
  const t = useTranslations('cs');
  if (n < 2) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      <Button size="sm" variant="outline" disabled={frame === 0} onClick={() => setFrame(frame - 1)}>
        {t('previous')}
      </Button>
      <span aria-live="polite">{t('frameOf', { n: frame + 1, total: n })}</span>
      <Button size="sm" variant="outline" disabled={frame >= n - 1} onClick={() => setFrame(frame + 1)}>
        {t('next')}
      </Button>
    </div>
  );
}

// ── Canvas Editor ────────────────────────────────────────────────────────────────────────────────────────────────
export function CanvasEditor({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const d = useDesign();
  const [frame, setFrame] = useState(0);
  const [picking, setPicking] = useState<string | null>(null);
  const [boxRef, boxW] = useWidth<HTMLDivElement>(480);
  const [tick, setTick] = useState(0);
  const photos = usePhotoUrls(d.doc?.photos ?? {}, tick);
  const r = useRun();
  const router = useRouter();
  const date = useDate();
  useUndoKeys(d.undo, d.redo);
  const [name, setName] = useState('');
  useEffect(() => setName(d.design?.name ?? ''), [d.design?.name]);
  if (!d.ready) return <Loading as="split" />;
  if (!d.id) return <NeedDesign />;
  if (d.error) return <Failed error={d.error} />;
  if (d.loading || !d.doc || !d.view || !d.template || !d.design) return <Loading as="split" />;
  const doc = d.doc;
  const m = d.template.master;
  const content = m.content[doc.lang] ?? m.content.en;
  const canEdit = allowed(me, 'design:edit');
  const limits = new Map(m.slots.filter((s) => s.type === 'text').map((s) => [s.key, s.max_chars]));
  const roles = (EDITABLE_ROLES as readonly string[]).filter((k) => typeof content[k] === 'string');
  const lists = (EDITABLE_LISTS as readonly string[]).filter((k) => Array.isArray(content[k]));
  const photoSlots = m.slots.filter((s) => s.type === 'photo');
  const abs = content.variants ?? [];
  const value = (k: string) => {
    const v = doc.fields[k];
    return typeof v === 'string' ? v : String(content[k] ?? '');
  };
  const listValue = (k: string) => {
    const v = doc.fields[k];
    return Array.isArray(v) ? v : ((content[k] as string[] | undefined) ?? []);
  };
  const set = (patch: Partial<DesignDocument>, group?: string) =>
    d.update((x) => ({ ...x, ...patch }), group);
  const setField = (k: string, v: string | string[]) =>
    d.update((x) => ({ ...x, fields: { ...x.fields, [k]: v } }), `field:${k}`);
  const resetField = (k: string) =>
    d.update((x) => {
      const { [k]: _drop, ...rest } = x.fields;
      void _drop;
      return { ...x, fields: rest };
    });
  const pick = (slot: string, a: MediaAsset) => {
    d.update((x) => ({ ...x, photos: { ...x.photos, [slot]: a.id } }));
    setPicking(null);
    if (a.rights.consent !== true) d.setMsg({ tone: 'warn', text: t('photoNeedsConsent', { name: a.name }) });
  };
  const frames = d.view.format.frames.length;
  const width = Math.min(boxW, Math.round((640 * d.view.format.W) / d.view.format.H));
  return (
    <div className="flex flex-col gap-3" onBlur={d.onBlur}>
      <Toolbar d={d} me={me}>
        <Button
          size="sm"
          variant="outline"
          disabled={r.busy || !allowed(me, 'design:create')}
          onClick={() =>
            void r.run(async () => {
              await d.flush();
              const c = await api<Design>(`/studio/designs/${d.id}/duplicate`, { method: 'POST' });
              setCurrent('design', c.id);
              router.push(`/studio/canvas-editor?design=${c.id}`);
            }, t('duplicated'))
          }
        >
          {t('duplicate')}
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link href="/studio/doodle-tools">{t('openDoodle')}</Link>
        </Button>
        <Button size="sm" onClick={() => void d.flush().then(() => router.push('/studio/brand-check'))}>
          {t('nextBrandCheck')}
        </Button>
      </Toolbar>
      <Notice msg={d.msg} />
      <Notice msg={r.msg} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card>
          <p className="mb-2 text-xs text-ink-soft">
            {t('editorLockedNote')} <b>{m.id}</b> ·{' '}
            {m.locked.map((l) => (t.has(`lock.${l}` as never) ? t(`lock.${l}` as never) : l)).join(', ')}
          </p>
          <FramePicker n={frames} frame={Math.min(frame, frames - 1)} setFrame={setFrame} />
          <div ref={boxRef} className="mt-2 flex justify-center">
            <FrameView
              master={d.view.master}
              format={d.view.format}
              frame={Math.min(frame, frames - 1)}
              lang={doc.lang}
              variant={doc.variant}
              photos={photos.map}
              overlay={doc.overlay[String(Math.min(frame, frames - 1))] ?? []}
              width={width}
              label={m.alt_text[doc.lang] ?? d.design.name}
            />
          </div>
        </Card>
        <div className="flex flex-col gap-3">
          <Card>
            <CardTitle>{t('design')}</CardTitle>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Field label={t('designName')} htmlFor="ed-name">
                <Input
                  id="ed-name"
                  value={name}
                  maxLength={120}
                  disabled={!canEdit}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => {
                    if (name.trim() && name !== d.design?.name)
                      void r.run(() => d.saveMeta({ name: name.trim() }));
                  }}
                />
              </Field>
              <Field label={t('format')} htmlFor="ed-format">
                <SelectField
                  id="ed-format"
                  value={doc.format}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setFrame(0);
                    set({ format: e.target.value });
                  }}
                >
                  {d.template.formats.map((f) => (
                    <option key={f.id} value={f.id}>
                      {(f.label as string | undefined) ?? f.id} · {f.W}×{f.H}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('language')} htmlFor="ed-lang">
                <SelectField
                  id="ed-lang"
                  value={doc.lang}
                  disabled={!canEdit}
                  onChange={(e) => set({ lang: e.target.value as Lang, fields: {}, ab: null })}
                >
                  {m.langs.map((l) => (
                    <option key={l} value={l}>
                      {LANG_LABEL[l]}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('colourVariant')} htmlFor="ed-variant">
                <SelectField
                  id="ed-variant"
                  value={doc.variant}
                  disabled={!canEdit}
                  onChange={(e) => set({ variant: e.target.value as DesignDocument['variant'] })}
                >
                  {(m.kit ? ['kit-light', 'kit-dark'] : ['light', 'navy']).map((v) => (
                    <option key={v} value={v}>
                      {t(`variant.${v}` as never)}
                    </option>
                  ))}
                </SelectField>
              </Field>
              {abs.length ? (
                <Field label={t('abVariant')} htmlFor="ed-ab">
                  <SelectField
                    id="ed-ab"
                    value={doc.ab ?? ''}
                    disabled={!canEdit}
                    onChange={(e) => set({ ab: e.target.value || null })}
                  >
                    <option value="">{t('abNone')}</option>
                    {abs.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.key} · {v.label}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              ) : null}
            </div>
            {doc.lang === 'fr' || doc.lang === 'pcm' ? (
              <p className="mt-2 text-xs text-ink-soft">{t('langResetNote')}</p>
            ) : null}
          </Card>
          <Card>
            <CardTitle>{t('text')}</CardTitle>
            <div className="mt-2 flex flex-col gap-3">
              {roles.map((k) => {
                const v = value(k);
                const max = limits.get(k);
                const over = !!max && v.length > max;
                const edited = typeof doc.fields[k] === 'string';
                const label = t.has(`role.${k}` as never) ? t(`role.${k}` as never) : k;
                return (
                  <div key={k} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor={`ed-f-${k}`}>{label}</Label>
                      <span className={cn('tabular-nums text-xs', over ? 'text-bad' : 'text-ink-faint')}>
                        {max ? `${v.length}/${max}` : v.length}
                      </span>
                    </div>
                    {v.length > 60 ? (
                      <Textarea
                        id={`ed-f-${k}`}
                        value={v}
                        disabled={!canEdit}
                        aria-invalid={over}
                        onChange={(e) => setField(k, e.target.value)}
                      />
                    ) : (
                      <Input
                        id={`ed-f-${k}`}
                        value={v}
                        disabled={!canEdit}
                        aria-invalid={over}
                        onChange={(e) => setField(k, e.target.value)}
                      />
                    )}
                    {over ? <p className="text-xs text-bad">{t('tooLong', { n: max ?? 0 })}</p> : null}
                    {edited && canEdit ? (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto self-start p-0 underline"
                        onClick={() => resetField(k)}
                      >
                        {t('backToApproved')}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
              {lists.map((k) => (
                <fieldset key={k} className="flex flex-col gap-1">
                  <legend className="text-[13px] font-semibold text-ink-soft">
                    {t.has(`role.${k}` as never) ? t(`role.${k}` as never) : k}
                  </legend>
                  {listValue(k).map((line, i) => (
                    <Input
                      key={`${k}-${i}`}
                      aria-label={t('listItem', { n: i + 1 })}
                      value={line}
                      maxLength={300}
                      disabled={!canEdit}
                      onChange={(e) => {
                        const next = [...listValue(k)];
                        next[i] = e.target.value;
                        setField(k, next);
                      }}
                    />
                  ))}
                </fieldset>
              ))}
              <p className="text-xs text-ink-soft">{t('copyNote')}</p>
            </div>
          </Card>
          {photoSlots.length ? (
            <Card>
              <CardTitle>{t('photos')}</CardTitle>
              <ul className="mt-2 flex flex-col gap-2">
                {photoSlots.map((s) => {
                  const a = photos.assets[s.key];
                  return (
                    <li key={s.key} className="flex flex-col gap-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <b>
                          {t.has(`slotName.${s.key}` as never)
                            ? t(`slotName.${s.key}` as never)
                            : t('photoSlot', { key: s.key })}
                        </b>
                        {doc.photos[s.key] ? (
                          <Badge tone={a?.rights.consent ? 'ok' : 'warn'}>
                            {a ? a.name : t('loadingShort')}
                          </Badge>
                        ) : (
                          <Badge tone="bad">{t('placeholderStill')}</Badge>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canEdit}
                          onClick={() => setPicking(s.key)}
                        >
                          {doc.photos[s.key] ? t('replacePhoto') : t('choosePhoto')}
                        </Button>
                        {doc.photos[s.key] && canEdit ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              d.update((x) => {
                                const { [s.key]: _drop, ...rest } = x.photos;
                                void _drop;
                                return { ...x, photos: rest };
                              })
                            }
                          >
                            {t('removePhoto')}
                          </Button>
                        ) : null}
                      </div>
                      <p className="text-xs text-ink-soft">{s.shot}</p>
                      {a && a.rights.consent !== true && allowed(me, 'media:upload') ? (
                        <ConsentLine
                          asset={a}
                          onDone={() => {
                            setTick((n) => n + 1);
                            // the form closes once consent is on file
                            toast(t('consentSaved'));
                          }}
                        />
                      ) : null}
                      {picking === s.key ? (
                        <PhotoPicker
                          slot={s.key}
                          canUpload={allowed(me, 'media:upload')}
                          onPick={(asset) => pick(s.key, asset)}
                          onClose={() => setPicking(null)}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}
          <Versions
            id={d.design.id}
            version={d.design.version}
            canEdit={canEdit}
            onRestored={() => void d.reload()}
            date={date}
          />
        </div>
      </div>
    </div>
  );
}

/** Records that written consent (and the rights holder) is on file for a photo, from the editor. */
function ConsentLine({ asset, onDone }: { asset: MediaAsset; onDone: () => void }) {
  const t = useTranslations('cs');
  const [holder, setHolder] = useState(asset.rights.holder ?? '');
  const r = useRun();
  return (
    <form
      method="post"
      className="flex flex-wrap items-end gap-2 rounded-md bg-warn-soft p-2"
      onSubmit={(e) => {
        e.preventDefault();
        void r.run(() =>
          api(`/media/library/${asset.id}`, {
            method: 'PATCH',
            body: { rights: { consent: true, holder: holder.trim() || null } },
          }).then(onDone),
        );
      }}
    >
      <p className="w-full text-xs">{t('consentQuestion')}</p>
      <Field label={t('rightsHolder')} htmlFor={`holder-${asset.id}`}>
        <Input
          id={`holder-${asset.id}`}
          value={holder}
          maxLength={200}
          onChange={(e) => setHolder(e.target.value)}
        />
      </Field>
      <Button size="sm" type="submit" disabled={r.busy}>
        {t('consentOnFile')}
      </Button>
      <Notice msg={r.msg} />
    </form>
  );
}

function Versions({
  id,
  version,
  canEdit,
  onRestored,
  date,
}: {
  id: string;
  version: number;
  canEdit: boolean;
  onRestored: () => void;
  date: (d: string) => string;
}) {
  const t = useTranslations('cs');
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ version: number; createdAt: string; createdBy: string | null }[] | null>(
    null,
  );
  const r = useRun();
  useEffect(() => {
    if (open) void api<typeof list>(`/studio/designs/${id}/versions`).then(setList, () => setList([]));
  }, [open, id, version]);
  return (
    <Card>
      <Button
        variant="ghost"
        className="-ml-2 h-auto px-2 py-1 font-semibold text-foreground"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t('versionHistory', { n: version })}
      </Button>
      {open ? (
        <ul className="mt-2 flex max-h-56 flex-col divide-y divide-line overflow-auto text-sm">
          {list?.map((v) => (
            <li key={v.version} className="flex items-center justify-between gap-2 py-1">
              <span>
                v{v.version} · <span className="text-xs text-ink-soft">{date(v.createdAt)}</span>
              </span>
              {v.version !== version && canEdit ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={r.busy}
                  onClick={() =>
                    void r.run(() =>
                      api(`/studio/designs/${id}/versions/${v.version}/restore`, { method: 'POST' }).then(
                        onRestored,
                      ),
                    )
                  }
                >
                  {t('restore')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <Notice msg={r.msg} />
    </Card>
  );
}

// ── Doodle Tools ─────────────────────────────────────────────────────────────────────────────────────────────────
type Tool = DoodleTool;
const TOOL_SIZE: Record<Tool, number> = {
  select: 0,
  pen: 8,
  marker: 22,
  rect: 6,
  ellipse: 6,
  line: 6,
  arrow: 6,
  note: 44,
  eraser: 0,
};
// Konva needs the browser canvas, so the stage loads on the client only.
const DoodleStage = dynamic(() => import('@/components/studio/doodle-stage'), { ssr: false });

/** Creative Studio › Doodle Tools: hand-drawn strokes, sketchy shapes and notes on top of the locked template. */
export function DoodleTools({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const d = useDesign();
  const [frame, setFrame] = useState(0);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<PaletteKey>('navy');
  const [size, setSize] = useState(8);
  const [rough, setRough] = useState(true);
  const [noteText, setNoteText] = useState('');
  const [boxRef, boxW] = useWidth<HTMLDivElement>(480);
  const photos = usePhotoUrls(d.doc?.photos ?? {});
  useUndoKeys(d.undo, d.redo);
  const fi = d.view ? Math.min(frame, d.view.format.frames.length - 1) : 0;
  const nodes = useMemo(() => d.doc?.overlay[String(fi)] ?? [], [d.doc, fi]);
  if (!d.ready) return <Loading as="split" />;
  if (!d.id) return <NeedDesign />;
  if (d.error) return <Failed error={d.error} />;
  if (d.loading || !d.doc || !d.view || !d.template || !d.design) return <Loading as="split" />;
  const canEdit = allowed(me, 'design:edit');
  const fr = d.view.format.frames[fi];
  const W = (fr?.W as number | undefined) ?? d.view.format.W;
  const H = (fr?.H as number | undefined) ?? d.view.format.H;
  const width = Math.min(boxW, Math.round((640 * W) / H));
  const setNodes = (next: OverlayNode[]) =>
    d.update((x) => ({ ...x, overlay: { ...x.overlay, [String(fi)]: next.slice(-300) } }));
  const colours = tool === 'note' ? noteColours : (Object.keys(PALETTE) as PaletteKey[]);
  const tools: { id: Tool; label: string }[] = (
    ['select', 'pen', 'marker', 'rect', 'ellipse', 'line', 'arrow', 'note', 'eraser'] as Tool[]
  ).map((id) => ({
    id,
    label: t(`tool.${id}`),
  }));
  const frames = d.view.format.frames.length;
  return (
    <div className="flex flex-col gap-3" onBlur={d.onBlur}>
      <Toolbar d={d} me={me}>
        <Button size="sm" variant="outline" disabled={!canEdit || !nodes.length} onClick={() => setNodes([])}>
          {t('clearDoodles')}
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link href="/studio/canvas-editor">{t('backToEditor')}</Link>
        </Button>
      </Toolbar>
      <Notice msg={d.msg} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <FramePicker n={frames} frame={fi} setFrame={setFrame} />
          <div ref={boxRef} className="mt-2 flex justify-center">
            <FrameView
              master={d.view.master}
              format={d.view.format}
              frame={fi}
              lang={d.doc.lang}
              variant={d.doc.variant}
              photos={photos.map}
              width={width}
              label={d.template.master.alt_text[d.doc.lang as Lang] ?? d.design.name}
            >
              <DoodleStage
                W={W}
                H={H}
                width={width}
                nodes={nodes}
                tool={tool}
                color={color}
                noteColor={noteColours.includes(color) ? color : 'navy'}
                size={size}
                rough={rough}
                noteText={noteText}
                noteWidth={Math.max(120, W * 0.4)}
                canEdit={canEdit}
                onChange={setNodes}
                label={t('drawingArea')}
              />
            </FrameView>
          </div>
          <p className="mt-2 text-xs text-ink-soft">{t('doodleTip')}</p>
        </Card>
        <div className="flex flex-col gap-3">
          <Card>
            <CardTitle>{t('tools')}</CardTitle>
            <div className="mt-2 flex flex-col gap-3">
              <Chips
                label={t('tools')}
                options={tools.map((x) => ({ ...x, disabled: !canEdit }))}
                value={[tool]}
                onChange={([v]) => {
                  const nt = v ?? 'pen';
                  setTool(nt);
                  if (TOOL_SIZE[nt]) setSize(TOOL_SIZE[nt]);
                  if (nt === 'note' && !noteColours.includes(color)) setColor('navy');
                }}
              />
              <div role="group" aria-label={t('colour')} className="flex flex-wrap gap-2">
                {colours.map((c) => (
                  <Button
                    key={c}
                    variant="outline"
                    size="icon-sm"
                    aria-pressed={color === c}
                    aria-label={t(`palette.${c}`)}
                    title={t(`palette.${c}`)}
                    onClick={() => setColor(c)}
                    className={cn(
                      'rounded-full border-2',
                      color === c ? 'border-ink ring-2 ring-navy' : 'border-line',
                    )}
                    style={{ background: PALETTE[c] }}
                  />
                ))}
              </div>
              {!['note', 'eraser', 'select'].includes(tool) && color === 'blue' ? (
                <p className="text-xs text-ink-soft">{t('blueStrokeOnly')}</p>
              ) : null}
              {tool !== 'select' && tool !== 'eraser' ? (
                <Field label={t('size', { n: size })} htmlFor="dd-size">
                  <Slider
                    id="dd-size"
                    aria-label={t('size', { n: size })}
                    min={tool === 'note' ? 12 : 1}
                    max={tool === 'note' ? 160 : 60}
                    value={[size]}
                    onValueChange={([n]) => setSize(n!)}
                  />
                </Field>
              ) : null}
              {['rect', 'ellipse', 'line', 'arrow'].includes(tool) ? (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={rough} onCheckedChange={(checked) => setRough(checked === true)} />{' '}
                  {t('sketchy')}
                </label>
              ) : null}
              {tool === 'note' ? (
                <Field label={t('noteText')} htmlFor="dd-note" hint={t('noteHint')}>
                  <Input
                    id="dd-note"
                    maxLength={160}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                  />
                </Field>
              ) : null}
            </div>
          </Card>
          <Card>
            <CardTitle>{t('doodlesOnFrame', { n: nodes.length })}</CardTitle>
            <ul className="mt-2 flex max-h-64 flex-col divide-y divide-line overflow-auto text-sm">
              {nodes.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2 py-1">
                  <span>
                    {t(`kind.${n.kind}`)} · {t(`palette.${n.color}`)}
                    {n.kind === 'note' ? ` · “${n.text}”` : ''}
                  </span>
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setNodes(nodes.filter((x) => x.id !== n.id))}
                      aria-label={t('removeDoodle', { kind: t(`kind.${n.kind}`) })}
                    >
                      {t('remove')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {!nodes.length ? <p className="text-sm text-ink-soft">{t('noDoodles')}</p> : null}
            <p className="mt-2 text-xs text-ink-faint">{t('doodleExportNote')}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
