import { describe, expect, it } from 'vitest';
import {
  AppError,
  CURRENCIES,
  findModule,
  formatMoney,
  isAppError,
  isCurrency,
  isUuid,
  MODULES,
  newId,
  PERMISSIONS,
} from './index.js';

describe('ids', () => {
  it('mints sortable UUIDv7 values', () => {
    const a = newId();
    const b = newId();
    expect(isUuid(a)).toBe(true);
    expect(a[14]).toBe('7');
    expect(a < b).toBe(true);
    expect(isUuid('nope')).toBe(false);
  });
});

describe('errors', () => {
  it('maps codes to HTTP statuses', () => {
    const e = new AppError('forbidden');
    expect(e.status).toBe(403);
    expect(isAppError(e)).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
    expect(new AppError('validation_failed', 'bad', { email: 'required' }).fields).toEqual({
      email: 'required',
    });
  });
});

describe('modules', () => {
  it('has the 22 modules and 132 child tabs of design pack v1.0', () => {
    expect(MODULES).toHaveLength(22);
    expect(MODULES.reduce((n, m) => n + m.tabs.length, 0)).toBe(132);
  });
  it('uses unique ids and tab slugs per module and known permissions', () => {
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(22);
    for (const m of MODULES) {
      expect(new Set(m.tabs.map((t) => t.slug)).size).toBe(m.tabs.length);
      expect(PERMISSIONS).toContain(m.permission);
    }
    expect(findModule('studio')?.tabs.map((t) => t.label)).toContain('Template Library');
    expect(findModule('nope')).toBeUndefined();
  });
});

describe('money', () => {
  it('formats XAF without decimals and USD with two', () => {
    expect(formatMoney(5000, 'XAF', 'en-US')).toMatch(/5,000/);
    expect(formatMoney(1999, 'USD', 'en-US')).toBe('$19.99');
    expect(CURRENCIES.XAF).toBe(0);
  });
  it('rejects non-integer minor units', () => {
    expect(() => formatMoney(1.5, 'XAF')).toThrow(RangeError);
  });
  it('validates currencies', () => {
    expect(isCurrency('XOF')).toBe(true);
    expect(isCurrency('BTC')).toBe(false);
  });
});
