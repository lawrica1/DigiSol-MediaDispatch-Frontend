/** ISO 4217 currencies MediaDispatch bills in (SDD) and their minor-unit exponents. */
export const CURRENCIES = { XAF: 0, XOF: 0, GHS: 2, NGN: 2, KES: 2, USD: 2, EUR: 2 } as const;
export type Currency = keyof typeof CURRENCIES;

/** Amounts are always stored as integers in minor units (XAF has none, so 5000 means 5,000 FCFA). */
export function formatMoney(minor: number, currency: Currency, locale = 'fr-CM'): string {
  if (!Number.isSafeInteger(minor)) throw new RangeError('amount must be an integer in minor units');
  const exp = CURRENCIES[currency];
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: exp,
    maximumFractionDigits: exp,
  }).format(minor / 10 ** exp);
}

export function isCurrency(v: unknown): v is Currency {
  return typeof v === 'string' && Object.hasOwn(CURRENCIES, v);
}
