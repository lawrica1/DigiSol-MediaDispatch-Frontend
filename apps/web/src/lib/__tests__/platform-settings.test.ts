import { expect, test } from 'vitest';
import en from '../../../messages/en.json';
import fr from '../../../messages/fr.json';
import { PLATFORM_FIELDS, toForm, toSettings } from '../platform-settings';

const yt = PLATFORM_FIELDS.youtube!;
const tt = PLATFORM_FIELDS.tiktok!;
const gbp = PLATFORM_FIELDS.google_business!;

test('an unanswered yes/no stays unanswered, and "no" is saved as false', () => {
  expect(toForm(yt, {})).toEqual({ privacy: '', madeForKids: '', paidPlacement: '' });
  const s = { privacy: 'unlisted', madeForKids: false, paidPlacement: true };
  expect(toSettings(yt, toForm(yt, s))).toEqual(s);
  expect(toSettings(yt, toForm(yt, {})).madeForKids).toBeNull();
});

test('TikTok: interaction choices are sent as booleans; hidden choices are cleared', () => {
  const form = { ...toForm(tt, {}), mode: 'direct', privacyLevel: 'SELF_ONLY', consent: true };
  expect(toSettings(tt, form)).toMatchObject({
    allowComment: false,
    allowDuet: false,
    allowStitch: false,
    consent: true,
    brandedContent: null,
  });
  expect(toSettings(tt, { ...form, mode: 'inbox' })).toMatchObject({ privacyLevel: null, consent: null });
});

test('Google: dates belong to events and offers only', () => {
  const form = { ...toForm(gbp, {}), topic: 'EVENT', startDate: '2027-01-02', endDate: '2027-01-03' };
  expect(toSettings(gbp, form)).toMatchObject({ startDate: '2027-01-02', couponCode: null });
  expect(toSettings(gbp, { ...form, topic: 'STANDARD' }).startDate).toBeNull();
});

test('every field and option has a label in both languages', () => {
  for (const { pub } of [en, fr] as { pub: Record<string, unknown> }[]) {
    const labels = pub.set as Record<string, string>;
    const options = pub.setOption as Record<string, string>;
    for (const f of Object.values(PLATFORM_FIELDS).flat()) {
      expect(labels[f.key], f.key).toBeTruthy();
      for (const o of f.options ?? []) expect(options[o], o).toBeTruthy();
    }
  }
});
