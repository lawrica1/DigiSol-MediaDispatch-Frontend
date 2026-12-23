import { toLocale } from '@/i18n/routing';
import { findModule } from '@md/core';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { ModuleTabs } from '@/components/shell/module-tabs';
import { ScreenFor } from '@/components/screens/registry';
import { getMe } from '@/lib/api-server';
import { PREF } from '@/lib/cookies';
import { visibleModules } from '@/lib/nav';

/** Screens reached by a link rather than a tab (the sandbox payment page that providers send the payer to). */
const LINKED_SCREENS: Record<string, string[]> = { billing: ['sandbox-checkout'] };
const known = (m: { id: string; tabs: readonly { slug: string }[] }, tab: string) =>
  m.tabs.some((x) => x.slug === tab) || !!LINKED_SCREENS[m.id]?.includes(tab);

type P = { params: Promise<{ locale: string; module: string; tab: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { module, tab } = await params;
  const locale = toLocale((await params).locale);
  const m = findModule(module);
  if (!m || !known(m, tab)) return {};
  const t = await getTranslations({ locale, namespace: 'modules' });
  if (!m.tabs.some((x) => x.slug === tab)) return { title: t(`${m.id}.name` as never) };
  return { title: `${t(`${m.id}.tabs.${tab}` as never)} · ${t(`${m.id}.name` as never)}` };
}

export default async function ModuleScreen({ params }: P) {
  const { module, tab } = await params;
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const m = findModule(module);
  if (!m || !known(m, tab)) notFound();
  const me = (await getMe()).data;
  if (!me || !visibleModules(me.roles, me.superAdmin).some((v) => v.id === m.id)) notFound();
  const t = await getTranslations('modules');
  const tg = await getTranslations('groups');
  return (
    <div className="mx-auto max-w-[1280px]">
      <header>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[.08em] text-info">
          {String(m.n).padStart(2, '0')} · {tg(m.group as never)}
        </p>
        <h1 className="mt-0.5 text-2xl font-semibold text-navy">{t(`${m.id}.name` as never)}</h1>
      </header>
      <ModuleTabs module={m.id} tabs={m.tabs.map((x) => x.slug)} active={tab} />
      {/* keyed by workspace so a switch reloads the screen's data */}
      <ScreenFor
        key={(await cookies()).get(PREF.workspace)?.value ?? 'none'}
        module={m.id}
        tab={tab}
        me={me}
      />
    </div>
  );
}
