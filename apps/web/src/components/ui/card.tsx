import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ElementType } from 'react';
import { useLocale } from 'next-intl';
import { cn, short } from '@/lib/utils';

const VARIANTS = {
  /** Page section. */
  panel: 'rounded-[10px] p-4',
  /** Stands out from the page: stat cards, sign-in, guest review. */
  raised: 'rounded-xl bg-card p-6 shadow-sm',
  /** Small card inside a section: list rows, selectable tiles. */
  item: 'rounded-md p-3 text-sm',
};

type CardTag = 'section' | 'div' | 'article' | 'ul' | 'li' | 'label' | 'button';

/** Every card in the app. `as` sets the HTML element, `variant` the look; `className` overrides either. */
export function Card<T extends CardTag = 'section'>({
  as,
  variant = 'panel',
  className,
  ...props
}: { as?: T; variant?: keyof typeof VARIANTS } & ComponentProps<T>) {
  const Tag = (as ?? 'section') as ElementType;
  return (
    <Tag
      data-slot="card"
      className={cn('min-w-0 border border-line', VARIANTS[variant], className)}
      {...props}
    />
  );
}
export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 className={cn('text-[15px] font-semibold text-navy', className)} {...props} />;
}
/**
 * Stat card. The icon colours follow the position in the row.
 * Pass figures as numbers: they are shortened here (10,000 shows as 10K, the exact figure on hover).
 * For money pass the amount and its currency as `unit`, shown under the figure ("XAF · of 100K").
 */
export function Kpi({
  label,
  value,
  note,
  unit,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  note?: string;
  unit?: string;
  icon: LucideIcon;
}) {
  const locale = useLocale();
  const shown = typeof value === 'number' ? short(value, locale) : value;
  const exact =
    typeof value === 'number'
      ? new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 }).format(value)
      : value;
  const caption = [unit, note].filter(Boolean).join(' · ');
  return (
    <Card
      as="div"
      variant="raised"
      data-slot="kpi"
      className="kpi flex min-h-36 flex-col rounded-2xl border-line-soft p-4 shadow-[0_6px_20px_rgb(32_38_46/0.07)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-[15px] leading-snug font-medium text-ink-soft">{label}</span>
        <span className="kpi-icon grid size-10 shrink-0 place-items-center rounded-lg">
          <Icon aria-hidden className="size-5" />
        </span>
      </div>
      <b
        className={cn(
          'mt-auto block pt-4 leading-tight font-semibold break-words text-ink',
          shown.length > 10 ? 'text-xl' : 'text-4xl',
        )}
      >
        {shown === exact ? (
          shown
        ) : (
          <abbr
            title={unit ? `${exact} ${unit}` : exact}
            className="underline decoration-current/30 decoration-dotted decoration-3 underline-offset-8"
          >
            {shown}
          </abbr>
        )}
      </b>
      {caption ? <span className="mt-2 text-sm text-ink-faint">{caption}</span> : null}
    </Card>
  );
}
