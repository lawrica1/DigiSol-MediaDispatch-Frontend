'use client';
import { useSearchParams } from 'next/navigation';

/** A filter's starting value from the link that opened the page, e.g. `?status=suspended`; unknown values are ignored. */
export function useQueryValue<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const v = useSearchParams().get(name);
  return allowed.find((a) => a === v) ?? fallback;
}
