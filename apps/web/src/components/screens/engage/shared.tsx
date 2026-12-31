'use client';
/** Shared pieces for the plan, engage and measure screens (3.4): formatting, period picker, actions, small charts. */
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { api, ApiError, type ApiOptions } from '@/lib/api';
import { short as shortNum } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { useQueryValue } from '@/lib/use-query-value';
import { Alert } from '@/components/ui/alert';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Progress as ProgressBar } from '@/components/ui/progress';
import { SelectField } from '@/components/ui/select-field';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Label } from '@/components/ui/label';

export const PLATFORMS = [
  'facebook',
  'instagram',
  'whatsapp',
  'linkedin',
  'x',
  'youtube',
  'tiktok',
  'telegram',
  'google_business',
  'threads',
  'pinterest',
] as const;

export interface Totals {
  views: number;
  engagements: number;
  clicks: number;
  followersGained: number;
  engagementRate: number | null;
}

export function useFmt() {
  const locale = useLocale();
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  const num = (n: number | null | undefined, digits = 0) =>
    n == null
      ? '–'
      : new Intl.NumberFormat(tag, { maximumFractionDigits: digits }).format(digits ? n : Math.round(n));
  const pct = (n: number | null | undefined, digits = 1) =>
    n == null
      ? '–'
      : new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: digits }).format(n);
  const money = (minor: number | null | undefined, currency = 'XAF') => {
    if (minor == null) return '–';
    const zeroDecimal = currency === 'XAF';
    return new Intl.NumberFormat(tag, {
      style: 'currency',
      currency,
      maximumFractionDigits: zeroDecimal ? 0 : 2,
    }).format(zeroDecimal ? minor : minor / 100);
  };
  /** Short figure for stat cards: 10K. */
  const short = (n: number | null | undefined) => (n == null ? '–' : shortNum(n, locale));
  const day = (d: string | null | undefined) =>
    d
      ? new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeZone: 'UTC' }).format(
          new Date(d.length === 10 ? `${d}T00:00:00Z` : d),
        )
      : '–';
  const change = (n: number | null | undefined) => (n == null ? undefined : `${n >= 0 ? '+' : ''}${pct(n)}`);
  return { num, pct, money, short, day, change, tag };
}

/** Minor units from what a person typed (XAF has no decimals). */
export const toMinor = (v: string, currency = 'XAF') => {
  const n = Number(v.replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return NaN;
  return Math.round(currency === 'XAF' ? n : n * 100);
};

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

// ── Selection kept in the URL and per tab session (campaign, thread) ───────────────────────────────────────

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function readSel(key: string): string | null {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get(key);
  if (v && /^[0-9a-f-]{36}$/i.test(v)) {
    sessionStorage.setItem(`md_sel_${key}`, v);
    return v;
  }
  return sessionStorage.getItem(`md_sel_${key}`);
}
export function setSelected(key: string, id: string | null) {
  if (id) sessionStorage.setItem(`md_sel_${key}`, id);
  else sessionStorage.removeItem(`md_sel_${key}`);
  const u = new URL(window.location.href);
  if (u.searchParams.has(key)) {
    if (id) u.searchParams.set(key, id);
    else u.searchParams.delete(key);
    window.history.replaceState(null, '', u);
  }
  for (const l of listeners) l();
}
export function useSelected(key: string): [string | null, (id: string | null) => void] {
  const v = useSyncExternalStore(
    subscribe,
    () => readSel(key),
    () => null,
  );
  return [v, useCallback((id: string | null) => setSelected(key, id), [key])];
}

// ── Actions: one call with a busy flag, a toast on success and the refusal ──────────────────────────────────────────────────

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = useCallback(
    async <T,>(
      path: string,
      opts: ApiOptions,
      okMsg?: string,
      onError?: (e: ApiError) => void,
    ): Promise<T | null> => {
      setBusy(true);
      setError(null);
      try {
        const r = await api<T>(path, opts);
        if (okMsg) toast(okMsg);
        return r;
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError(0, 'network', String(e));
        setError(err);
        onError?.(err);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [],
  );
  return { busy, error, run, setError };
}

/** Why the last action was refused, with each field's reason (success is a toast). */
export function ActionResult({ error }: { error: ApiError | null }) {
  const t = useTranslations('eng');
  if (error) {
    const fields = Object.entries(error.fields ?? {});
    return (
      <Alert tone="bad">
        {error.message}
        {fields.length ? (
          <ul className="mt-1 list-disc pl-5 text-xs">
            {fields.map(([k, v]) => (
              <li key={k}>
                <b>{t.has(`field.${k}` as never) ? t(`field.${k}` as never) : k}</b>:{' '}
                {t.has(`reason.${v}` as never) ? t(`reason.${v}` as never) : v}
              </li>
            ))}
          </ul>
        ) : null}
      </Alert>
    );
  }
  return null;
}

// ── Period picker (analytics and results) ───────────────────────────────────────────────────────────────────

export type Preset = '7' | '28' | '90';
/** Starts from `?days=` when a link carries the period over. */
export function usePeriod(initial: Preset = '28') {
  const [preset, setPreset] = useState<Preset>(useQueryValue<Preset>('days', ['7', '28', '90'], initial));
  const to = addDays(new Date(), -1);
  const from = addDays(to, -(Number(preset) - 1));
  return {
    preset,
    setPreset,
    from: isoDay(from),
    to: isoDay(to),
    query: `from=${isoDay(from)}&to=${isoDay(to)}`,
  };
}
export function PeriodPicker({
  preset,
  onChange,
  id = 'period',
}: {
  preset: Preset;
  onChange: (p: Preset) => void;
  id?: string;
}) {
  const t = useTranslations('eng');
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id}>{t('period')}</Label>
      <SelectField
        id={id}
        className="h-9 w-auto"
        value={preset}
        onChange={(e) => onChange(e.target.value as Preset)}
      >
        <option value="7">{t('lastDays', { n: 7 })}</option>
        <option value="28">{t('lastDays', { n: 28 })}</option>
        <option value="90">{t('lastDays', { n: 90 })}</option>
      </SelectField>
    </div>
  );
}

// ── Small charts: one series, one hue (navy), thin marks, hover titles, table view ─────────────────────────

/** Daily line for one measure. Single series: no legend; the card title names it. */
export function LineChart({ points, label }: { points: { day: string; value: number }[]; label: string }) {
  const f = useFmt();
  const t = useTranslations('eng');
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length) return null;
  const W = 560;
  const H = 140;
  const P = { l: 40, r: 8, t: 10, b: 20 };
  const max = Math.max(1, ...points.map((p) => p.value));
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const total = points.reduce((s, p) => s + p.value, 0);
  const h = hover === null ? null : points[hover]!;
  return (
    <figure className="mt-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full text-navy"
        role="img"
        aria-label={t('chartSummary', {
          label,
          total: f.num(total),
          from: f.day(points[0]!.day),
          to: f.day(points.at(-1)!.day),
        })}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 0.5, 1].map((g) => (
          <g key={g}>
            <line
              x1={P.l}
              x2={W - P.r}
              y1={y(max * g)}
              y2={y(max * g)}
              className="stroke-line-soft"
              strokeWidth={1}
            />
            <text x={P.l - 4} y={y(max * g) + 3} textAnchor="end" className="fill-ink-faint text-[9px]">
              {f.num(max * g)}
            </text>
          </g>
        ))}
        <path
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {h ? (
          <g>
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1={P.t}
              y2={H - P.b}
              className="stroke-ink-faint"
              strokeWidth={1}
            />
            <circle
              cx={x(hover!)}
              cy={y(h.value)}
              r={4}
              fill="currentColor"
              className="stroke-card"
              strokeWidth={2}
            />
          </g>
        ) : null}
        {points.map((p, i) => (
          <rect
            key={p.day}
            x={x(i) - (W - P.l - P.r) / points.length / 2}
            y={P.t}
            width={(W - P.l - P.r) / points.length}
            height={H - P.t - P.b}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          >
            <title>{`${f.day(p.day)}: ${f.num(p.value)}`}</title>
          </rect>
        ))}
        <text x={P.l} y={H - 4} className="fill-ink-faint text-[9px]">
          {f.day(points[0]!.day)}
        </text>
        <text x={W - P.r} y={H - 4} textAnchor="end" className="fill-ink-faint text-[9px]">
          {f.day(points.at(-1)!.day)}
        </text>
      </svg>
      <p className="h-4 tabular-nums text-xs text-ink-soft" aria-live="polite">
        {h ? `${f.day(h.day)} · ${label}: ${f.num(h.value)}` : ''}
      </p>
      <DataTable label={label} rows={points.map((p) => [f.day(p.day), f.num(p.value)])} />
    </figure>
  );
}

/** Horizontal bars with the name as text (identity never by colour). */
export function BarList({
  rows,
  label,
}: {
  rows: { name: string; value: number; note?: string }[];
  label: string;
}) {
  const f = useFmt();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="mt-2 flex flex-col gap-2" aria-label={label}>
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[minmax(7rem,10rem)_1fr_auto] items-center gap-2 text-sm">
          <span className="truncate">{r.name}</span>
          <span className="h-3 rounded-r bg-panel">
            <span
              className="block h-3 rounded-r bg-navy"
              style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }}
              title={`${r.name}: ${f.num(r.value)}`}
            />
          </span>
          <span className="tabular-nums text-xs text-ink-soft">
            {f.num(r.value)}
            {r.note ? ` · ${r.note}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

function DataTable({ label, rows }: { label: string; rows: [string, string][] }) {
  const t = useTranslations('eng');
  return (
    <Collapsible className="mt-1 text-xs">
      <CollapsibleTrigger className="cursor-pointer rounded-sm text-info underline-offset-4 hover:underline">
        {t('showTable')}
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-1 max-w-sm">
        <Table className="text-xs">
          <TableCaption className="sr-only">{label}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{t('date')}</TableHead>
              <TableHead scope="col">{label}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([a, b]) => (
              <TableRow key={a}>
                <TableCell>{a}</TableCell>
                <TableCell className="tabular-nums">{b}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Progress toward a target, with the percentage written out. */
export function Progress({ value, label }: { value: number; label: string }) {
  const f = useFmt();
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="flex items-center gap-2">
      <ProgressBar aria-label={label} value={Math.round(v * 100)} />
      <span className="w-12 text-right tabular-nums text-xs text-ink-soft">{f.pct(value, 0)}</span>
    </div>
  );
}

export function SampleNote({ show }: { show: boolean }) {
  const t = useTranslations('eng');
  return show ? <p className="text-xs text-ink-faint">{t('sandboxNote')}</p> : null;
}
