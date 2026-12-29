import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { INNER_SCREENS } from '@/lib/nav';
import { cn } from '@/lib/utils';

/** Child tabs as links (each tab has its own URL), navy underline on the active one (CoreSuite pattern). */
export function ModuleTabs({ module, tabs, active }: { module: string; tabs: string[]; active: string }) {
  const t = useTranslations('modules');
  const ts = useTranslations('shell');
  // an inner page has no tab of its own: the tab it opens from is marked instead
  const current = INNER_SCREENS[`${module}/${active}`] ?? active;
  const shown = tabs.filter((slug) => !(`${module}/${slug}` in INNER_SCREENS));
  return (
    <nav
      aria-label={ts('sections')}
      className="my-4 flex gap-0.5 overflow-x-auto border-b border-line [scrollbar-width:thin]"
    >
      {shown.map((slug) => (
        <Link
          key={slug}
          href={`/${module}/${slug}`}
          aria-current={slug === current ? 'page' : undefined}
          className={cn(
            'whitespace-nowrap border-b-[3px] border-transparent px-3 py-2 text-[13px] font-semibold text-ink-soft hover:text-ink',
            slug === current && 'border-navy text-navy',
          )}
        >
          {t(`${module}.tabs.${slug}` as never)}
        </Link>
      ))}
    </nav>
  );
}
