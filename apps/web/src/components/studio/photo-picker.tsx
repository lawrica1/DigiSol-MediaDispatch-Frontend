'use client';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useLiveStatus } from '@/lib/publishing';
import { bytes, type MediaAsset, type MediaPage } from '@/lib/studio';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { uploadFile } from './data';
import { Notice, useRun } from './ui';
import { Card } from '@/components/ui/card';

/** Waits for the virus scan of an upload (live event, else a short poll), up to two minutes. */
export async function waitForScan(id: string, timeoutMs = 120_000): Promise<MediaAsset> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const a = await api<MediaAsset>(`/media/library/${id}`);
    if (a.scanStatus !== 'pending' || Date.now() > end) return a;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

/**
 * Choose a photo for a template slot: usable images of this workspace (scanned clean, rights not expired), or upload
 * one (scanned before it can be chosen). Placeholders and files without rights cannot be chosen.
 */
export function PhotoPicker({
  slot,
  canUpload,
  onPick,
  onClose,
}: {
  slot: string;
  canUpload: boolean;
  onPick: (a: MediaAsset) => void;
  onClose: () => void;
}) {
  const t = useTranslations('cs');
  const [q, setQ] = useState('');
  const [page, setPage] = useState<MediaPage | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const r = useRun();
  const load = useCallback(
    () =>
      api<MediaPage>(`/media/library?view=images&limit=48${q ? `&q=${encodeURIComponent(q)}` : ''}`).then(
        setPage,
        () => setPage({ items: [], nextCursor: null, counts: {} }),
      ),
    [q],
  );
  useEffect(() => {
    const h = setTimeout(() => void load(), 250);
    return () => clearTimeout(h);
  }, [load]);
  useLiveStatus(
    useCallback(() => void load(), [load]),
    ['media.updated'],
  );
  const upload = (f: File) =>
    r.run(async () => {
      setPct(0);
      const { id } = await uploadFile(f, undefined, setPct);
      const a = await waitForScan(id);
      setPct(null);
      await load();
      if (a.scanStatus === 'clean' && a.usable) onPick(a);
      else
        throw new Error(
          a.scanStatus === 'infected' ? t('uploadInfected') : a.scanDetail || t('uploadNotUsable'),
        );
    });
  return (
    <Card variant="item" aria-label={t('choosePhotoFor', { slot })} className="border-navy bg-card">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label htmlFor="pp-q" className="text-[13px] font-semibold text-ink-soft">
            {t('searchMedia')}
          </label>
          <Input id="pp-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {canUpload ? (
          <>
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label={t('uploadPhoto')}
              data-testid="photo-upload"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = '';
              }}
            />
            <Button variant="outline" disabled={r.busy} onClick={() => file.current?.click()}>
              {t('uploadPhoto')}
            </Button>
          </>
        ) : null}
        <Button variant="ghost" onClick={onClose}>
          {t('close')}
        </Button>
      </div>
      {pct !== null ? (
        <p role="status" className="mt-2 text-xs text-ink-soft">
          {pct < 100 ? t('uploading', { pct }) : t('scanning')}
        </p>
      ) : null}
      <Notice msg={r.msg} />
      <ul className="mt-3 grid max-h-80 grid-cols-3 gap-2 overflow-auto sm:grid-cols-4 lg:grid-cols-6">
        {page?.items.map((a) => (
          <li key={a.id}>
            <Card
              as="button"
              variant="item"
              type="button"
              disabled={!a.usable || a.isPlaceholder}
              onClick={() => onPick(a)}
              className="flex w-full flex-col gap-1 p-1 text-left hover:border-navy disabled:opacity-50"
              title={a.name}
            >
              {a.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- presigned storage link, not a Next image
                <img
                  src={a.thumbUrl}
                  alt={a.altText ?? a.name}
                  className="aspect-square w-full rounded object-cover"
                />
              ) : (
                <span className="grid aspect-square place-items-center bg-panel text-[11px] text-ink-faint">
                  {a.scanStatus}
                </span>
              )}
              <span className="truncate text-[11px]">{a.name}</span>
              <span className="flex flex-wrap gap-1">
                {a.aiGenerated ? <Badge tone="info">AI</Badge> : null}
                {a.rights.consent ? <Badge tone="ok">{t('consentShort')}</Badge> : null}
                {!a.usable ? <Badge tone="bad">{a.expired ? t('expired') : t('notUsable')}</Badge> : null}
                <span className="font-mono text-[10px] text-ink-faint">{bytes(a.bytes)}</span>
              </span>
            </Card>
          </li>
        ))}
      </ul>
      {page && !page.items.length ? <p className="mt-2 text-sm text-ink-soft">{t('noImagesYet')}</p> : null}
    </Card>
  );
}
