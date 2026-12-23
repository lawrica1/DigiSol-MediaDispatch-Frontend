import { toLocale } from '@/i18n/routing';
import { redirect } from '@/i18n/navigation';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  redirect({ href: '/dashboard', locale });
}
