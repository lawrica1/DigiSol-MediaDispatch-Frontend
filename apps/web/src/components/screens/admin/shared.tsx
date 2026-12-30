'use client';
/** Shared pieces for the Security, Settings and Super Admin screens (3.6). */
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

export type Tone = 'ok' | 'warn' | 'bad' | 'navy' | 'info';

/** A status word in the user's language, with its colour as a second cue (never colour alone). */
export function AdmBadge({ value, tone }: { value: string; tone?: Tone }) {
  const t = useTranslations('adm');
  const label = t.has(`st.${value}` as never) ? t(`st.${value}` as never) : value;
  return <Badge tone={tone ?? 'navy'}>{label}</Badge>;
}

export const statusTone = (s: string): Tone =>
  ['active', 'ok', 'delivered', 'done', 'live', 'healthy', 'closed_ok'].includes(s)
    ? 'ok'
    : ['failed', 'gave_up', 'down', 'suspended', 'revoked', 'closed', 'expired', 'missing'].includes(s)
      ? 'bad'
      : [
            'pending',
            'cooling_off',
            'running',
            'degraded',
            'read_only',
            'test',
            'waiting_on_digisol',
            'open',
          ].includes(s)
        ? 'warn'
        : 'navy';

/**
 * A secret shown once (API key, token, webhook signing secret): it is never shown again, so the person
 * copies it now. The value is in a read-only field so it can also be selected by hand.
 */
export function SecretOnce({ label, secret, onDone }: { label: string; secret: string; onDone: () => void }) {
  const t = useTranslations('adm');
  const [copied, setCopied] = useState(false);
  return (
    <Alert tone="warn">
      <p className="font-semibold">{t('secretOnce')}</p>
      <label className="mt-2 block text-xs font-medium" htmlFor="secret-once">
        {label}
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <Input
          id="secret-once"
          readOnly
          value={secret}
          className="h-8 flex-1 bg-card font-mono text-xs md:text-xs"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard?.writeText(secret).catch(() => undefined);
            setCopied(true);
          }}
        >
          {copied ? t('copied') : t('copy')}
        </Button>
        <Button size="sm" onClick={onDone}>
          {t('savedIt')}
        </Button>
      </div>
    </Alert>
  );
}

/** Ticks for a set of scopes or events, in a fieldset with a visible legend. */
export function CheckGroup({
  legend,
  options,
  value,
  onChange,
  labelOf,
  idPrefix,
}: {
  legend: string;
  options: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
  labelOf?: (o: string) => string;
  idPrefix: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1 text-[13px] font-semibold text-ink">{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-1">
        {options.map((o) => {
          const id = `${idPrefix}-${o.replace(/[^a-z0-9]/gi, '-')}`;
          return (
            <label key={o} htmlFor={id} className="flex min-h-7 min-w-0 items-center gap-2 text-sm">
              <Checkbox
                id={id}
                className="size-5"
                checked={value.includes(o)}
                onCheckedChange={(checked) =>
                  onChange(checked === true ? [...value, o] : value.filter((x) => x !== o))
                }
              />
              <span className="min-w-0 break-all font-mono text-xs">{labelOf ? labelOf(o) : o}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
