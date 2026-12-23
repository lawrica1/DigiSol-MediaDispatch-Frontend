import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      className={cn(
        'h-10 w-full min-w-0 rounded-md border border-line bg-paper px-3 text-sm text-ink placeholder:text-ink-faint aria-invalid:border-bad disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-[96px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-faint aria-invalid:border-bad disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}

// ponytail: native checkbox with shadcn styling; keeps onChange/FormData semantics. Swap to Radix if a tri-state is needed.
export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn(
        'size-4 shrink-0 cursor-pointer accent-navy disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      data-slot="select"
      className={cn('h-10 w-full rounded-md border border-line bg-paper px-2 text-sm text-ink', className)}
      {...props}
    />
  );
}
