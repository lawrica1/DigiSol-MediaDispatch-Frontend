'use client';
import { EllipsisVertical } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from './button';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

/** ⋮ button that opens a row's actions (Buttons as children). Closes after any of them is pressed. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label}>
          <EllipsisVertical aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={label}
        onClick={() => setOpen(false)}
        className="w-auto min-w-40 p-1 [&_button]:w-full [&_button]:justify-start"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
