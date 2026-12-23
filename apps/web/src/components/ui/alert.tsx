import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  info: 'border-info bg-info-soft text-ink',
  ok: 'border-ok bg-ok-soft text-ink',
  warn: 'border-warn bg-warn-soft text-ink',
  bad: 'border-bad bg-bad-soft text-ink',
} as const;

export function Alert({
  tone = 'info',
  className,
  ...props
}: ComponentProps<'div'> & { tone?: keyof typeof TONES }) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cn('rounded-md border-l-4 px-3 py-2 text-sm', TONES[tone], className)}
      {...props}
    />
  );
}
