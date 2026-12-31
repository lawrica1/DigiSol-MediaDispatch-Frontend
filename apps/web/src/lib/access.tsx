'use client';
import { createContext, useContext } from 'react';

type Modules = { id: string; tabs: string[] }[];
const Access = createContext<Modules>([]);

/** The pages this person may open, so a screen never links to one that would answer "not found". */
export function AccessProvider({ modules, children }: { modules: Modules; children: React.ReactNode }) {
  return <Access value={modules}>{children}</Access>;
}

/** Whether `/module/tab` (query and hash ignored) is among those pages. */
export function canOpen(modules: Modules, href: string): boolean {
  const [, id, tab] = href.split(/[?#]/)[0]!.split('/');
  return modules.some((m) => m.id === id && (!tab || m.tabs.includes(tab)));
}

export function useCanOpen(href: string | undefined): boolean {
  const modules = useContext(Access);
  return !!href && canOpen(modules, href);
}
