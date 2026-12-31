import type { LucideIcon } from 'lucide-react';
import * as React from 'react';
import { useLocale } from 'next-intl';
import { cn, short } from '@/lib/utils';

const VARIANTS = {
  /** Page section. */
  panel: 'rounded-lg p-5',
  /** Stands alone on the page, e.g. guest review. */
  raised: 'rounded-lg p-6',
  /** Small card inside a section: list rows, selectable tiles. */
  item: 'rounded-md p-3 text-sm',
};

type CardTag = 'section' | 'div' | 'article' | 'ul' | 'li' | 'label' | 'button';

/** Padded by default. `as` sets the HTML element, `variant` the look; `className` overrides either. */
function Card<T extends CardTag = 'section'>({
  as,
  variant = 'panel',
  className,
  ...props
}: { as?: T; variant?: keyof typeof VARIANTS } & React.ComponentProps<T>) {
  const Tag = (as ?? 'section') as React.ElementType;
  return (
    <Tag
      data-slot="card"
      className={cn(
        'min-w-0 border bg-card text-card-foreground',
        VARIANTS[variant],
        // Same space under the title (or the row holding it) on every card.
        '[&>[data-slot=card-title]+*]:mt-3 [&>div:has(>[data-slot=card-title])+*]:mt-3',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        '@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6',
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return <h3 data-slot="card-title" className={cn('leading-snug font-semibold', className)} {...props} />;
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-description" className={cn('text-sm text-muted-foreground', className)} {...props} />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-action"
      className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('min-w-0', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-footer" className={cn('flex items-center [.border-t]:pt-6', className)} {...props} />
  );
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent };

/**
 * Stat card: label, figure, note.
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
    <div data-slot="kpi" className="flex flex-col rounded-lg border bg-card px-5 py-4 text-card-foreground">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm leading-snug font-medium text-muted-foreground">{label}</span>
        <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      </div>
      <b
        className={cn(
          'mt-2 block leading-tight font-semibold break-words text-ink',
          shown.length > 10 ? 'text-lg' : 'text-2xl',
        )}
      >
        {shown === exact ? (
          shown
        ) : (
          <abbr title={unit ? `${exact} ${unit}` : exact} className="no-underline">
            {shown}
          </abbr>
        )}
      </b>
      {caption ? <span className="mt-1 text-xs text-muted-foreground">{caption}</span> : null}
    </div>
  );
}
