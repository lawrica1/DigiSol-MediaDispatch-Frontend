'use client';
import { can, type Role } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api';
import { say, type Check } from '@/lib/studio';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

export const roles = (me: Me): Role[] => (me.superAdmin ? [...me.roles, 'super_admin'] : me.roles);
export const allowed = (me: Me, p: Parameters<typeof can>[1]) => can(roles(me), p);

export type Msg = { tone: 'ok' | 'bad' | 'warn' | 'info'; text: string } | null;

/** Runs an action with a busy flag and a plain-language result line. */
export function useRun() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(true);
    setMsg(null);
    try {
      const out = await fn();
      if (ok) setMsg({ tone: 'ok', text: ok });
      return out;
    } catch (e) {
      setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, setMsg, run };
}

export function Notice({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <Alert tone={msg.tone} role={msg.tone === 'bad' ? 'alert' : 'status'}>
      {msg.text}
    </Alert>
  );
}

/** Toggle buttons for one or many choices (aria-pressed). */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  multi,
  label,
}: {
  options: { id: T; label: string; disabled?: boolean }[];
  value: T[];
  onChange: (v: T[]) => void;
  multi?: boolean;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            disabled={o.disabled}
            aria-pressed={on}
            onClick={() =>
              onChange(multi ? (on ? value.filter((x) => x !== o.id) : [...value, o.id]) : [o.id])
            }
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50',
              on ? 'border-navy bg-navy text-on-primary' : 'border-line bg-card text-ink hover:bg-panel',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const TONE: Record<string, 'ok' | 'warn' | 'bad' | 'navy'> = {
  pass: 'ok',
  warning: 'warn',
  blocking: 'bad',
  fail: 'bad',
  'not applicable': 'navy',
};

/** Brand Check / compliance results, blocking items first. */
export function CheckList({ checks, compact }: { checks: Check[]; compact?: boolean }) {
  const t = useTranslations('cs');
  const locale = useLocale();
  const sorted = [...checks].sort((a, b) => Number(b.blocks) - Number(a.blocks));
  return (
    <ul className="flex flex-col divide-y divide-line" aria-label={t('checks')}>
      {sorted.map((c, i) => (
        <li
          key={`${c.rule}-${c.lang ?? ''}-${i}`}
          className={cn('flex items-start gap-3', compact ? 'py-1.5' : 'py-2')}
        >
          <Badge tone={TONE[c.status] ?? 'navy'} className="mt-0.5 shrink-0">
            {t(`checkStatus.${c.status === 'not applicable' ? 'na' : c.status}` as never)}
          </Badge>
          <div className="min-w-0 text-sm">
            <b className="block text-ink">
              {t.has(`ruleName.${c.rule}` as never) ? t(`ruleName.${c.rule}` as never) : c.rule}
            </b>
            <span className="text-ink-soft">{say(c.detail, locale)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Steps of a guided flow; done steps are links back. */
export function Steps({ steps, at }: { steps: { label: string; href?: string }[]; at: number }) {
  const t = useTranslations('cs');
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs" aria-label={t('steps')}>
      {steps.map((s, i) => {
        const state = i < at ? 'done' : i === at ? 'now' : 'next';
        const body = (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold',
              state === 'now' && 'border-navy bg-navy text-on-primary',
              state === 'done' && 'border-ok bg-ok-soft text-ok',
              state === 'next' && 'border-line text-ink-soft',
            )}
            aria-current={state === 'now' ? 'step' : undefined}
          >
            <span className="font-mono">{i + 1}</span> {s.label}
          </span>
        );
        return <li key={s.label}>{s.href && state === 'done' ? <Link href={s.href}>{body}</Link> : body}</li>;
      })}
    </ol>
  );
}

/** "Open a design first" with a link to the place that makes one. */
export function NeedDesign() {
  const t = useTranslations('cs');
  return (
    <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-ink-soft">
      {t('noDesignOpen')}{' '}
      <Link className="text-info underline" href="/studio/start-wizard">
        {t('startWizard')}
      </Link>{' '}
      ·{' '}
      <Link className="text-info underline" href="/studio/template-library">
        {t('openLibrary')}
      </Link>
    </p>
  );
}
