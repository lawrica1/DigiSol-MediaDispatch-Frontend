'use client';
import { CircleCheck, Info, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { dismissToast, toastDuration, toastStore, type Toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { Button } from './button';

/** Shows what `toast()` sends, mounted once in the app shell. Hovering or focusing the messages keeps them open. */
export function ToastHost() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get, toastStore.getServer);
  const [held, setHeld] = useState(false);
  // With no message left there is nothing to hover: the next one must time out again.
  if (held && !toasts.length) setHeld(false);
  return (
    <div
      // Always on the page, so screen readers announce each message added to it.
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2 sm:left-auto sm:w-96"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {toasts.map((x) => (
        <ToastItem key={x.id} toast={x} held={held} />
      ))}
    </div>
  );
}

function ToastItem({ toast: { id, text, tone }, held }: { toast: Toast; held: boolean }) {
  const t = useTranslations('shell');
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => dismissToast(id), toastDuration(text));
    return () => clearTimeout(timer);
  }, [id, text, held]);
  const Icon = tone === 'ok' ? CircleCheck : Info;
  return (
    <div
      data-testid="toast"
      className="pointer-events-auto flex w-full animate-in items-start gap-2.5 rounded-lg border bg-popover py-2 pr-2 pl-3.5 text-sm text-popover-foreground shadow-lg fade-in-0 slide-in-from-bottom-2"
    >
      <Icon aria-hidden className={cn('mt-1.5 size-4 shrink-0', tone === 'ok' ? 'text-ok' : 'text-info')} />
      <p className="min-w-0 flex-1 py-1 break-words">{text}</p>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-ink-soft"
        aria-label={t('dismiss')}
        title={t('dismiss')}
        onClick={() => dismissToast(id)}
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}
