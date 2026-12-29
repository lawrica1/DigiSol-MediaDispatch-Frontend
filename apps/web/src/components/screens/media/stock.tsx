'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { waitForScan } from '@/components/studio/photo-picker';
import { Notice, useRun } from '@/components/studio/ui';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Empty } from '../states';

interface StockPhoto {
  id: number;
  alt: string;
  url: string;
  thumbUrl: string;
  photographer: string;
  photographerUrl: string;
}
interface StockPage {
  configured: boolean;
  items: StockPhoto[];
  total: number;
  nextPage: number | null;
}

/** Free photos from Pexels. Adding one copies it into the library, where it is scanned like any upload. */
export function StockSearch({ onAdded }: { onAdded: () => void }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<(StockPage & { q: string }) | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const [added, setAdded] = useState<number[]>([]);
  const r = useRun();
  const search = (query: string, page = 1) =>
    r.run(async () => {
      const p = await api<StockPage>(
        `/media/stock?q=${encodeURIComponent(query)}&page=${page}&lang=${locale === 'fr' ? 'fr' : 'en'}`,
      );
      // Pexels can repeat a photo on the next page when its ranking moves
      const old = page > 1 ? (res?.items ?? []) : [];
      const items = [...old, ...p.items.filter((x) => !old.some((o) => o.id === x.id))];
      setRes({ ...p, items, q: query });
    });
  const add = async (p: StockPhoto) => {
    setAdding(p.id);
    await r.run(async () => {
      const { id } = await api<{ id: string }>(`/media/stock/${p.id}/import`, { method: 'POST' });
      const a = await waitForScan(id);
      if (a.scanStatus !== 'clean' && a.scanStatus !== 'pending') throw new Error(t('uploadNotUsable'));
      setAdded((x) => [...x, p.id]);
      onAdded();
    });
    setAdding(null);
  };
  return (
    <Card>
      <CardTitle>{t('stockTitle')}</CardTitle>
      <p className="mt-1 text-xs text-ink-soft">
        {t('stockIntro')}{' '}
        <a
          className="font-semibold text-info underline"
          href="https://www.pexels.com"
          target="_blank"
          rel="noreferrer noopener"
        >
          {t('stockProvidedBy')}
        </a>
      </p>
      <form
        method="post"
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search(q.trim());
        }}
      >
        <div className="min-w-48 flex-1">
          <Field label={t('stockSearchLabel')} htmlFor="stock-q">
            <Input
              id="stock-q"
              type="search"
              required
              minLength={2}
              maxLength={100}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit" disabled={r.busy || q.trim().length < 2}>
          {t('search')}
        </Button>
      </form>
      <div className="mt-3 flex flex-col gap-3">
        <Notice msg={r.msg} />
        {res && !res.configured ? <Alert tone="warn">{t('stockNotConnected')}</Alert> : null}
        {res?.configured && !res.items.length ? <Empty>{t('stockNone', { q: res.q })}</Empty> : null}
        {res?.items.length ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" data-testid="stock-results">
            {res.items.map((p) => (
              <li key={p.id} className="flex flex-col gap-1.5 rounded-md border border-line bg-card p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- preview from Pexels' image host */}
                <img
                  src={p.thumbUrl}
                  alt={p.alt || t('stockPhotoBy', { name: p.photographer })}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="aspect-square w-full rounded bg-panel object-cover"
                />
                <a
                  className="truncate text-xs text-ink-soft underline-offset-2 hover:underline"
                  href={p.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  {t('stockPhotoBy', { name: p.photographer })}
                </a>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={r.busy || added.includes(p.id)}
                  aria-label={`${added.includes(p.id) ? t('stockAdded') : t('stockAdd')}: ${p.alt || p.photographer}`}
                  onClick={() => void add(p)}
                >
                  {added.includes(p.id) ? t('stockAdded') : adding === p.id ? t('scanning') : t('stockAdd')}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {res?.nextPage ? (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={r.busy}
            onClick={() => void search(res.q, res.nextPage!)}
          >
            {t('loadMore')}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
