'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { CardTitle } from './card';
import { Input } from './input';

function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return (
    <div
      data-slot="table-container"
      // Focusable so keyboard users can scroll a wide table sideways (WCAG 2.1.1, axe scrollable-region-focusable).
      tabIndex={0}
      className={cn(
        'relative w-full overflow-x-auto rounded-lg border outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/80 [:has([data-slot=kpi])+&]:mt-3',
        // Directly inside a Card it runs edge to edge, so the card is the only frame.
        '[[data-slot=card]>&]:-mx-5 [[data-slot=card]>&]:mt-4 [[data-slot=card]>&]:w-auto [[data-slot=card]>&]:rounded-none [[data-slot=card]>&]:border-x-0 [[data-slot=card]>&]:focus-visible:ring-inset',
        '[[data-slot=card]>&_tr>*:first-child]:pl-5 [[data-slot=card]>&_tr>*:last-child]:pr-5',
        '[[data-slot=card]>&:last-child]:-mb-5 [[data-slot=card]>&:last-child]:rounded-b-lg [[data-slot=card]>&:last-child]:border-b-0',
      )}
    >
      <table data-slot="table" className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  return (
    <thead data-slot="table-header" className={cn('bg-muted/50 [&_tr]:border-b', className)} {...props} />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

function TableFooter({ className, ...props }: React.ComponentProps<'tfoot'>) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn('border-t bg-muted/50 font-medium [&>tr]:last:border-b-0', className)}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        'border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted',
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      data-slot="table-head"
      className={cn(
        'h-10 px-3 text-left align-middle font-medium whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<'td'>) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        'px-3 py-2.5 align-middle [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        className,
      )}
      {...props}
    />
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<'caption'>) {
  return (
    <caption
      data-slot="table-caption"
      className={cn('mt-4 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

/** Title, filters (children) and search box above a table, inside the same Card. */
function TableToolbar({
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
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <CardTitle className="mr-auto">{title}</CardTitle>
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

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
  TableToolbar,
};
