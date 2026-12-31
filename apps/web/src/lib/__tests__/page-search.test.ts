import { describe, expect, it } from 'vitest';
import { searchPages, type SearchPage } from '../page-search';

const p = (page: string, module: string, group = 'Admin'): SearchPage => ({
  href: `/${module}/${page}`,
  page,
  module,
  group,
});
const pages = [
  p('Client Reports', 'Clients & Portfolio'),
  p('Contracts & Billing', 'Clients & Portfolio'),
  p('Plan & Usage', 'Billing'),
  p('Billing Contacts', 'Settings'),
  p('Utilisateurs', 'Équipe et accès'),
];
const names = (q: string) => searchPages(pages, q).map((x) => x.page);

describe('page search', () => {
  it('lists every page in menu order when nothing is typed', () => {
    expect(names('  ')).toEqual(pages.map((x) => x.page));
  });
  it('puts names that start with the text first, then other words, then modules', () => {
    expect(names('billing')).toEqual(['Billing Contacts', 'Contracts & Billing', 'Plan & Usage']);
  });
  it('ignores case and accents', () => {
    expect(names('EQUIPE')).toEqual(['Utilisateurs']);
    expect(names('équipe')).toEqual(['Utilisateurs']);
  });
  it('needs every word, in any order, across page and module names', () => {
    expect(names('portfolio reports')).toEqual(['Client Reports']);
    expect(names('reports zzz')).toEqual([]);
  });
  it('finds text in the middle of a word', () => {
    expect(names('sage')).toEqual(['Plan & Usage']);
  });
});
