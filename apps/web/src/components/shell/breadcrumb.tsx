'use client';
import { findModule } from '@md/core';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { INNER_SCREENS } from '@/lib/nav';

/** Group › Module › Page. The module goes to its first page; an inner page also shows the page it opens from. */
export function Breadcrumb({ modules }: { modules: { id: string; tabs: string[] }[] }) {
  const t = useTranslations('shell');
  const tg = useTranslations('groups');
  const tm = useTranslations('modules');
  const { module, tab } = useParams<{ module?: string; tab?: string }>();
  const current = module ? findModule(module) : undefined;
  const mine = modules.find((m) => m.id === current?.id);
  const page = tab && mine?.tabs.includes(tab) ? tab : undefined;
  const parent = INNER_SCREENS[`${current?.id}/${tab}`];
  const link = 'block truncate rounded-sm hover:text-foreground hover:underline';
  const name = (slug: string) => tm(`${current!.id}.tabs.${slug}` as never);
  return (
    <nav aria-label={t('breadcrumb')} className="min-w-0 flex-1 basis-24 text-[13px] text-ink-faint">
      {current ? (
        <ol className="flex min-w-0 items-center gap-1">
          <li className="hidden shrink-0 xl:block">{tg(current.group as never)}</li>
          <li className="hidden min-w-0 shrink-[9] items-center gap-1 sm:flex">
            <ChevronRight aria-hidden className="hidden size-3.5 shrink-0 xl:block" />
            {mine?.tabs[0] ? (
              <Link href={`/${current.id}/${mine.tabs[0]}`} className={link}>
                {tm(`${current.id}.name` as never)}
              </Link>
            ) : (
              <span className="truncate">{tm(`${current.id}.name` as never)}</span>
            )}
          </li>
          {page && parent ? (
            <li className="hidden min-w-0 shrink-[9] items-center gap-1 xl:flex">
              <ChevronRight aria-hidden className="size-3.5 shrink-0" />
              <Link href={`/${current.id}/${parent}`} className={link}>
                {name(parent)}
              </Link>
            </li>
          ) : null}
          {page ? (
            <li className="flex min-w-0 items-center gap-1">
              <ChevronRight aria-hidden className="hidden size-3.5 shrink-0 sm:block" />
              <b aria-current="page" className="truncate text-foreground">
                {name(page)}
              </b>
            </li>
          ) : null}
        </ol>
      ) : null}
    </nav>
  );
}
