'use client';
import * as React from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { useCanOpen } from '@/lib/access';
import { cn } from '@/lib/utils';

export interface KpiAction {
  /** Page with the data behind the figure, or `#id` of a section of this page. Not a link if the person can't open it. */
  href?: string;
  /** Used instead of `href` when the person can't open that page. */
  fallback?: string;
  /** Shows the data on this page instead, e.g. by setting the list's filter. */
  onClick?: () => void;
  /** With `onClick`: the list currently shows this card's data. */
  active?: boolean;
  /** With `onClick`: id of the list, scrolled to when it is out of sight. */
  target?: string;
}

const FRAME =
  'flex min-h-36 min-w-0 flex-col rounded-xl border bg-card p-4 text-left text-card-foreground sm:min-h-40 sm:p-5';
const INTERACTIVE =
  'cursor-pointer outline-none transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring';

function reveal(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const { top } = el.getBoundingClientRect();
  if (top < 0 || top > window.innerHeight * 0.7) el.scrollIntoView();
}

/** The stat card's box: a link, a button or a plain box. */
export function KpiFrame({
  href: wanted,
  fallback,
  onClick,
  active,
  target,
  children,
}: KpiAction & { children: React.ReactNode }) {
  const canOpenWanted = useCanOpen(wanted);
  const canOpenFallback = useCanOpen(fallback);
  const href = canOpenWanted ? wanted : (fallback ?? wanted);
  const allowed = canOpenWanted || canOpenFallback;
  const here = usePathname() === href;
  if (href?.startsWith('#'))
    return (
      <a data-slot="kpi" href={href} className={cn(FRAME, INTERACTIVE)}>
        {children}
      </a>
    );
  if (href && allowed && !here)
    return (
      <Link data-slot="kpi" href={href} className={cn(FRAME, INTERACTIVE)}>
        {children}
      </Link>
    );
  if (onClick)
    return (
      <button
        data-slot="kpi"
        type="button"
        aria-pressed={active ?? false}
        onClick={() => {
          onClick();
          // After the list has been drawn again with the new filter.
          if (target) requestAnimationFrame(() => reveal(target));
        }}
        className={cn(FRAME, INTERACTIVE, active && 'border-primary ring-1 ring-primary')}
      >
        {children}
      </button>
    );
  return (
    <div data-slot="kpi" className={FRAME}>
      {children}
    </div>
  );
}
