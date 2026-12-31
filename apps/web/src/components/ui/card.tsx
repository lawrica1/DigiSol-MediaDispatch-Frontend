import type { LucideIcon } from 'lucide-react';
import * as React from 'react';
import { useLocale } from 'next-intl';
import { cn, short } from '@/lib/utils';
import { KpiFrame, type KpiAction } from './kpi-frame';
import { kpiTone, type KpiTone } from './kpi-tone';

const VARIANTS = {
  /** Page section. */
  panel: 'rounded-xl p-5',
  /** Stands alone on the page, e.g. guest review. */
  raised: 'rounded-xl p-6',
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

const TONES: Record<KpiTone, string> = {
  brand: 'bg-navy/10 text-navy',
  blue: 'bg-stat-blue/10 text-stat-blue',
  green: 'bg-stat-green/10 text-stat-green',
  orange: 'bg-stat-orange/10 text-stat-orange',
  purple: 'bg-stat-purple/10 text-stat-purple',
  pink: 'bg-stat-pink/10 text-stat-pink',
  red: 'bg-bad/10 text-bad',
};

/**
 * Stat card: label, figure, note.
 * Pass figures as numbers: they are shortened here (10,000 shows as 10K, the exact figure on hover).
 * For money pass the amount and its currency as `unit`, shown under the figure ("XAF · of 100K").
 * Give every card `href` or `onClick` so it opens the data behind its figure.
 */
export function Kpi({
  label,
  value,
  note,
  unit,
  icon: Icon,
  tone = kpiTone(Icon),
  ...action
}: KpiAction & {
  label: string;
  value: string | number;
  note?: string;
  unit?: string;
  icon: LucideIcon;
  /** Colour of the icon badge; by default it follows the icon's meaning. */
  tone?: KpiTone;
}) {
  const locale = useLocale();
  const shown = typeof value === 'number' ? short(value, locale) : value;
  const exact =
    typeof value === 'number'
      ? new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 }).format(value)
      : value;
  const caption = [unit, note].filter(Boolean).join(' · ');
  return (
    <KpiFrame {...action}>
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm font-medium text-muted-foreground">{label}</span>
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', TONES[tone])}>
          <Icon aria-hidden className="size-4.5" />
        </span>
      </span>
      <b
        className={cn(
          'mt-auto block pt-6 leading-none font-bold tracking-tight break-words tabular-nums',
          // Long values step down a size so they fit instead of being clipped.
          shown.length > 11 ? 'text-2xl' : shown.length > 6 ? 'text-3xl' : 'text-3xl sm:text-4xl',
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
      {caption ? <span className="mt-2 text-sm text-muted-foreground">{caption}</span> : null}
    </KpiFrame>
  );
}
