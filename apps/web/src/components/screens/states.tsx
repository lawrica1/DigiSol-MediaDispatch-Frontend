'use client';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiError } from '@/lib/api';

/** The shape of what is loading, so the page moves as little as possible when it arrives. */
export type LoadingShape = 'text' | 'table' | 'cards' | 'split' | 'dashboard' | 'tiles';

const box = 'rounded-xl border bg-card p-5';
const times = (n: number, f: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => f(i));

function Lines() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
function Rows() {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex h-10 items-center gap-6 border-b bg-muted/50 px-3">
        {times(4, (i) => (
          <Skeleton key={i} className="h-3.5 flex-1" />
        ))}
      </div>
      {times(5, (r) => (
        <div key={r} className="flex h-12 items-center gap-6 border-b px-3 last:border-0">
          {times(4, (i) => (
            <Skeleton key={i} className={i ? 'h-3.5 flex-1 opacity-70' : 'h-3.5 flex-1'} />
          ))}
        </div>
      ))}
    </div>
  );
}

const SHAPES: Record<LoadingShape, () => React.ReactNode> = {
  text: () => (
    <div className="py-4">
      <Lines />
    </div>
  ),
  table: () => <Rows />,
  cards: () => (
    <div className="flex flex-col gap-4">
      {times(2, (i) => (
        <div key={i} className={box}>
          <Lines />
        </div>
      ))}
    </div>
  ),
  split: () => (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <div className={box}>
        <Lines />
        <Skeleton className="mt-5 h-40 w-full" />
      </div>
      <div className={box}>
        <Lines />
      </div>
    </div>
  ),
  dashboard: () => (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {times(4, (i) => (
          <div key={i} className="flex min-h-36 flex-col rounded-xl border bg-card p-4 sm:min-h-40 sm:p-5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="mt-auto h-8 w-1/2" />
          </div>
        ))}
      </div>
      <div className={box}>
        <Lines />
      </div>
    </div>
  ),
  tiles: () => (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
      {times(8, (i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="aspect-square w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  ),
};

export function Loading({ as = 'text' }: { as?: LoadingShape }) {
  const t = useTranslations('screens');
  return (
    <div role="status" data-loading={as}>
      <span className="sr-only">{t('loading')}</span>
      {SHAPES[as]()}
    </div>
  );
}
export function Failed({ error }: { error: ApiError }) {
  return <Alert tone="bad">{error.message}</Alert>;
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-ink-soft">
      {children}
    </p>
  );
}

export function useDate() {
  const t = useTranslations('screens');
  return (d: string | null | undefined) =>
    d
      ? new Intl.DateTimeFormat(document.documentElement.lang || 'en', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Africa/Douala',
        }).format(new Date(d))
      : t('never');
}
