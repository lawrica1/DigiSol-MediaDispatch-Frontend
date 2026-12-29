/** Per-post choices a platform asks for, sent as version `settings`. Keys and values are the connectors' own (Preflight checks them). */
export type SettingsForm = Record<string, string | boolean>;
type Value = string | boolean | null;

export interface SettingField {
  key: string;
  kind: 'choice' | 'yesno' | 'check' | 'date' | 'text' | 'board';
  options?: readonly string[];
  required?: boolean;
  /** Shown (and sent) only when this holds; otherwise the saved value is cleared. */
  when?: (f: SettingsForm) => boolean;
}

const direct = (f: SettingsForm) => f.mode === 'direct';
const commercial = (f: SettingsForm) => direct(f) && f.commercial === true;
const dated = (f: SettingsForm) => f.topic === 'EVENT' || f.topic === 'OFFER';
const offer = (f: SettingsForm) => f.topic === 'OFFER';

// Nothing required is preselected: YouTube's audience declaration and TikTok's rules need the creator's own choice.
export const PLATFORM_FIELDS: Record<string, readonly SettingField[]> = {
  youtube: [
    { key: 'privacy', kind: 'choice', options: ['public', 'unlisted', 'private'], required: true },
    { key: 'madeForKids', kind: 'yesno', required: true },
    { key: 'paidPlacement', kind: 'yesno', required: true },
  ],
  tiktok: [
    { key: 'mode', kind: 'choice', options: ['direct', 'inbox'], required: true },
    {
      key: 'privacyLevel',
      kind: 'choice',
      options: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'],
      required: true,
      when: direct,
    },
    { key: 'allowComment', kind: 'check', when: direct },
    { key: 'allowDuet', kind: 'check', when: direct },
    { key: 'allowStitch', kind: 'check', when: direct },
    { key: 'aiGenerated', kind: 'check', when: direct },
    { key: 'commercial', kind: 'check', when: direct },
    { key: 'brandOrganic', kind: 'check', when: commercial },
    { key: 'brandedContent', kind: 'check', when: commercial },
    { key: 'consent', kind: 'check', required: true, when: direct },
  ],
  pinterest: [{ key: 'boardId', kind: 'board', required: true }],
  google_business: [
    { key: 'topic', kind: 'choice', options: ['STANDARD', 'EVENT', 'OFFER'], required: true },
    { key: 'startDate', kind: 'date', required: true, when: dated },
    { key: 'endDate', kind: 'date', required: true, when: dated },
    { key: 'couponCode', kind: 'text', when: offer },
    { key: 'terms', kind: 'text', when: offer },
    {
      key: 'cta',
      kind: 'choice',
      options: ['BOOK', 'ORDER', 'SHOP', 'LEARN_MORE', 'SIGN_UP', 'CALL'],
      when: (f) => !offer(f),
    },
  ],
};

export function toForm(fields: readonly SettingField[], settings: Record<string, unknown>): SettingsForm {
  return Object.fromEntries(
    fields.map(({ key, kind }) => {
      const v = settings[key];
      if (kind === 'check') return [key, v === true];
      if (kind === 'yesno') return [key, typeof v === 'boolean' ? (v ? 'yes' : 'no') : ''];
      return [key, typeof v === 'string' ? v : ''];
    }),
  );
}

export function toSettings(fields: readonly SettingField[], form: SettingsForm): Record<string, Value> {
  return Object.fromEntries(
    fields.map(({ key, kind, when }): [string, Value] => {
      const v = form[key];
      if (when && !when(form)) return [key, null];
      if (kind === 'check') return [key, v === true];
      if (kind === 'yesno') return [key, v === 'yes' ? true : v === 'no' ? false : null];
      return [key, (typeof v === 'string' && v.trim()) || null];
    }),
  );
}
