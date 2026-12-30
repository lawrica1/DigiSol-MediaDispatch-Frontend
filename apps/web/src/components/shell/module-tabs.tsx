import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { INNER_SCREENS } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { tabsListVariants } from '@/components/ui/tabs-list';

/** Child tabs in the shadcn Tabs style. They stay links, not role=tab: each one has its own URL. */
export function ModuleTabs({ module, tabs, active }: { module: string; tabs: string[]; active: string }) {
  const t = useTranslations('modules');
  const ts = useTranslations('shell');
  // an inner page has no tab of its own: the tab it opens from is marked instead
  const current = INNER_SCREENS[`${module}/${active}`] ?? active;
  const shown = tabs.filter((slug) => !(`${module}/${slug}` in INNER_SCREENS));
  return (
    <nav aria-label={ts('sections')} className="my-4 overflow-x-auto rounded-lg [scrollbar-width:thin]">
      <div className={cn(tabsListVariants(), 'h-9 w-max')}>
        {shown.map((slug) => (
          <Link
            key={slug}
            href={`/${module}/${slug}`}
            aria-current={slug === current ? 'page' : undefined}
            className="inline-flex h-full items-center justify-center rounded-md border border-transparent px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm dark:aria-[current=page]:border-input dark:aria-[current=page]:bg-input/30"
          >
            {t(`${module}.tabs.${slug}` as never)}
          </Link>
        ))}
      </div>
    </nav>
  );
}
