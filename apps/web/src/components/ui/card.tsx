import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      data-slot="card"
      className={cn('min-w-0 rounded-[10px] border border-line bg-card p-4', className)}
      {...props}
    />
  );
}
export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 className={cn('text-[15px] font-semibold text-navy', className)} {...props} />;
}
export function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-[10px] border border-t-4 border-line border-t-blue bg-card px-4 py-3">
      <span className="block text-[13px] text-ink-soft">{label}</span>
      <b className="block text-2xl leading-tight text-navy">{value}</b>
      {note ? <em className="font-mono text-xs not-italic text-ink-faint">{note}</em> : null}
    </div>
  );
}
