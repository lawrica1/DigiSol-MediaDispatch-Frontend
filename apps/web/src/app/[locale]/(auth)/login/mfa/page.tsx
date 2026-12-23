import { toLocale } from '@/i18n/routing';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { MfaForm } from '@/components/auth/mfa-form';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'auth' });
  return { title: t('mfaTitle') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations('auth');
  return (
    <AuthCard title={t('mfaTitle')} subtitle={t('mfaSubtitle')}>
      <Suspense>
        <MfaForm />
      </Suspense>
    </AuthCard>
  );
}
