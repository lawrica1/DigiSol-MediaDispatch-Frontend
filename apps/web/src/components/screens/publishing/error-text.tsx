'use client';
import { useTranslations } from 'next-intl';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const KINDS = [
  'auth',
  'permission',
  'validation',
  'policy',
  'rate_limit',
  'quota',
  'platform',
  'network',
] as const;
type Kind = (typeof KINDS)[number];

/**
 * A platform failure in plain language, with the platform's own technical text folded away
 * for whoever has to report it. The raw message never leads: it can name endpoints and status codes.
 */
export function ErrorText({
  error,
}: {
  error: { kind?: string; code?: string; message?: string } | null | undefined;
}) {
  const t = useTranslations('pub');
  if (!error) return null;
  const kind: Kind | 'unknown' =
    error.code === 'needs_confirmation'
      ? 'network'
      : KINDS.includes(error.kind as Kind)
        ? (error.kind as Kind)
        : 'unknown';
  return (
    <div className="text-xs">
      <p className="text-bad">{t(`errorKind.${kind}`)}</p>
      {error.message ? (
        <Collapsible className="mt-0.5 text-ink-faint">
          <CollapsibleTrigger className="cursor-pointer rounded-sm underline underline-offset-4">
            {t('technicalDetail')}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <p className="mt-0.5 break-all font-mono">{error.message}</p>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
