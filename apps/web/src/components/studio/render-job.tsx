'use client';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useLiveStatus } from '@/lib/publishing';
import { bytes, type Check, type RenderJob } from '@/lib/studio';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Card, CardTitle } from '@/components/ui/card';
import { CheckList } from './ui';

/** A render job, followed live (render.updated events, else a 3-second poll while it runs). */
export function useRenderJob(id: string | null) {
  const [job, setJob] = useState<RenderJob | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => {
    if (!id) return Promise.resolve();
    return api<RenderJob>(`/studio/renders/${id}`).then(
      (j) => {
        setJob(j);
        setError(null);
      },
      (e: unknown) => setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e))),
    );
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  const running = !!job && job.id === id && (job.status === 'queued' || job.status === 'running');
  useEffect(() => {
    if (!running) return;
    const h = setInterval(() => void load(), 3000);
    return () => clearInterval(h);
  }, [running, load]);
  useLiveStatus(
    useCallback(
      (e: { id: string; type: string }) => {
        if (e.id === id) void load();
      },
      [id, load],
    ),
    ['render.updated'],
  );
  return { job: job && job.id === id ? job : null, error, running, reload: load };
}

const STATUS_TONE = { queued: 'info', running: 'info', done: 'ok', failed: 'bad', blocked: 'bad' } as const;

/** Progress, result files with download links (and their low-bandwidth warnings), or the reason it stopped. */
export function RenderResult({ job, title }: { job: RenderJob; title: string }) {
  const t = useTranslations('cs');
  const checks = job.checks.filter((c): c is Check => 'detail' in c);
  const plain = job.checks.filter(
    (c): c is { rule: string; status: string; message: string } => 'message' in c,
  );
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        <Badge tone={STATUS_TONE[job.status]} role="status" aria-live="polite" data-testid="render-status">
          {t(`job.${job.status}`)}
          {job.status === 'running' ? ` ${job.progress}%` : ''}
        </Badge>
      </div>
      {job.status === 'running' || job.status === 'queued' ? (
        <Progress className="mt-2" value={job.progress} aria-label={t('progress')} />
      ) : null}
      {job.error ? <p className="mt-2 text-sm text-bad">{job.error.message}</p> : null}
      {checks.length && job.status !== 'done' ? <CheckList checks={checks} compact /> : null}
      {plain.length && job.status !== 'done' ? (
        <ul className="mt-2 text-sm">
          {plain.map((c) => (
            <li key={c.rule} className={c.status === 'pass' ? 'text-ok' : 'text-bad'}>
              {c.message}
            </li>
          ))}
        </ul>
      ) : null}
      {job.outputs.length ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label={t('files')}>
          {job.outputs.map((o) => (
            <li key={o.assetId} className="flex gap-2 rounded-md border border-line p-2 text-sm">
              {o.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- presigned storage link
                <img src={o.thumbUrl} alt="" className="size-16 shrink-0 rounded object-cover" />
              ) : (
                <span className="grid size-16 shrink-0 place-items-center rounded bg-panel tabular-nums text-xs uppercase text-ink-faint">
                  {o.ext}
                </span>
              )}
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate tabular-nums text-xs" title={o.name}>
                  {o.name}
                </span>
                <span className="flex flex-wrap gap-1">
                  {o.preset ? <Badge tone="navy">{t(`presetName.${o.preset}`)}</Badge> : null}
                  <span className="tabular-nums text-xs text-ink-soft">{bytes(o.bytes)}</span>
                </span>
                {o.warning ? <span className="text-xs text-warn">{o.warning}</span> : null}
                {o.downloadUrl ? (
                  <a className="text-xs text-info underline" href={o.downloadUrl} download={o.name}>
                    {t('download')}
                  </a>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {job.status === 'done' ? <p className="mt-2 text-xs text-ink-soft">{t('savedToMedia')}</p> : null}
    </Card>
  );
}
