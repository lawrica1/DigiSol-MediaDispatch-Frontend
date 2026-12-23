import { readFileSync } from 'node:fs';
import type { Lang, Master, Meta } from './types.js';
import { thumbFormat } from './shared.js';

/** Loads the released library from the package's data folder (read once, cached). Server-side only. */
let cache: { masters: Master[]; meta: Meta; byId: Map<string, Master> } | null = null;

export function library(): { masters: Master[]; meta: Meta; byId: Map<string, Master> } {
  if (!cache) {
    const masters = JSON.parse(
      readFileSync(new URL('../data/library.json', import.meta.url), 'utf8'),
    ) as Master[];
    const meta = JSON.parse(readFileSync(new URL('../data/meta.json', import.meta.url), 'utf8')) as Meta;
    cache = { masters, meta, byId: new Map(masters.map((m) => [m.id, m])) };
  }
  return cache;
}

export type WorkspaceKind = 'internal' | 'client';

export interface LibraryFilter {
  unit?: string;
  act?: string;
  funnel?: string;
  offer?: string;
  family?: string;
  lang?: Lang;
  q?: string;
}

/** Internal workspaces see DigiSol masters; client workspaces see Ad Studio masters (CVO rule, design pack v1.1). */
export function visibleTo(m: Master, kind: WorkspaceKind): boolean {
  return kind === 'client' ? m.kit : !m.kit;
}

export function filterMasters(
  masters: readonly Master[],
  meta: Meta,
  kind: WorkspaceKind,
  f: LibraryFilter,
): Master[] {
  const actName = new Map(meta.acts);
  const q = f.q?.trim().toLowerCase();
  return masters.filter(
    (m) =>
      visibleTo(m, kind) &&
      (!f.unit || m.unit === f.unit) &&
      (!f.act || m.act === f.act) &&
      (!f.funnel || m.funnel === f.funnel) &&
      (!f.offer || m.oname === f.offer) &&
      (!f.family || m.formats.some((x) => meta.fm[x]?.fam === f.family)) &&
      (!f.lang || m.langs.includes(f.lang)) &&
      (!q ||
        `${m.id} ${m.name} ${m.oname} ${m.content.en.headline} ${actName.get(m.act) ?? ''}`
          .toLowerCase()
          .includes(q)),
  );
}

/** One row of the library grid: enough to draw a thumbnail and filter, without the full usage card. */
export function summary(m: Master, meta: Meta) {
  return {
    id: m.id,
    name: m.name,
    unit: m.unit,
    act: m.act,
    funnel: m.funnel,
    offer: m.oname,
    langs: m.langs,
    formats: m.formats,
    thumbFormat: thumbFormat(m, meta),
    headline: m.content.en.headline,
    kit: m.kit,
    version: m.version,
  };
}
