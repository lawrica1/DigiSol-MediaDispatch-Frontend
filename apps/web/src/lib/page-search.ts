export interface SearchPage {
  href: string;
  /** The page's name, then its module's and group's names, in the reader's language. */
  page: string;
  module: string;
  group: string;
}

/** Lower case without accents, so "equipe" finds "Équipe". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** 0 = the page's name starts with the word, 1 = a word of it does, 2 = it contains it, 3 = module or group, -1 = no. */
function rank(p: SearchPage, word: string): number {
  const name = fold(p.page);
  if (name.startsWith(word)) return 0;
  const at = name.indexOf(word);
  if (at >= 0) return name.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(word)) ? 1 : 2;
  return fold(`${p.module} ${p.group}`).includes(word) ? 3 : -1;
}

/** Pages matching every word typed, best matches first; menu order among equals, and all pages for an empty search. */
export function searchPages(pages: readonly SearchPage[], query: string): SearchPage[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return pages
    .map((p) => ({ p, ranks: words.map((w) => rank(p, w)) }))
    .filter(({ ranks }) => !ranks.includes(-1))
    .map(({ p, ranks }) => ({ p, score: ranks.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => a.score - b.score)
    .map(({ p }) => p);
}
