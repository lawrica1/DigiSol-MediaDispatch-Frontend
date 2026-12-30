import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-block whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11.5px] font-semibold',
  {
    variants: {
      tone: {
        ok: 'bg-ok-soft text-ok',
        warn: 'bg-warn-soft text-warn',
        bad: 'bg-bad-soft text-bad',
        navy: 'bg-navy-soft text-navy',
        info: 'bg-info-soft text-info',
        internal: 'bg-navy text-on-primary rounded px-1.5 tracking-wider text-[10px]',
        client: 'bg-warn text-on-primary rounded px-1.5 tracking-wider text-[10px]',
      },
    },
    defaultVariants: { tone: 'navy' },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}
