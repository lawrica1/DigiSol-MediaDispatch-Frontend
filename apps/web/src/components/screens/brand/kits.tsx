'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { currentWorkspace } from '@/lib/cookies';
import {
  setCurrent,
  type BrandKit,
  type Design,
  type KitColour,
  type KitFont,
  type MediaAsset,
} from '@/lib/studio';
import type { Me } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { useMeta } from '@/components/studio/data';
import { PhotoPicker } from '@/components/studio/photo-picker';
import { allowed, Notice, useRun } from '@/components/studio/ui';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';

const kitKey = () => `md_brandkit_${currentWorkspace() ?? 'none'}`;
type Patch = Partial<Pick<BrandKit, 'name' | 'colours' | 'fonts' | 'voice' | 'rules' | 'bannedWords'>>;

/** Brand kits of the workspace with the one being edited (default kit first); create, make default, delete. */
function KitShell({
  me,
  children,
}: {
  me: Me;
  children: (
    kit: BrandKit,
    save: (p: Patch, ok?: string) => Promise<unknown>,
    canManage: boolean,
  ) => React.ReactNode;
}) {
  const t = useTranslations('cs');
  const kits = useResource<BrandKit[]>('/brand-kits');
  const [sel, setSel] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : sessionStorage.getItem(kitKey()),
  );
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState(false);
  const r = useRun();
  const canManage = allowed(me, 'brandkit:manage');
  if (kits.error) return <Failed error={kits.error} />;
  if (!kits.data) return <Loading />;
  const kit = kits.data.find((k) => k.id === sel) ?? kits.data[0];
  const choose = (id: string) => {
    sessionStorage.setItem(kitKey(), id);
    setSel(id);
  };
  const create = (
    <form
      method="post"
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void r
          .run(
            () => api<BrandKit>('/brand-kits', { method: 'POST', body: { name: name.trim() } }),
            t('kitCreated'),
          )
          .then(async (k) => {
            if (!k) return;
            setName('');
            await kits.reload();
            choose(k.id);
          });
      }}
    >
      <Field label={t('newKitName')} htmlFor="bk-new">
        <Input id="bk-new" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button className="ml-auto" type="submit" disabled={r.busy || !name.trim()}>
        {t('createKit')}
      </Button>
    </form>
  );
  if (!kit)
    return (
      <div className="flex flex-col gap-3">
        <Empty>{t('noBrandKits')}</Empty>
        {canManage ? <Card>{create}</Card> : null}
        <Notice msg={r.msg} />
      </div>
    );
  const save = (p: Patch, ok?: string) =>
    r.run(
      () => api<BrandKit>(`/brand-kits/${kit.id}`, { method: 'PATCH', body: p }).then(() => kits.reload()),
      ok ?? t('saved'),
    );
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('brandKit')} htmlFor="bk-sel">
            <SelectField id="bk-sel" value={kit.id} onChange={(e) => choose(e.target.value)}>
              {kits.data.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                  {k.isDefault ? ` (${t('default')})` : ''}
                </option>
              ))}
            </SelectField>
          </Field>
          {kit.isDefault ? <Badge tone="ok">{t('defaultKit')}</Badge> : null}
          {!kit.hasLogo ? <Badge tone="warn">{t('noLogoYet')}</Badge> : null}
          {canManage && !kit.isDefault ? (
            <Button
              size="sm"
              variant="outline"
              disabled={r.busy}
              onClick={() =>
                void r.run(
                  () => api(`/brand-kits/${kit.id}/default`, { method: 'POST' }).then(() => kits.reload()),
                  t('nowDefault'),
                )
              }
            >
              {t('makeDefault')}
            </Button>
          ) : null}
          {canManage ? (
            confirm ? (
              <span className="flex items-center gap-2">
                <span className="text-sm text-bad">{t('confirmDeleteKit', { name: kit.name })}</span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    void r.run(async () => {
                      await api(`/brand-kits/${kit.id}`, { method: 'DELETE' });
                      setConfirm(false);
                      sessionStorage.removeItem(kitKey());
                      setSel(null);
                      await kits.reload();
                    }, t('kitDeleted'))
                  }
                >
                  {t('delete')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirm(false)}>
                  {t('cancel')}
                </Button>
              </span>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
                {t('deleteKit')}
              </Button>
            )
          ) : null}
        </div>
        <p className="mt-2 text-xs text-ink-soft">{t('oneDefaultRule')}</p>
        {canManage ? <div className="mt-3 border-t border-line pt-3">{create}</div> : null}
      </Card>
      <Notice msg={r.msg} />
      {children(kit, save, canManage)}
    </div>
  );
}

// ── Logos ────────────────────────────────────────────────────────────────────────────────────────────────────────
const ROLES = ['logo', 'logo-dark', 'icon', 'pattern', 'photo'] as const;

export function Logos({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const [picking, setPicking] = useState<(typeof ROLES)[number] | null>(null);
  const [minPx, setMinPx] = useState('');
  const [space, setSpace] = useState('');
  const r = useRun();
  return (
    <KitShell me={me}>
      {(kit, save, canManage) => (
        <>
          <Card>
            <CardTitle>{t('kitFiles')}</CardTitle>
            {kit.assets.length ? (
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {kit.assets.map((a) => (
                  <li key={a.id} className="flex flex-col gap-1 rounded-md border border-line p-2 text-sm">
                    {a.media?.thumbUrl || a.media?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- presigned storage link
                      <img
                        src={a.media.thumbUrl ?? a.media.url!}
                        alt={a.media.altText ?? a.media.name}
                        className="aspect-video w-full rounded bg-panel object-contain"
                      />
                    ) : (
                      <span className="grid aspect-video place-items-center rounded bg-panel text-xs text-ink-faint">
                        {t('fileGone')}
                      </span>
                    )}
                    <b>{t(`assetRole.${a.role}` as never)}</b>
                    <span className="text-xs text-ink-soft">
                      {a.minSizePx ? t('minSize', { n: a.minSizePx }) : ''}{' '}
                      {a.clearSpace ? `· ${t('clearSpaceN', { n: a.clearSpace })}` : ''}
                    </span>
                    {canManage ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void r.run(
                            () =>
                              api(`/brand-kits/${kit.id}/assets/${a.id}`, { method: 'DELETE' }).then(() =>
                                save({}),
                              ),
                            t('fileRemovedFromKit'),
                          )
                        }
                      >
                        {t('removeFromKit')}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">{t('noKitFiles')}</p>
            )}
            {canManage ? (
              <div className="mt-3 flex flex-wrap items-end justify-end gap-2">
                {ROLES.map((role) => (
                  <Button key={role} size="sm" variant="outline" onClick={() => setPicking(role)}>
                    {t('addRole', { role: t(`assetRole.${role}` as never) })}
                  </Button>
                ))}
              </div>
            ) : null}
            {picking ? (
              <div className="mt-3">
                <PhotoPicker
                  slot={t(`assetRole.${picking}` as never)}
                  canUpload={allowed(me, 'media:upload')}
                  onClose={() => setPicking(null)}
                  onPick={(m: MediaAsset) =>
                    void r
                      .run(
                        () =>
                          api(`/brand-kits/${kit.id}/assets`, {
                            method: 'POST',
                            body: {
                              mediaAssetId: m.id,
                              role: picking,
                              ...(kit.rules.logoMinPx ? { minSizePx: kit.rules.logoMinPx } : {}),
                              ...(kit.rules.clearSpace !== undefined
                                ? { clearSpace: kit.rules.clearSpace }
                                : {}),
                            },
                          }).then(() => save({})),
                        t('addedToKit'),
                      )
                      .then(() => setPicking(null))
                  }
                />
              </div>
            ) : null}
            <Notice msg={r.msg} />
          </Card>
          <Card>
            <CardTitle>{t('logoRules')}</CardTitle>
            <form
              method="post"
              className="mt-2 grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                void save({
                  rules: {
                    ...kit.rules,
                    ...(minPx ? { logoMinPx: Number(minPx) } : {}),
                    ...(space ? { clearSpace: Number(space) } : {}),
                  },
                });
              }}
            >
              <Field label={t('logoMinPx')} htmlFor="bk-min">
                <Input
                  id="bk-min"
                  type="number"
                  min={16}
                  max={2000}
                  placeholder={String(kit.rules.logoMinPx ?? 80)}
                  value={minPx}
                  onChange={(e) => setMinPx(e.target.value)}
                  disabled={!canManage}
                />
              </Field>
              <Field label={t('clearSpace')} htmlFor="bk-space" hint={t('clearSpaceHint')}>
                <Input
                  id="bk-space"
                  type="number"
                  min={0}
                  max={5}
                  step={0.1}
                  placeholder={String(kit.rules.clearSpace ?? 0.5)}
                  value={space}
                  onChange={(e) => setSpace(e.target.value)}
                  disabled={!canManage}
                />
              </Field>
              {canManage ? (
                <Button type="submit" className="self-end">
                  {t('save')}
                </Button>
              ) : null}
            </form>
            <p className="mt-2 text-xs text-ink-soft">{t('logoNote')}</p>
          </Card>
        </>
      )}
    </KitShell>
  );
}

// ── Colours ──────────────────────────────────────────────────────────────────────────────────────────────────────
const COLOUR_ROLES: KitColour['role'][] = ['primary', 'secondary', 'accent', 'text', 'background', 'neutral'];

export function Colours({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const [c, setC] = useState<KitColour>({ name: '', hex: '#3d3d7b', role: 'primary' });
  return (
    <KitShell me={me}>
      {(kit, save, canManage) => (
        <>
          <Card>
            <CardTitle>{t('colours')}</CardTitle>
            <ul className="mt-2 flex flex-wrap gap-3">
              {kit.colours.map((x, i) => (
                <li key={`${x.hex}-${i}`} className="flex w-40 flex-col gap-1 text-sm">
                  <span
                    className="h-16 rounded-md border border-line"
                    style={{ background: x.hex }}
                    aria-hidden="true"
                  />
                  <b>{x.name}</b>
                  <span className="font-mono text-xs">{x.hex.toUpperCase()}</span>
                  <span className="text-xs text-ink-soft">{t(`colourRole.${x.role}`)}</span>
                  {canManage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void save({ colours: kit.colours.filter((_, j) => j !== i) })}
                      aria-label={t('removeNamed', { name: x.name })}
                    >
                      {t('remove')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {!kit.colours.length ? <p className="text-sm text-ink-soft">{t('noColours')}</p> : null}
            {canManage ? (
              <form
                method="post"
                className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!/^#[0-9a-fA-F]{6}$/.test(c.hex)) return;
                  void save(
                    { colours: [...kit.colours, { ...c, name: c.name.trim() }] },
                    t('colourAdded'),
                  ).then(() => setC({ ...c, name: '' }));
                }}
              >
                <Field label={t('colourName')} htmlFor="bc-name">
                  <Input
                    id="bc-name"
                    required
                    maxLength={40}
                    value={c.name}
                    onChange={(e) => setC({ ...c, name: e.target.value })}
                  />
                </Field>
                <Field label={t('hex')} htmlFor="bc-hex">
                  <span className="flex gap-2">
                    <Input
                      aria-label={t('pickColour')}
                      type="color"
                      value={c.hex}
                      onChange={(e) => setC({ ...c, hex: e.target.value })}
                      className="w-12 shrink-0 p-1"
                    />
                    <Input
                      id="bc-hex"
                      value={c.hex}
                      pattern="#[0-9a-fA-F]{6}"
                      onChange={(e) => setC({ ...c, hex: e.target.value })}
                    />
                  </span>
                </Field>
                <Field label={t('colourUse')} htmlFor="bc-role">
                  <SelectField
                    id="bc-role"
                    value={c.role}
                    onChange={(e) => setC({ ...c, role: e.target.value as KitColour['role'] })}
                  >
                    {COLOUR_ROLES.map((x) => (
                      <option key={x} value={x}>
                        {t(`colourRole.${x}`)}
                      </option>
                    ))}
                  </SelectField>
                </Field>
                <Button type="submit" className="ml-auto self-end" disabled={kit.colours.length >= 24}>
                  {t('addColour')}
                </Button>
              </form>
            ) : null}
          </Card>
          <Card>
            <CardTitle>{t('contrastPairs')}</CardTitle>
            {kit.pairs.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('sample')}</TableHead>
                    <TableHead>{t('textOnBackground')}</TableHead>
                    <TableHead>{t('ratio')}</TableHead>
                    <TableHead>WCAG</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kit.pairs.map((p) => (
                    <TableRow key={`${p.fg}-${p.bg}`}>
                      <TableCell>
                        {/* A swatch, drawn as an image: failing pairs are shown on purpose, and the ratio is in the next columns. */}
                        <svg
                          width="40"
                          height="28"
                          role="img"
                          aria-label={`${name(kit, p.fg)} / ${name(kit, p.bg)}`}
                          className="rounded border border-line"
                        >
                          <rect width="40" height="28" fill={p.bg} />
                          <text x="20" y="19" textAnchor="middle" fontSize="14" fontWeight="600" fill={p.fg}>
                            Aa
                          </text>
                        </svg>
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {name(kit, p.fg)} / {name(kit, p.bg)}
                      </TableCell>
                      <TableCell>{p.ratio.toFixed(2)} : 1</TableCell>
                      <TableCell>
                        {p.aa ? (
                          <Badge tone="ok">AA</Badge>
                        ) : p.aaLarge ? (
                          <Badge tone="warn">{t('aaLargeOnly')}</Badge>
                        ) : (
                          <Badge tone="bad">{t('failNotText')}</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">{t('addTwoColours')}</p>
            )}
            <p className="mt-2 text-xs text-ink-soft">{t('contrastRule')}</p>
          </Card>
        </>
      )}
    </KitShell>
  );
}
const name = (k: BrandKit, hex: string) =>
  k.colours.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex;

// ── Fonts ────────────────────────────────────────────────────────────────────────────────────────────────────────
export function Fonts({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const [f, setF] = useState<{ family: string; role: KitFont['role']; weights: string }>({
    family: '',
    role: 'heading',
    weights: '400, 700',
  });
  return (
    <KitShell me={me}>
      {(kit, save, canManage) => (
        <Card>
          <CardTitle>{t('fonts')}</CardTitle>
          {kit.fonts.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('fontUse')}</TableHead>
                  <TableHead>{t('fontFamily')}</TableHead>
                  <TableHead>{t('weights')}</TableHead>
                  <TableHead>{t('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {kit.fonts.map((x, i) => (
                  <TableRow key={`${x.family}-${i}`}>
                    <TableCell>{t(`fontRole.${x.role}`)}</TableCell>
                    <TableCell>{x.family}</TableCell>
                    <TableCell>{x.weights.join(', ')}</TableCell>
                    <TableCell>
                      {canManage ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void save({ fonts: kit.fonts.filter((_, j) => j !== i) })}
                          aria-label={t('removeNamed', { name: x.family })}
                        >
                          {t('remove')}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">{t('noFonts')}</p>
          )}
          {canManage ? (
            <form
              method="post"
              className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                const weights = [
                  ...new Set(
                    f.weights
                      .split(/[,\s]+/)
                      .map(Number)
                      .filter((n) => Number.isInteger(n) && n >= 100 && n <= 900),
                  ),
                ].slice(0, 9);
                void save(
                  { fonts: [...kit.fonts, { family: f.family.trim(), role: f.role, weights }] },
                  t('fontAdded'),
                ).then(() => setF({ ...f, family: '' }));
              }}
            >
              <Field label={t('fontFamily')} htmlFor="bf-family">
                <Input
                  id="bf-family"
                  required
                  maxLength={60}
                  value={f.family}
                  onChange={(e) => setF({ ...f, family: e.target.value })}
                />
              </Field>
              <Field label={t('fontUse')} htmlFor="bf-role">
                <SelectField
                  id="bf-role"
                  value={f.role}
                  onChange={(e) => setF({ ...f, role: e.target.value as KitFont['role'] })}
                >
                  {(['heading', 'body', 'accent'] as const).map((x) => (
                    <option key={x} value={x}>
                      {t(`fontRole.${x}`)}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('weights')} htmlFor="bf-w" hint={t('weightsHint')}>
                <Input
                  id="bf-w"
                  value={f.weights}
                  onChange={(e) => setF({ ...f, weights: e.target.value })}
                />
              </Field>
              <Button type="submit" className="ml-auto self-end" disabled={kit.fonts.length >= 6}>
                {t('addFont')}
              </Button>
            </form>
          ) : null}
          <p className="mt-2 text-xs text-ink-soft">{t('fontNote')}</p>
        </Card>
      )}
    </KitShell>
  );
}

// ── Voice & Tone ─────────────────────────────────────────────────────────────────────────────────────────────────
const lines = (s: string, max: number, len: number) =>
  s
    .split('\n')
    .map((x) => x.trim().slice(0, len))
    .filter(Boolean)
    .slice(0, max);

function VoiceForm({
  kit,
  save,
  canManage,
}: {
  kit: BrandKit;
  save: (p: Patch, ok?: string) => Promise<unknown>;
  canManage: boolean;
}) {
  const t = useTranslations('cs');
  const [tone, setTone] = useState(kit.voice.tone.join(', '));
  const [sample, setSample] = useState(kit.voice.sample);
  return (
    <Card>
      <CardTitle>{t('voiceTone')}</CardTitle>
      <form
        method="post"
        className="mt-2 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save({
            voice: {
              ...kit.voice,
              tone: tone
                .split(',')
                .map((x) => x.trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 10),
              sample: sample.slice(0, 1000),
            },
          });
        }}
      >
        <Field label={t('weSound')} htmlFor="bv-tone" hint={t('toneHint')}>
          <Input id="bv-tone" value={tone} onChange={(e) => setTone(e.target.value)} disabled={!canManage} />
        </Field>
        <Field label={t('voiceSample')} htmlFor="bv-sample" hint={t('sampleHint')}>
          <Textarea
            id="bv-sample"
            maxLength={1000}
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        {canManage ? (
          <Button type="submit" className="self-start">
            {t('save')}
          </Button>
        ) : null}
      </form>
      {kit.voice.tone.length ? (
        <div className="mt-3 flex flex-wrap gap-1">
          {kit.voice.tone.map((x) => (
            <Badge key={x} tone="navy">
              {x}
            </Badge>
          ))}
        </div>
      ) : null}
      <p className="mt-2 text-xs text-ink-soft">{t('voiceNote')}</p>
    </Card>
  );
}
export function VoiceTone({ me }: { me: Me }) {
  return (
    <KitShell me={me}>
      {(kit, save, canManage) => (
        <VoiceForm key={`${kit.id}:${kit.updatedAt}`} kit={kit} save={save} canManage={canManage} />
      )}
    </KitShell>
  );
}

// ── Do / Don't Rules ─────────────────────────────────────────────────────────────────────────────────────────────
function RulesForm({
  kit,
  save,
  canManage,
}: {
  kit: BrandKit;
  save: (p: Patch, ok?: string) => Promise<unknown>;
  canManage: boolean;
}) {
  const t = useTranslations('cs');
  const [doList, setDo] = useState(kit.voice.doList.join('\n'));
  const [dont, setDont] = useState(kit.voice.dontList.join('\n'));
  const [banned, setBanned] = useState(kit.bannedWords.join(', '));
  const [photo, setPhoto] = useState(kit.rules.photoStyle ?? '');
  const [notes, setNotes] = useState(kit.rules.notes ?? '');
  return (
    <Card>
      <CardTitle>{t('doDont')}</CardTitle>
      <form
        method="post"
        className="mt-2 grid gap-3 lg:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save({
            voice: { ...kit.voice, doList: lines(doList, 20, 200), dontList: lines(dont, 20, 200) },
            bannedWords: banned
              .split(',')
              .map((x) => x.trim().slice(0, 60))
              .filter(Boolean)
              .slice(0, 200),
            rules: { ...kit.rules, photoStyle: photo.slice(0, 500), notes: notes.slice(0, 2000) },
          });
        }}
      >
        <Field label={t('doList')} htmlFor="br-do" hint={t('oneLine')}>
          <Textarea id="br-do" value={doList} onChange={(e) => setDo(e.target.value)} disabled={!canManage} />
        </Field>
        <Field label={t('dontList')} htmlFor="br-dont" hint={t('oneLine')}>
          <Textarea
            id="br-dont"
            value={dont}
            onChange={(e) => setDont(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label={t('bannedWords')} htmlFor="br-banned" hint={t('bannedHint')}>
          <Input
            id="br-banned"
            value={banned}
            onChange={(e) => setBanned(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label={t('photoStyle')} htmlFor="br-photo">
          <Input
            id="br-photo"
            maxLength={500}
            value={photo}
            onChange={(e) => setPhoto(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label={t('ruleNotes')} htmlFor="br-notes">
          <Textarea
            id="br-notes"
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        {canManage ? (
          <Button type="submit" className="self-end justify-self-start">
            {t('save')}
          </Button>
        ) : null}
      </form>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('rule')}</TableHead>
            <TableHead>{t('type')}</TableHead>
            <TableHead>{t('enforcedIn')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {kit.voice.doList.map((x) => (
            <TableRow key={`do-${x}`}>
              <TableCell>{x}</TableCell>
              <TableCell>
                <Badge tone="ok">{t('do')}</Badge>
              </TableCell>
              <TableCell>{t('guidance')}</TableCell>
            </TableRow>
          ))}
          {kit.voice.dontList.map((x) => (
            <TableRow key={`dont-${x}`}>
              <TableCell>{x}</TableCell>
              <TableCell>
                <Badge tone="bad">{t('dont')}</Badge>
              </TableCell>
              <TableCell>{t('guidance')}</TableCell>
            </TableRow>
          ))}
          {kit.bannedWords.map((x) => (
            <TableRow key={`ban-${x}`}>
              <TableCell>{t('neverSay', { word: x })}</TableCell>
              <TableCell>
                <Badge tone="bad">{t('dont')}</Badge>
              </TableCell>
              <TableCell>{t('enforcedBrandCheck')}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
export function DoDontRules({ me }: { me: Me }) {
  return (
    <KitShell me={me}>
      {(kit, save, canManage) => (
        <RulesForm key={`${kit.id}:${kit.updatedAt}`} kit={kit} save={save} canManage={canManage} />
      )}
    </KitShell>
  );
}

// ── Templates ────────────────────────────────────────────────────────────────────────────────────────────────────
export function KitTemplates({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const date = useDate();
  const { meta } = useMeta();
  const designs = useResource<Design[]>('/studio/designs?limit=60');
  return (
    <KitShell me={me}>
      {(kit) => (
        <>
          <Alert tone="info">
            {meta?.kind === 'client'
              ? t('kitTemplatesClient', { n: meta.total, kit: kit.name })
              : t('kitTemplatesInternal', { n: meta?.total ?? 0 })}{' '}
            <Link className="font-semibold underline" href="/studio/template-library">
              {t('openLibrary')}
            </Link>
          </Alert>
          <Card>
            <CardTitle>{t('workspaceDesigns')}</CardTitle>
            {designs.error ? <Failed error={designs.error} /> : null}
            {designs.data && !designs.data.length ? (
              <p className="mt-2 text-sm text-ink-soft">{t('noDesigns')}</p>
            ) : null}
            {designs.data?.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('design')}</TableHead>
                    <TableHead>{t('template')}</TableHead>
                    <TableHead>{t('campaign')}</TableHead>
                    <TableHead>{t('statusCol')}</TableHead>
                    <TableHead>{t('edited')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {designs.data.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <Link
                          className="text-info underline"
                          href={`/studio/canvas-editor?design=${d.id}&from=/brand/templates`}
                          onClick={() => setCurrent('design', d.id)}
                        >
                          {d.name}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">{d.templateCode}</TableCell>
                      <TableCell>{d.campaign ?? '—'}</TableCell>
                      <TableCell>
                        <Badge tone={d.status === 'exported' ? 'ok' : 'navy'}>
                          {t(`designStatus.${d.status}` as never)}
                        </Badge>
                      </TableCell>
                      <TableCell>{date(d.updatedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </Card>
        </>
      )}
    </KitShell>
  );
}
