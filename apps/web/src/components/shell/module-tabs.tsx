import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/** Child tabs as links (each tab has its own URL), navy underline on the active one (CoreSuite pattern). */
export function ModuleTabs({ module, tabs, active }: { module: string; tabs: string[]; active: string }) {
  const t = useTranslations('modules');
  const ts = useTranslations('shell');
  return (
    <nav
      aria-label={ts('sections')}
      className="my-4 flex gap-0.5 overflow-x-auto border-b border-line [scrollbar-width:thin]"
    >
      {tabs.map((slug) => (
        <Link
          key={slug}
          href={`/${module}/${slug}`}
          aria-current={slug === active ? 'page' : undefined}
          className={cn(
            'whitespace-nowrap border-b-[3px] border-transparent px-3 py-2 text-[13px] font-semibold text-ink-soft hover:text-ink',
            slug === active && 'border-navy text-navy',
          )}
        >
          {t(`${module}.tabs.${slug}` as never)}
        </Link>
      ))}
    </nav>
  );
}
