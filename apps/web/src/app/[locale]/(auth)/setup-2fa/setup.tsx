'use client';
import { useSearchParams } from 'next/navigation';
import { pathForStep, safeReturnTo } from '@/components/auth/after-sign-in';
import { TotpSetup } from '@/components/auth/totp-setup';
import { useRouter } from '@/i18n/navigation';

export function SetupTwoFactor() {
  const router = useRouter();
  const returnTo = safeReturnTo(useSearchParams().get('returnTo'));
  return <TotpSetup onDone={(next) => router.replace(pathForStep(next, returnTo))} />;
}
