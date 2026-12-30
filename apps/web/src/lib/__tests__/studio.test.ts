import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import fr from '../../../messages/fr.json';
import {
  UNDO_STEPS,
  bytes,
  historyInit,
  historyPush,
  historyRedo,
  historyUndo,
  isMessagingFormat,
  say,
  xaf,
} from '../studio';
import { short } from '../utils';

describe('undo history (50 steps)', () => {
  it('undoes and redoes in order', () => {
    let h = historyInit(0);
    h = historyPush(h, 1);
    h = historyPush(h, 2);
    h = historyUndo(h);
    expect(h.present).toBe(1);
    h = historyUndo(h);
    expect(h.present).toBe(0);
    expect(historyUndo(h)).toBe(h);
    h = historyRedo(h);
    expect(h.present).toBe(1);
    h = historyPush(h, 5);
    expect(h.future).toEqual([]);
    expect(historyRedo(h)).toBe(h);
  });
  it('keeps at most 50 past states and ignores no-op pushes', () => {
    let h = historyInit(0);
    for (let i = 1; i <= 80; i++) h = historyPush(h, i);
    expect(h.past).toHaveLength(UNDO_STEPS);
    expect(UNDO_STEPS).toBe(50);
    expect(h.past[0]).toBe(30);
    expect(historyPush(h, h.present)).toBe(h);
  });
});

describe('format helpers', () => {
  it('treats WhatsApp and messaging formats as messaging (Lite export by default)', () => {
    expect(isMessagingFormat('wa-status')).toBe(true);
    expect(isMessagingFormat('anything', 'messaging')).toBe(true);
    expect(isMessagingFormat('ig-feed-square', 'social-static')).toBe(false);
  });
  it('formats sizes and XAF amounts', () => {
    expect(bytes(512)).toBe('512 B');
    expect(bytes(2048)).toBe('2 KB');
    expect(bytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(bytes(16 * 1024 * 1024)).toBe('16 MB');
    expect([950, 5000, 10000, 12500, 999_999, 1_200_000].map((n) => short(n, 'en')).join(' ')).toBe(
      '950 5K 10K 12.5K 1M 1.2M',
    );
    expect(short(12500, 'fr')).toBe('12,5K');
    expect(xaf(1234.6, 'en')).toBe('1,235 XAF');
    expect(xaf(1234, 'fr').replace(/\s/g, ' ')).toBe('1 234 XAF');
  });
  it('picks the language of a bilingual label', () => {
    expect(say({ en: 'Hello', fr: 'Bonjour' }, 'fr')).toBe('Bonjour');
    expect(say({ en: 'Hello', fr: 'Bonjour' }, 'en')).toBe('Hello');
    expect(say(undefined, 'en')).toBe('');
  });
});

describe('Creative Studio texts', () => {
  const flat = (o: object, p = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' ? flat(v as object, `${p}${k}.`) : [`${p}${k}`],
    );
  it('has the same keys in English and French', () => {
    expect(flat((fr as unknown as { cs: object }).cs).sort()).toEqual(
      flat((en as unknown as { cs: object }).cs).sort(),
    );
  });
  it('uses typographic apostrophes (ICU treats ASCII apostrophes as escapes)', () => {
    const vals = (o: object): string[] =>
      Object.values(o).flatMap((v) => (v && typeof v === 'object' ? vals(v as object) : [String(v)]));
    const bad = vals((fr as unknown as { cs: object }).cs).filter((v) => /'\w/.test(v) && /[{}]/.test(v));
    expect(bad).toEqual([]);
  });
});
