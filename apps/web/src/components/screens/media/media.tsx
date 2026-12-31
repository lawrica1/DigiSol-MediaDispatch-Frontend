'use client';
import { ShieldAlert, CalendarClock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { useLiveStatus } from '@/lib/publishing';
import { bytes, type BrandKit, type Folder, type MediaAsset, type MediaPage } from '@/lib/studio';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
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
import { uploadFile } from '@/components/studio/data';
import { allowed, Chips, Notice, useRun } from '@/components/studio/ui';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { StockSearch } from './stock';

type View =
  | 'all'
  | 'images'
  | 'videos'
  | 'audio'
  | 'documents'
  | 'brand'
  | 'ai'
  | 'stock'
  | 'expiring'
  | 'pending'
  | 'trash';
const ACCEPT =
  'image/jpeg,image/png,image/webp,image/svg+xml,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav,audio/x-m4a,audio/mp4,audio/ogg,application/pdf';
const TRASH_DAYS = 30;

/** Paged list of the Media Library for one view, refreshed by media.updated events (scan results). */
function useMedia(view: View, filters: { q?: string; tag?: string; folderId?: string }) {
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadedBase, setLoadedBase] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const qs = new URLSearchParams({ view, limit: '48' });
  if (filters.q) qs.set('q', filters.q);
  if (filters.tag) qs.set('tag', filters.tag);
  if (filters.folderId) qs.set('folderId', filters.folderId);
  const base = qs.toString();
  const fetchPage = useCallback(
    (more?: string) =>
      api<MediaPage>(`/media/library?${base}${more ? `&cursor=${more}` : ''}`).then(
        (p) => {
          setItems((x) => (more ? [...x, ...p.items] : p.items));
          setCounts(p.counts);
          setCursor(p.nextCursor);
          setError(null);
          setLoadedBase(base);
        },
        (e: unknown) => {
          setError(e as Error);
          setLoadedBase(base);
        },
      ),
    [base],
  );
  const load = useCallback(async (more?: string) => fetchPage(more), [fetchPage]);
  useEffect(() => {
    void fetchPage();
  }, [fetchPage]);
  useLiveStatus(
    useCallback(() => void load(), [load]),
    ['media.updated'],
  );
  const fresh = loadedBase === base;
  return {
    items: fresh ? items : [],
    counts,
    cursor: fresh ? cursor : null,
    loading: !fresh,
    error,
    reload: () => load(),
    more: () => cursor && load(cursor),
  };
}

function Thumb({ a, className }: { a: MediaAsset; className?: string }) {
  const t = useTranslations('cs');
  if (a.thumbUrl || (a.kind === 'image' && a.url))
    return (
      // eslint-disable-next-line @next/next/no-img-element -- presigned storage link
      <img
        src={a.thumbUrl ?? a.url!}
        alt={a.altText ?? ''}
        className={cn('aspect-square w-full rounded object-cover', className)}
      />
    );
  return (
    <span
      className={cn(
        'grid aspect-square w-full place-items-center rounded bg-panel text-center text-xs text-ink-soft',
        className,
      )}
    >
      {a.scanStatus === 'pending' ? t('scanning') : t(`kindName.${a.kind}`)}
    </span>
  );
}

function StatusBadges({ a }: { a: MediaAsset }) {
  const t = useTranslations('cs');
  return (
    <span className="flex flex-wrap gap-1">
      {a.scanStatus !== 'clean' ? (
        <Badge tone={a.scanStatus === 'pending' ? 'info' : 'bad'}>{t(`scan.${a.scanStatus}`)}</Badge>
      ) : null}
      {a.aiGenerated ? <Badge tone="info">{t('aiLabel')}</Badge> : null}
      {a.c2pa ? <Badge tone="navy">C2PA</Badge> : null}
      {a.isPlaceholder ? <Badge tone="warn">{t('placeholderBadge')}</Badge> : null}
      {a.expired ? (
        <Badge tone="bad">{t('rightsExpired')}</Badge>
      ) : a.expiring ? (
        <Badge tone="warn">{t('rightsExpiring')}</Badge>
      ) : null}
      {a.rights.consent ? <Badge tone="ok">{t('consentShort')}</Badge> : null}
    </span>
  );
}

/** Upload drop zone: files go straight to storage, then each one is virus-scanned before it can be used. */
export function Uploader({
  folderId,
  accept = ACCEPT,
  onDone,
}: {
  folderId?: string;
  accept?: string;
  /** Called with the ids that reached storage (their virus scan may still be running). */
  onDone: (ids: string[]) => void;
}) {
  const t = useTranslations('cs');
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<{ name: string; pct: number; error?: string }[]>([]);
  const [over, setOver] = useState(false);
  const send = async (files: File[]) => {
    setRows(files.map((f) => ({ name: f.name, pct: 0 })));
    const ids: string[] = [];
    for (const [i, f] of files.entries()) {
      try {
        const { id } = await uploadFile(f, folderId, (pct) =>
          setRows((r) => r.map((x, j) => (j === i ? { ...x, pct } : x))),
        );
        ids.push(id);
        setRows((r) => r.map((x, j) => (j === i ? { ...x, pct: 100 } : x)));
      } catch (e) {
        setRows((r) => r.map((x, j) => (j === i ? { ...x, error: (e as Error).message } : x)));
      }
    }
    onDone(ids);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void send([...e.dataTransfer.files]);
      }}
      className={cn(
        'rounded-lg border-2 border-dashed p-4 text-center text-sm',
        over ? 'border-navy bg-navy-soft' : 'border-line',
      )}
    >
      <input
        ref={input}
        type="file"
        multiple
        accept={accept}
        className="sr-only"
        aria-label={t('uploadFiles')}
        data-testid="media-upload"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void send(files);
        }}
      />
      <p className="text-ink-soft">{t('dropHere')}</p>
      <Button className="mt-2" size="sm" onClick={() => input.current?.click()}>
        {t('uploadFiles')}
      </Button>
      <p className="mt-1 text-xs text-ink-faint">{t('uploadRules')}</p>
      {rows.length ? (
        <ul className="mt-2 flex flex-col gap-1 text-left text-xs" aria-live="polite">
          {rows.map((r) => (
            <li key={r.name}>
              <b>{r.name}</b> ·{' '}
              {r.error ? (
                <span className="text-bad">{r.error}</span>
              ) : r.pct < 100 ? (
                t('uploading', { pct: r.pct })
              ) : (
                t('uploadedScanning')
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Detail panel: preview, alt text, usage rights and consent, rights expiry, folder, tags, trash. */
function MediaDetail({
  id,
  me,
  folders,
  onChanged,
  onClose,
}: {
  id: string;
  me: Me;
  folders: Folder[];
  onChanged: () => void;
  onClose: () => void;
}) {
  const { data: a, error, reload } = useResource<MediaAsset>(`/media/library/${id}`);
  if (error) return <Failed error={error} />;
  if (!a) return <Loading />;
  return (
    <MediaDetailForm
      key={a.id}
      a={a}
      me={me}
      folders={folders}
      reload={reload}
      onChanged={onChanged}
      onClose={onClose}
    />
  );
}

function MediaDetailForm({
  a,
  me,
  folders,
  reload,
  onChanged,
  onClose,
}: {
  a: MediaAsset;
  me: Me;
  folders: Folder[];
  reload: () => unknown;
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('cs');
  const date = useDate();
  const [form, setForm] = useState(() => ({
    alt: a.altText ?? '',
    holder: a.rights.holder ?? '',
    source: a.rights.source ?? '',
    licence: a.rights.licence ?? '',
    note: a.rights.note ?? '',
    consent: a.rights.consent === true,
    expires: a.rightsExpireAt ? a.rightsExpireAt.slice(0, 10) : '',
    folder: a.folderId ?? '',
    tags: a.tags.join(', '),
  }));
  const r = useRun();
  const canEdit = allowed(me, 'media:upload');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });
  const save = () =>
    r.run(async () => {
      await api(`/media/library/${a.id}`, {
        method: 'PATCH',
        body: {
          altText: form.alt.trim() || null,
          rights: {
            consent: form.consent,
            holder: form.holder.trim() || null,
            source: form.source.trim() || null,
            licence: form.licence.trim() || null,
            note: form.note.trim() || null,
          },
          rightsExpireAt: form.expires ? new Date(`${form.expires}T23:59:59Z`).toISOString() : null,
          folderId: form.folder || null,
          tags: form.tags
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 30),
        },
      });
      await reload();
      onChanged();
    }, t('saved'));
  return (
    <Card aria-label={t('fileDetails')}>
      <div className="flex items-start justify-between gap-2">
        <CardTitle className="break-all">{a.name}</CardTitle>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {t('close')}
        </Button>
      </div>
      <div className="mt-2 grid gap-3 md:grid-cols-[160px_1fr]">
        <div className="flex flex-col gap-2">
          {a.kind === 'video' && a.url ? (
            <video src={a.url} controls className="w-full rounded" preload="metadata" />
          ) : a.kind === 'audio' && a.url ? (
            <audio src={a.url} controls className="w-full" preload="none" />
          ) : (
            <Thumb a={a} />
          )}
          <StatusBadges a={a} />
          <p className="tabular-nums text-xs text-ink-faint">
            {a.mime} · {bytes(a.bytes)}
            {a.width ? ` · ${a.width}×${a.height}` : ''}
            {a.durationMs ? ` · ${Math.round(a.durationMs / 1000)} s` : ''}
          </p>
          <p className="text-[11px] text-ink-faint">{date(a.createdAt)}</p>
          {a.scanDetail ? <p className="text-xs text-bad">{a.scanDetail}</p> : null}
          {a.downloadUrl ? (
            <a className="text-xs text-info underline" href={a.downloadUrl} download={a.name}>
              {t('download')}
            </a>
          ) : null}
        </div>
        <form
          method="post"
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label={t('altText')} htmlFor="md-alt" hint={t('altHint')}>
            <Textarea
              id="md-alt"
              maxLength={1000}
              value={form.alt}
              onChange={set('alt')}
              disabled={!canEdit}
            />
          </Field>
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="mb-1 text-[13px] font-semibold text-foreground">{t('usageRights')}</legend>
            <Field label={t('rightsHolder')} htmlFor="md-holder">
              <Input
                id="md-holder"
                maxLength={200}
                value={form.holder}
                onChange={set('holder')}
                disabled={!canEdit}
              />
            </Field>
            <Field label={t('licence')} htmlFor="md-licence">
              <Input
                id="md-licence"
                maxLength={200}
                value={form.licence}
                onChange={set('licence')}
                disabled={!canEdit}
                placeholder={t('licenceHint')}
              />
            </Field>
            <Field label={t('source')} htmlFor="md-source">
              <Input
                id="md-source"
                maxLength={200}
                value={form.source}
                onChange={set('source')}
                disabled={!canEdit}
              />
            </Field>
            <Field label={t('rightsExpire')} htmlFor="md-exp">
              <Input
                id="md-exp"
                type="date"
                value={form.expires}
                onChange={set('expires')}
                disabled={!canEdit}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox
                checked={form.consent}
                onCheckedChange={(checked) => setForm({ ...form, consent: checked === true })}
                disabled={!canEdit}
              />{' '}
              {t('consentCheckbox')}
            </label>
            <Field label={t('rightsNote')} htmlFor="md-note">
              <Input
                id="md-note"
                maxLength={1000}
                value={form.note}
                onChange={set('note')}
                disabled={!canEdit}
              />
            </Field>
          </fieldset>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label={t('folder')} htmlFor="md-folder">
              <SelectField id="md-folder" value={form.folder} onChange={set('folder')} disabled={!canEdit}>
                <option value="">{t('topLevel')}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('tags')} htmlFor="md-tags" hint={t('tagsHint')}>
              <Input id="md-tags" value={form.tags} onChange={set('tags')} disabled={!canEdit} />
            </Field>
          </div>
          <Notice msg={r.msg} />
          {a.expired ? <Alert tone="bad">{t('expiredBlockedNote')}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            {canEdit ? (
              <Button type="submit" disabled={r.busy}>
                {t('save')}
              </Button>
            ) : null}
            {allowed(me, 'media:delete') && !a.deletedAt ? (
              <Button
                type="button"
                variant="outline"
                disabled={r.busy}
                onClick={() =>
                  void r.run(async () => {
                    await api(`/media/library/${a.id}/trash`, { method: 'POST' });
                    onChanged();
                    onClose();
                  })
                }
              >
                {t('moveToTrash')}
              </Button>
            ) : null}
          </div>
        </form>
      </div>
    </Card>
  );
}

function Grid({
  items,
  onOpen,
  selected,
}: {
  items: MediaAsset[];
  onOpen: (id: string) => void;
  selected: string | null;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
      {items.map((a) => (
        <li key={a.id}>
          <Button
            variant="outline"
            aria-pressed={selected === a.id}
            onClick={() => onOpen(a.id)}
            className="h-auto w-full flex-col items-stretch gap-1 p-1.5 text-left font-normal whitespace-normal aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary"
          >
            <Thumb a={a} />
            <span className="truncate text-xs font-medium" title={a.name}>
              {a.name}
            </span>
            <StatusBadges a={a} />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function useFolders() {
  return useResource<Folder[]>('/media/folders');
}

/** A Media Library view: optional upload, search and type filters, grid and the detail panel. */
function Browser({
  me,
  view: fixed,
  upload,
  types,
}: {
  me: Me;
  view: View;
  upload?: boolean;
  types?: boolean;
}) {
  const t = useTranslations('cs');
  const params = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
  const [view, setView] = useState<View>(fixed);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState(params?.get('tag') ?? '');
  const [folderId, setFolderId] = useState(params?.get('folder') ?? '');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const h = setTimeout(() => setQuery(q), 300);
    return () => clearTimeout(h);
  }, [q]);
  const m = useMedia(view, { q: query, tag, folderId });
  const folders = useFolders();
  const tags = useResource<{ name: string; count: number }[]>('/media/tags');
  return (
    <div className="flex flex-col gap-3">
      {upload && allowed(me, 'media:upload') ? (
        <Uploader {...(folderId ? { folderId } : {})} onDone={() => void m.reload()} />
      ) : null}
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('search')} htmlFor="ml-q">
            <Input id="ml-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
          </Field>
          <Field label={t('folder')} htmlFor="ml-folder">
            <SelectField id="ml-folder" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              <option value="">{t('allFolders')}</option>
              {folders.data?.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.count})
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label={t('tag')} htmlFor="ml-tag">
            <SelectField id="ml-tag" value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="">{t('any')}</option>
              {tags.data?.map((x) => (
                <option key={x.name} value={x.name}>
                  {x.name} ({x.count})
                </option>
              ))}
            </SelectField>
          </Field>
        </div>
        {types ? (
          <div className="mt-3">
            <Chips
              label={t('fileType')}
              options={(['all', 'images', 'videos', 'audio', 'documents', 'pending'] as View[]).map((v) => ({
                id: v,
                label: `${t(`view.${v}`)}${m.counts[v] !== undefined ? ` (${m.counts[v]})` : ''}`,
              }))}
              value={[view]}
              onChange={([v]) => setView(v ?? 'all')}
            />
          </div>
        ) : null}
      </Card>
      <div className={cn('grid gap-3', open ? 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]' : '')}>
        <div className="flex flex-col gap-2">
          {m.error ? <Alert tone="bad">{m.error.message}</Alert> : null}
          {m.loading && !m.items.length ? <Loading as="tiles" /> : null}
          {!m.loading && !m.items.length ? <Empty>{t(`emptyView.${view}` as never)}</Empty> : null}
          <Grid items={m.items} onOpen={setOpen} selected={open} />
          {m.cursor ? (
            <Button variant="outline" size="sm" className="self-start" onClick={() => void m.more()}>
              {t('loadMore')}
            </Button>
          ) : null}
        </div>
        {open ? (
          <MediaDetail
            id={open}
            me={me}
            folders={folders.data ?? []}
            onChanged={() => void m.reload()}
            onClose={() => setOpen(null)}
          />
        ) : null}
      </div>
    </div>
  );
}

// ── Tabs ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export function AllAssets({ me }: { me: Me }) {
  return <Browser me={me} view="all" upload types />;
}

export function FoldersTags({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const folders = useFolders();
  const tags = useResource<{ name: string; count: number }[]>('/media/tags');
  const [name, setName] = useState('');
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  const r = useRun();
  const canEdit = allowed(me, 'media:upload');
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>{t('folders')}</CardTitle>
        {canEdit ? (
          <form
            method="post"
            className="mt-2 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void r.run(
                () =>
                  api('/media/folders', { method: 'POST', body: { name: name.trim() } }).then(
                    () => (setName(''), folders.reload()),
                  ),
                t('folderCreated'),
              );
            }}
          >
            <Field label={t('newFolder')} htmlFor="fo-name">
              <Input
                id="fo-name"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Button className="ml-auto" type="submit" disabled={r.busy || !name.trim()}>
              {t('create')}
            </Button>
          </form>
        ) : null}
        <Notice msg={r.msg} />
        {folders.error ? <Failed error={folders.error} /> : null}
        {folders.data && !folders.data.length ? (
          <p className="mt-2 text-sm text-ink-soft">{t('noFolders')}</p>
        ) : null}
        <ul className="mt-2 flex flex-col divide-y divide-line text-sm">
          {folders.data?.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              {edit?.id === f.id ? (
                <form
                  method="post"
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void r.run(() =>
                      api(`/media/folders/${f.id}`, { method: 'PUT', body: { name: edit.name.trim() } }).then(
                        () => (setEdit(null), folders.reload()),
                      ),
                    );
                  }}
                >
                  <Input
                    aria-label={t('folderName')}
                    value={edit.name}
                    maxLength={120}
                    onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  />
                  <Button size="sm" type="submit">
                    {t('save')}
                  </Button>
                </form>
              ) : (
                <Link className="hover:underline" href={`/media/all-assets?folder=${f.id}`}>
                  <b>{f.name}</b> <span className="text-ink-soft">({f.count})</span>
                </Link>
              )}
              {canEdit && edit?.id !== f.id ? (
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEdit({ id: f.id, name: f.name })}>
                    {t('rename')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void r.run(
                        () =>
                          api(`/media/folders/${f.id}`, { method: 'DELETE' }).then(() => folders.reload()),
                        t('folderRemoved'),
                      )
                    }
                    aria-label={t('removeFolder', { name: f.name })}
                  >
                    {t('remove')}
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-soft">{t('folderNote')}</p>
      </Card>
      <Card>
        <CardTitle>{t('tags')}</CardTitle>
        {tags.data?.length ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {tags.data.map((x) => (
              <li key={x.name}>
                <Link
                  href={`/media/all-assets?tag=${encodeURIComponent(x.name)}`}
                  className="inline-flex rounded-md border border-line px-3 py-1 text-xs font-semibold hover:border-navy"
                >
                  {x.name} · {x.count}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">{t('noTags')}</p>
        )}
      </Card>
    </div>
  );
}

export function BrandAssets({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const kits = useResource<BrandKit[]>('/brand-kits');
  const def = kits.data?.find((k) => k.isDefault);
  return (
    <div className="flex flex-col gap-3">
      <Alert tone="info">
        {t('brandAssetsIntro')}{' '}
        <Link className="font-semibold underline" href="/brand/logos">
          {t('openBrandKits')}
        </Link>
      </Alert>
      {def ? (
        <p className="text-sm text-ink-soft">
          {t('defaultKitIs', { name: def.name })} · {t('nKitFiles', { n: def.assets.length })}
        </p>
      ) : null}
      <Browser me={me} view="brand" />
    </div>
  );
}

export function StockAiImages({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const [view, setView] = useState<View>('stock');
  const [adds, setAdds] = useState(0);
  return (
    <div className="flex flex-col gap-3">
      {allowed(me, 'media:upload') ? (
        <StockSearch
          onAdded={() => {
            setView('stock');
            setAdds((n) => n + 1);
          }}
        />
      ) : null}
      <Alert tone="info">
        {t('aiImagesIntro')}{' '}
        <Link className="font-semibold underline" href="/studio/ai-generate">
          {t('openAiGenerate')}
        </Link>
      </Alert>
      <Chips
        label={t('show')}
        options={(['stock', 'ai'] as View[]).map((v) => ({ id: v, label: t(`view.${v}` as never) }))}
        value={[view]}
        onChange={([v]) => setView(v ?? 'stock')}
      />
      {/* keyed so a new photo or another view starts from a fresh list */}
      <Browser key={`${view}-${adds}`} me={me} view={view} />
    </div>
  );
}

export function UsageRightsExpiry({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const date = useDate();
  const [view, setView] = useState<View>('expiring');
  const [only, setOnly] = useState<'' | 'expired' | 'expiring'>('');
  const m = useMedia(view, {});
  const [open, setOpen] = useState<string | null>(null);
  const folders = useFolders();
  const exportCsv = () => {
    const head = ['name', 'kind', 'licence', 'holder', 'source', 'consent', 'expires', 'status'];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = m.items.map((a) =>
      [
        a.name,
        a.kind,
        a.rights.licence ?? '',
        a.rights.holder ?? '',
        a.rights.source ?? '',
        a.rights.consent ? 'yes' : 'no',
        a.rightsExpireAt?.slice(0, 10) ?? '',
        a.expired ? 'expired' : a.expiring ? 'expiring' : 'ok',
      ]
        // Spreadsheet formula injection guard: cells starting with = + - @ are prefixed.
        .map((v) => esc(/^[=+\-@]/.test(v) ? `'${v}` : v))
        .join(','),
    );
    const blob = new Blob([[head.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rights-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const expired = m.items.filter((a) => a.expired);
  const expiring = m.items.filter((a) => a.expiring && !a.expired);
  const shown = only === 'expired' ? expired : only === 'expiring' ? expiring : m.items;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={ShieldAlert}
          label={t('rightsExpired')}
          value={expired.length}
          note={t('blockedFromPosts')}
          onClick={() => setOnly(only === 'expired' ? '' : 'expired')}
          active={only === 'expired'}
          target="rights"
        />
        <Kpi
          icon={CalendarClock}
          label={t('rightsExpiring')}
          value={expiring.length}
          note={t('within30')}
          onClick={() => setOnly(only === 'expiring' ? '' : 'expiring')}
          active={only === 'expiring'}
          target="rights"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips
          label={t('show')}
          options={[
            { id: 'expiring' as View, label: t('view.expiring') },
            { id: 'all' as View, label: t('view.all') },
          ]}
          value={[view]}
          onChange={([v]) => setView(v ?? 'expiring')}
        />
        <Button size="sm" variant="outline" disabled={!m.items.length} onClick={exportCsv}>
          {t('exportRights')}
        </Button>
      </div>
      {m.error ? <Alert tone="bad">{m.error.message}</Alert> : null}
      {m.loading && !m.items.length ? <Loading as="table" /> : null}
      {!m.loading && !shown.length ? <Empty>{t(`emptyView.${view}` as never)}</Empty> : null}
      {shown.length ? (
        <Table id="rights">
          <TableHeader>
            <TableRow>
              <TableHead>{t('file')}</TableHead>
              <TableHead>{t('licence')}</TableHead>
              <TableHead>{t('rightsHolder')}</TableHead>
              <TableHead>{t('consent')}</TableHead>
              <TableHead>{t('expires')}</TableHead>
              <TableHead>{t('statusCol')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto whitespace-normal p-0 text-left font-normal underline"
                    onClick={() => setOpen(a.id)}
                  >
                    {a.name}
                  </Button>
                </TableCell>
                <TableCell>{a.rights.licence ?? '—'}</TableCell>
                <TableCell>{a.rights.holder ?? '—'}</TableCell>
                <TableCell>{a.rights.consent ? t('yes') : t('no')}</TableCell>
                <TableCell>
                  {a.rightsExpireAt ? date(a.rightsExpireAt).split(',')[0] : t('noExpiry')}
                </TableCell>
                <TableCell>
                  {a.expired ? (
                    <Badge tone="bad">{t('expiredBlocked')}</Badge>
                  ) : a.expiring ? (
                    <Badge tone="warn">{t('rightsExpiring')}</Badge>
                  ) : (
                    <Badge tone="ok">{t('ok')}</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      {m.cursor ? (
        <Button variant="outline" size="sm" className="self-start" onClick={() => void m.more()}>
          {t('loadMore')}
        </Button>
      ) : null}
      {open ? (
        <MediaDetail
          id={open}
          me={me}
          folders={folders.data ?? []}
          onChanged={() => void m.reload()}
          onClose={() => setOpen(null)}
        />
      ) : null}
      <p className="text-xs text-ink-faint">{t('rightsRule')}</p>
    </div>
  );
}

export function Trash({ me }: { me: Me }) {
  const t = useTranslations('cs');
  const date = useDate();
  const m = useMedia('trash', {});
  const r = useRun();
  const [confirm, setConfirm] = useState(false);
  const canDelete = allowed(me, 'media:delete');
  const [now] = useState(() => Date.now());
  const daysLeft = (d: string | null) =>
    d ? Math.max(0, TRASH_DAYS - Math.floor((now - new Date(d).getTime()) / 86_400_000)) : TRASH_DAYS;
  const emptyAll = () =>
    r.run(async () => {
      let failed = 0;
      for (const a of m.items)
        await api(`/media/library/${a.id}`, { method: 'DELETE' }).catch(() => failed++);
      setConfirm(false);
      await m.reload();
      if (failed) throw new Error(t('someNotDeleted', { n: failed }));
    }, t('trashEmptied'));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-soft">{t('trashIntro', { n: TRASH_DAYS })}</p>
        {canDelete && m.items.length ? (
          confirm ? (
            <span className="flex items-center gap-2">
              <span className="text-sm text-bad">{t('confirmEmpty', { n: m.items.length })}</span>
              <Button size="sm" variant="destructive" disabled={r.busy} onClick={() => void emptyAll()}>
                {t('deleteForever')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirm(false)}>
                {t('cancel')}
              </Button>
            </span>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setConfirm(true)}>
              {t('emptyTrash')}
            </Button>
          )
        ) : null}
      </div>
      <Notice msg={r.msg} />
      {m.loading && !m.items.length ? <Loading as="table" /> : null}
      {!m.loading && !m.items.length ? <Empty>{t('emptyView.trash')}</Empty> : null}
      {m.items.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('file')}</TableHead>
              <TableHead>{t('deleted')}</TableHead>
              <TableHead>{t('daysLeft')}</TableHead>
              <TableHead>{t('actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {m.items.map((a) => (
              <TableRow key={a.id}>
                <TableCell>{a.name}</TableCell>
                <TableCell>{date(a.deletedAt)}</TableCell>
                <TableCell>{daysLeft(a.deletedAt)}</TableCell>
                <TableCell>
                  {canDelete ? (
                    <span className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={r.busy}
                        onClick={() =>
                          void r.run(
                            () =>
                              api(`/media/library/${a.id}/restore`, { method: 'POST' }).then(() =>
                                m.reload(),
                              ),
                            t('restored'),
                          )
                        }
                      >
                        {t('restore')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={r.busy}
                        onClick={() =>
                          void r.run(
                            () => api(`/media/library/${a.id}`, { method: 'DELETE' }).then(() => m.reload()),
                            t('deletedForever'),
                          )
                        }
                        aria-label={t('deleteNamed', { name: a.name })}
                      >
                        {t('deleteForever')}
                      </Button>
                    </span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </div>
  );
}
