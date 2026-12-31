import { findModule } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { Card, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MODULE_PHASE, TAB_PHASE } from '@/lib/nav';

/** Honest placeholder: names the sub-phase that builds this screen and, in English, the design-pack purpose and rules. */
export function Placeholder({ module, tab }: { module: string; tab: string }) {
  const t = useTranslations('screens');
  const tm = useTranslations('modules');
  const locale = useLocale();
  const m = findModule(module)!;
  return (
    <Card className="border-dashed" data-testid="placeholder">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>{tm(`${module}.tabs.${tab}` as never)}</CardTitle>
        <Badge tone="info">
          {t('arrivesIn', { phase: TAB_PHASE[`${module}/${tab}`] ?? MODULE_PHASE[module] ?? '3.x' })}
        </Badge>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-ink-soft">{t('placeholderBody')}</p>
      {locale === 'en' ? (
        <>
          <p className="mt-4 text-sm">
            <b className="text-foreground">{t('purpose')}:</b> {m.purpose}
          </p>
          {m.rules.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
              {m.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
