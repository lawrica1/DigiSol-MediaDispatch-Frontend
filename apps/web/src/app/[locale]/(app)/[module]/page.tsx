import { toLocale } from '@/i18n/routing';
import { findModule } from '@md/core';
import { notFound } from 'next/navigation';
import { redirect } from '@/i18n/navigation';

export default async function ModuleIndex({
  params,
}: {
  params: Promise<{ locale: string; module: string }>;
}) {
  const { module } = await params;
  const locale = toLocale((await params).locale);
  const m = findModule(module);
  if (!m) notFound();
  redirect({ href: `/${m.id}/${m.tabs[0]!.slug}`, locale });
}
