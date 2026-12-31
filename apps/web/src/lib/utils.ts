import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Short figure for stat cards: 950, 5K, 12.5K, 1.2M (12,5K in French). */
export function short(n: number, locale: string) {
  const s = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  return locale === 'fr' ? s.replace('.', ',') : s;
}

/** Table search: true when any of the values contains the query (case ignored; an empty query matches all). */
export function matches(query: string, ...values: (string | null | undefined)[]) {
  const q = query.trim().toLowerCase();
  return !q || values.some((v) => v?.toLowerCase().includes(q));
}
