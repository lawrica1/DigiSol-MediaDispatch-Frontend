import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// `relative` keeps screen-reader-only cells (absolutely positioned) inside the scroll box on narrow screens.
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    // Extra top margin when the table directly follows a row of Kpi cards.
    // Focusable so keyboard users can scroll a wide table sideways (WCAG 2.1.1, axe scrollable-region-focusable).
    <div
      tabIndex={0}
      className="relative w-full overflow-x-auto [:has([data-slot=kpi])+&]:mt-3 rounded-[10px] border border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
    >
      <table className={cn('w-full border-collapse text-sm', className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn(
        'whitespace-nowrap border-b border-line px-3 py-2 text-left text-[12.5px] font-semibold text-navy',
        className,
      )}
      {...props}
    />
  );
}
export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('border-b border-line-soft px-3 py-2 align-middle', className)} {...props} />;
}
export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={className} {...props} />;
}
