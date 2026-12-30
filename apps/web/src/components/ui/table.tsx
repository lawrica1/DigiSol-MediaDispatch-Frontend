import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CardTitle } from './card';
import { Input } from './input';

// `relative` keeps screen-reader-only cells (absolutely positioned) inside the scroll box on narrow screens.
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    // Extra top margin when the table directly follows a row of Kpi cards.
    // Directly inside a Card it runs edge to edge, so the card is the only frame.
    // Focusable so keyboard users can scroll a wide table sideways (WCAG 2.1.1, axe scrollable-region-focusable).
    <div
      tabIndex={0}
      className={cn(
        'relative overflow-x-auto rounded-[10px] border border-line bg-card text-sm [:has([data-slot=kpi])+&]:mt-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy',
        '[[data-slot=card]>&]:-mx-4 [[data-slot=card]>&]:mt-3 [[data-slot=card]>&]:rounded-none [[data-slot=card]>&]:border-x-0 [[data-slot=card]>&]:focus-visible:-outline-offset-2',
        '[[data-slot=card]>&:last-child]:-mb-4 [[data-slot=card]>&:last-child]:rounded-b-[9px] [[data-slot=card]>&:last-child]:border-b-0',
        className,
      )}
    >
      <table
        className="w-full border-collapse [&_[data-slot=badge]]:font-sans [&_[data-slot=badge]]:font-medium [&_tbody_tr:last-child>td]:border-b-0"
        {...props}
      />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn(
        'h-10 whitespace-nowrap border-b border-line bg-panel px-4 text-left text-[12.5px] font-semibold tracking-wide text-ink-soft',
        className,
      )}
      {...props}
    />
  );
}
export function Td({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td
      className={cn(
        'h-12 border-b border-line px-4 py-2 align-middle text-ink-soft first:font-medium first:text-ink',
        className,
      )}
      {...props}
    />
  );
}
export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={className} {...props} />;
}

/** Title, filters (children) and search box above a table, inside the same Card. */
export function TableToolbar({
  title,
  searchLabel,
  query,
  onQuery,
  children,
}: {
  title: string;
  searchLabel: string;
  query: string;
  onQuery: (q: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <CardTitle className="mr-auto text-lg text-ink">{title}</CardTitle>
      {children}
      <Input
        type="search"
        aria-label={searchLabel}
        placeholder={searchLabel}
        maxLength={80}
        className="sm:w-56"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
    </div>
  );
}
