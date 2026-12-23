import { z } from 'zod';
import type { ColourVariant, Content, Lang, Master, Meta } from './types.js';

/**
 * Brand palette for the free layer (doodles, shapes, notes). Users cannot pick other colours (Brand Atlas v1.0).
 * Blue #32a2db is allowed for strokes only, never as text (design system rule), which `noteColours` enforces.
 */
export const PALETTE = {
  navy: '#3d3d7b',
  blue: '#32a2db',
  sky: '#70c7e9',
  ink: '#20262e',
  white: '#ffffff',
  amber: '#8a5508',
  green: '#276b43',
} as const;
export type PaletteKey = keyof typeof PALETTE;
const COLOURS = Object.keys(PALETTE) as [PaletteKey, ...PaletteKey[]];
export const noteColours: readonly PaletteKey[] = ['navy', 'ink', 'white', 'amber', 'green'];

/** Roles a person may edit. Logo, Signal Arc, palette, type scale, safe zone, contact line and names stay locked. */
export const EDITABLE_ROLES = [
  'headline',
  'body',
  'cta',
  'cta2',
  'proof',
  'quote',
  'attribution',
  'terms',
  'event',
  'notice',
  'notice2',
  'subject',
  'message',
  'pq_line',
  'win_line',
  'pain_line',
] as const;
export const EDITABLE_LISTS = ['steps', 'replies'] as const;
export type EditableRole = (typeof EDITABLE_ROLES)[number];
export type EditableList = (typeof EDITABLE_LISTS)[number];

const Coord = z.number().min(-10_000).max(20_000);
const Stroke = z.object({
  id: z.string().min(1).max(40),
  kind: z.literal('stroke'),
  points: z
    .array(z.tuple([Coord, Coord, z.number().min(0).max(1)]))
    .min(1)
    .max(2000),
  color: z.enum(COLOURS),
  size: z.number().min(1).max(200),
});
const Shape = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum(['rect', 'ellipse', 'line', 'arrow']),
  x: Coord,
  y: Coord,
  w: Coord,
  h: Coord,
  color: z.enum(COLOURS),
  size: z.number().min(1).max(100),
  rough: z.boolean(),
  seed: z
    .number()
    .int()
    .min(1)
    .max(2 ** 31 - 1),
});
const Note = z.object({
  id: z.string().min(1).max(40),
  kind: z.literal('note'),
  x: Coord,
  y: Coord,
  w: z.number().min(20).max(20_000),
  text: z.string().min(1).max(160),
  color: z.enum(COLOURS),
  size: z.number().min(12).max(400),
});
export const OverlayNode = z.discriminatedUnion('kind', [Stroke, Shape, Note]);
export type OverlayNode = z.infer<typeof OverlayNode>;

export const DesignDocument = z.object({
  v: z.literal(1),
  template: z.string().regex(/^TPL-[A-Z]{3}-A\d{1,2}-\d{3}$/),
  format: z.string().min(1).max(40),
  lang: z.enum(['en', 'fr', 'pcm']),
  variant: z.enum(['light', 'navy', 'kit-light', 'kit-dark']),
  ab: z.string().max(2).nullable(),
  fields: z.record(z.string(), z.union([z.string().max(1200), z.array(z.string().max(300)).max(8)])),
  /** slot key -> media asset id */
  photos: z.record(z.string(), z.uuid()),
  /** frame index (as string) -> nodes */
  overlay: z.record(z.string().regex(/^\d{1,2}$/), z.array(OverlayNode).max(300)),
});
export type DesignDocument = z.infer<typeof DesignDocument>;

export function variantFor(m: Pick<Master, 'kit'>, v: string): ColourVariant {
  const dark = v === 'navy' || v === 'kit-dark';
  return m.kit ? (dark ? 'kit-dark' : 'kit-light') : dark ? 'navy' : 'light';
}

export function thumbFormat(m: Pick<Master, 'formats'>, meta: Pick<Meta, 'fm'>, family?: string): string {
  if (family) {
    const f = m.formats.find((x) => meta.fm[x]?.fam === family);
    if (f) return f;
  }
  const pref = [
    'feed-4x5',
    'feed-1x1',
    'story-9x16',
    'video-9x16-15',
    'video-9x16-30',
    'wa-status',
    'onepager-a4',
    'flyer-a5',
    'email-header',
    'iab-300x250',
  ];
  return pref.find((p) => m.formats.includes(p)) ?? m.formats[0]!;
}

/** A new design from a master: first format (or the one asked for), its first language, light variant, no edits. */
export function newDocument(
  m: Master,
  meta: Pick<Meta, 'fm'>,
  opts: Partial<DesignDocument> = {},
): DesignDocument {
  const format = opts.format && m.formats.includes(opts.format) ? opts.format : thumbFormat(m, meta);
  const lang = opts.lang && m.langs.includes(opts.lang) ? opts.lang : 'en';
  return {
    v: 1,
    template: m.id,
    format,
    lang,
    variant: variantFor(m, opts.variant ?? 'light'),
    ab: opts.ab ?? null,
    fields: {},
    photos: {},
    overlay: {},
  };
}

export interface DocumentProblem {
  field: string;
  message: string;
}

/** Checks a document against its master: format, language, A/B key, editable roles and slot limits. */
export function validateAgainst(doc: DesignDocument, m: Master): DocumentProblem[] {
  const out: DocumentProblem[] = [];
  if (doc.template !== m.id) out.push({ field: 'template', message: 'template does not match' });
  if (!m.formats.includes(doc.format))
    out.push({ field: 'format', message: `format ${doc.format} is not in ${m.id}` });
  if (!m.langs.includes(doc.lang as Lang))
    out.push({ field: 'lang', message: `language ${doc.lang} is not approved` });
  if (doc.ab && !(m.content[doc.lang]?.variants ?? []).some((v) => v.key === doc.ab))
    out.push({ field: 'ab', message: `no A/B variant ${doc.ab}` });
  if (variantFor(m, doc.variant) !== doc.variant)
    out.push({ field: 'variant', message: 'variant does not fit workspace type' });
  const limits = new Map(m.slots.filter((s) => s.type === 'text').map((s) => [s.key, s.max_chars]));
  for (const [k, v] of Object.entries(doc.fields)) {
    const list = (EDITABLE_LISTS as readonly string[]).includes(k);
    if (!list && !(EDITABLE_ROLES as readonly string[]).includes(k)) {
      out.push({ field: `fields.${k}`, message: 'this part of the template is locked' });
      continue;
    }
    if (list !== Array.isArray(v)) out.push({ field: `fields.${k}`, message: 'wrong shape' });
    const max = limits.get(k);
    if (max && typeof v === 'string' && v.length > max)
      out.push({ field: `fields.${k}`, message: `longer than ${max} characters` });
  }
  for (const k of Object.keys(doc.photos))
    if (!m.slots.some((s) => s.type === 'photo' && s.key === k))
      out.push({ field: `photos.${k}`, message: 'no such photo slot' });
  for (const k of Object.keys(doc.overlay)) {
    const fmt = Number(k);
    if (!Number.isInteger(fmt)) out.push({ field: `overlay.${k}`, message: 'bad frame' });
  }
  return out;
}

/** The master as the renderer should draw it: A/B headline applied, then the person's edits. */
export function applyDocument(m: Master, doc: DesignDocument): Master {
  const base = m.content[doc.lang] ?? m.content.en;
  const c: Content = structuredClone(base);
  if (doc.ab) {
    const v = (base.variants ?? []).find((x) => x.key === doc.ab);
    if (v) c.headline = v.headline;
  }
  for (const [k, v] of Object.entries(doc.fields)) {
    if ((EDITABLE_ROLES as readonly string[]).includes(k) && typeof v === 'string') c[k] = v;
    if ((EDITABLE_LISTS as readonly string[]).includes(k) && Array.isArray(v)) c[k] = v;
  }
  return { ...m, content: { ...m.content, [doc.lang]: c } };
}

/** Every visible string of one language (used by lexicon and data-field checks). */
export function strings(c: Content): { role: string; text: string }[] {
  const out: { role: string; text: string }[] = [];
  for (const [k, v] of Object.entries(c)) {
    if (k === 'variants') continue;
    if (typeof v === 'string') out.push({ role: k, text: v });
    else if (Array.isArray(v))
      for (const x of v) {
        if (typeof x === 'string') out.push({ role: k, text: x });
        else if (x && typeof x === 'object')
          for (const y of Object.values(x as Record<string, unknown>))
            if (typeof y === 'string') out.push({ role: k, text: y });
      }
  }
  return out;
}
