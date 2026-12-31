'use client';
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog } from 'radix-ui';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from '@/i18n/navigation';
import { searchPages, type SearchPage } from '@/lib/page-search';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const noSubscription = () => () => undefined;
const isApple = () => /mac|iphone|ipad/i.test(navigator.userAgent);

/** Button and Ctrl+K (⌘K) dialog that jumps to any page the person may open. */
export function PageSearch({ pages }: { pages: SearchPage[] }) {
  const t = useTranslations('shell');
  const [open, setOpen] = useState(false);
  const apple = useSyncExternalStore(noSubscription, isApple, () => false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
      if (e.defaultPrevented) return;
      e.preventDefault(); // the browser's own Ctrl+K goes to its address bar
      // Never on top of another dialog or menu: a confirmation must be answered first.
      if (document.querySelector('[role=dialog], [role=alertdialog], [role=menu]')) return;
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="font-normal text-ink-soft xl:w-52 xl:justify-start xl:px-3"
          aria-keyshortcuts="Control+K Meta+K"
          title={t('searchPages')}
        >
          <Search aria-hidden />
          <span className="sr-only text-[13px] xl:not-sr-only">{t('searchPages')}</span>
          <kbd
            aria-hidden
            className="ml-auto hidden rounded border border-line bg-panel px-1.5 font-sans text-[11px] text-ink-faint xl:inline"
          >
            {apple ? '⌘K' : 'Ctrl K'}
          </kbd>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[10dvh] left-1/2 z-50 flex max-h-[75dvh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <Dialog.Title className="sr-only">{t('searchPages')}</Dialog.Title>
          {/* Mounted on opening, so each search starts empty. */}
          <SearchBox pages={pages} onDone={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SearchBox({ pages, onDone }: { pages: SearchPage[]; onDone: () => void }) {
  const t = useTranslations('shell');
  const router = useRouter();
  const uid = useId();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const found = searchPages(pages, query);

  const move = (to: number) => {
    const next = (to + found.length) % found.length;
    setIndex(next);
    list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };
  const go = (p: SearchPage) => {
    onDone();
    router.push(p.href);
  };

  return (
    <>
      <div className="flex items-center gap-2.5 border-b px-4">
        <Search aria-hidden className="size-4 shrink-0 text-ink-faint" />
        <input
          autoFocus
          // The dialog shows a single field that always has focus: the caret is its focus mark.
          data-slot="page-search-input"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-faint sm:text-sm"
          role="combobox"
          aria-label={t('searchPages')}
          aria-expanded={found.length > 0}
          aria-controls={`${uid}-list`}
          aria-autocomplete="list"
          aria-activedescendant={found.length ? `${uid}-${index}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('searchPlaceholder')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
            if (list.current) list.current.scrollTop = 0;
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !found.length) return;
            if (e.key === 'ArrowDown') move(index + 1);
            else if (e.key === 'ArrowUp') move(index - 1);
            else if (e.key === 'Enter') go(found[index]!);
            else return;
            e.preventDefault();
          }}
        />
      </div>
      <ul
        ref={list}
        id={`${uid}-list`}
        role="listbox"
        aria-label={t('searchPages')}
        className={cn('min-h-0 overflow-y-auto p-1.5', !found.length && 'hidden')}
      >
        {found.map((p, i) => (
          <li
            key={p.href}
            id={`${uid}-${i}`}
            role="option"
            aria-selected={i === index}
            className={cn(
              'flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-2.5 py-2 text-sm',
              i === index && 'bg-sidebar-active text-sidebar-active-ink',
            )}
            onMouseMove={() => i !== index && setIndex(i)}
            onClick={() => go(p)}
          >
            <span className="truncate font-medium">{p.page}</span>
            <span className={cn('max-w-[50%] shrink-0 truncate text-xs', i !== index && 'text-ink-faint')}>
              {p.module}
            </span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className={cn('text-sm text-ink-soft', !found.length && 'px-4 py-6 text-center')}>
        {found.length ? null : t('searchNone', { query: query.trim() })}
      </p>
    </>
  );
}
