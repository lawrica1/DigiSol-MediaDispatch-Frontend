/** Shapes of the released library data (data/library.json, data/meta.json). Field names follow the Phase 4 bundle. */

export type Lang = 'en' | 'fr' | 'pcm';
export const LANGS: readonly Lang[] = ['en', 'fr', 'pcm'];
export type ColourVariant = 'light' | 'navy' | 'kit-light' | 'kit-dark';
export type Preset = 'standard' | 'lite' | 'ultra';
export const PRESETS: readonly Preset[] = ['standard', 'lite', 'ultra'];

export interface AbVariant {
  key: string;
  label: string;
  photo?: string;
  headline: string;
}

/** Copy of one language. Most roles are strings; steps/replies are lists; tiers are objects. */
export interface Content {
  headline: string;
  cta?: string;
  cta2?: string;
  body?: string;
  eyebrow?: string;
  steps?: string[];
  variants?: AbVariant[];
  [role: string]: unknown;
}

export interface Slot {
  key: string;
  type: 'text' | 'photo';
  max_chars?: number;
  copy_bank?: string;
  placeholder?: boolean;
  shot?: string;
  verify?: boolean;
  rule?: string;
}

export type CheckStatus = 'pass' | 'blocking' | 'fail' | 'warning' | 'not applicable';

export interface BrandCheckEntry {
  rule: string;
  status: CheckStatus;
  detail: string;
}

export interface Master {
  id: string;
  name: string;
  unit: string;
  unitc: string;
  /** true = Ad Studio (client) master with the client's brand kit */
  kit: boolean;
  act: string;
  funnel: string;
  langs: Lang[];
  pcm_dropped: boolean;
  formats: string[];
  shot: string;
  oname: string;
  unit_name: string;
  owner: string;
  content: Partial<Record<Lang, Content>> & { en: Content };
  storybrand: Record<string, unknown>;
  usage: Record<string, unknown>;
  export_presets: Preset[];
  bc: BrandCheckEntry[];
  renders: number;
  fails: number;
  version: string;
  status: string;
  colour_variants: string[];
  workspace: string[];
  slots: Slot[];
  locked: string[];
  alt_text: Partial<Record<Lang, string>>;
  captions: string[];
  approval: Record<string, unknown>;
}

export interface Frame {
  kind: string;
  label?: string;
  W?: number;
  H?: number;
  safe?: number[][];
  photo?: number[];
  roles?: string[];
  [k: string]: unknown;
}

export interface Format {
  id: string;
  W: number;
  H: number;
  fam: string;
  min: number;
  k: number;
  safe: number[][];
  frames: Frame[];
  scale: Record<string, number>;
  video?: { seconds: number; [k: string]: unknown };
  [k: string]: unknown;
}

export interface Kit {
  id: string;
  name: string;
  unit: string;
  offer: string;
  goal: string;
  weeks: number;
  budget: string;
  kpis: string[];
  /** [when, stage, template ids] */
  flights: [string, string, string[]][];
  [k: string]: unknown;
}

export interface Meta {
  fm: Record<string, Format>;
  units: [string, string][];
  fams: [string, string][];
  acts: [string, string][];
  kits: Kit[];
  stats: Record<string, number>;
}
