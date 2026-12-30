import { can, MODULES, type ModuleDef, type Role } from '@md/core';

/** The sub-phase in which each module's screens are built (Phase 3 build plan). */
/** Tabs of a 3.2 module that need data from a later sub-phase. */
export const TAB_PHASE: Record<string, string> = {};

export const MODULE_PHASE: Record<string, string> = {
  dashboard: '3.2',
  compose: '3.2',
  channels: '3.2',
  studio: '3.3',
  video: '3.3',
  media: '3.3',
  brand: '3.3',
  campaigns: '3.4',
  calendar: '3.4',
  approvals: '3.4',
  inbox: '3.4',
  analytics: '3.4',
  notifications: '3.4',
  clients: '3.4',
  billing: '3.5',
  geo: '3.5',
  ai: '3.5',
  seo: '3.5',
  team: '3.6',
  security: '3.6',
  settings: '3.6',
  admin: '3.6',
};

/** The only screens whose API calls work without an active organisation: the console and the personal profile. */
export const NO_ORG_HOME = '/admin/dashboard';
const NO_ORG_TABS: Record<string, (slug: string) => boolean> = {
  admin: () => true,
  settings: (slug) => slug === 'profile',
};

/**
 * Modules the user may open: by permission in the active organisation; Super Admin only for super admins.
 * The console comes first, so Settings stays at the bottom of the sidebar.
 * A super admin who belongs to no organisation gets only the screens (and tabs) that need none.
 */
export function visibleModules(roles: readonly Role[], superAdmin: boolean, hasOrg = true): ModuleDef[] {
  if (!hasOrg)
    return visibleModules(roles, superAdmin).flatMap((m) => {
      const keep = NO_ORG_TABS[m.id];
      return keep ? [{ ...m, tabs: m.tabs.filter((x) => keep(x.slug)) }] : [];
    });
  const effective: Role[] = superAdmin ? [...roles, 'super_admin'] : [...roles];
  return [
    ...MODULES.filter((m) => m.id === 'admin' && superAdmin),
    ...MODULES.filter((m) => m.id !== 'admin' && can(effective, m.permission)),
  ];
}

export function groupModules(mods: readonly ModuleDef[]): [string, ModuleDef[]][] {
  const out = new Map<string, ModuleDef[]>();
  for (const m of mods) out.set(m.group, [...(out.get(m.group) ?? []), m]);
  return [...out];
}

/** Inner pages left out of the sidebar, and the subpage they open from (highlighted while they are open). */
export const INNER_SCREENS: Record<string, string> = {
  'studio/template-detail': 'template-library',
};

/** Screens in the sidebar that show Back only when another page linked there with ?from=. */
export const BACK_ONLY_FROM = new Set([
  'analytics/report-builder-scheduled-reports',
  'channels/add-channel',
  'compose/master-post',
  'studio/canvas-editor',
  'studio/template-library',
]);

/** Screens with a Back button above their heading, and where Back goes when nothing linked there with ?from=. */
export const BACK_FALLBACK: Record<string, string> = {
  'analytics/report-builder-scheduled-reports': '/clients/client-reports',
  'channels/add-channel': '/channels/connected-accounts',
  'compose/master-post': '/dashboard/quick-create',
  'studio/template-library': '/dashboard/quick-create',
  'studio/template-detail': '/studio/template-library',
  'studio/canvas-editor': '/studio/template-library',
};
