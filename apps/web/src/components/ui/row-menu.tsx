import { EllipsisVertical } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button } from './button';

/** ⋮ button that opens a row's actions. A native popover, so the table's scroll box never clips it. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={label} popoverTarget={id}>
        <EllipsisVertical aria-hidden />
      </Button>
      <div
        id={id}
        popover="auto"
        onClick={(e) => e.currentTarget.hidePopover()}
        className="inset-auto m-0 min-w-40 rounded-md border border-line bg-card p-1 text-ink shadow-lg [position-area:bottom_span-left] [position-try-fallbacks:flip-block] [&_button]:w-full [&_button]:justify-start"
      >
        {children}
      </div>
    </>
  );
}
