/**
 * Role-based access control for MediaDispatch (design pack v1.0 Team & Access).
 *
 * Roles are granted per workspace through a membership, except `tenant_owner` (applies to every workspace of
 * the tenant) and `super_admin` (DigiSol platform staff). `client_reviewer` never holds a session: guests act
 * through signed review links and can only respond to the review they were sent.
 */
export const ROLES = [
  'super_admin',
  'tenant_owner',
  'workspace_admin',
  'marketing_manager',
  'content_creator',
  'community_manager',
  'analyst',
  'client_reviewer',
] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  // platform
  'platform:admin',
  // tenant
  'tenant:manage',
  'billing:view',
  'billing:manage',
  'client:manage',
  // workspace and people
  'workspace:create',
  'workspace:manage',
  'workspace:view',
  'member:view',
  'member:invite',
  'member:manage',
  // channels
  'channel:view',
  'channel:connect',
  'channel:manage',
  // brand and creative
  'brandkit:view',
  'brandkit:manage',
  'design:create',
  'design:edit',
  'template:manage',
  'media:view',
  'media:upload',
  'media:delete',
  // content and campaigns
  'post:view',
  'post:create',
  'post:edit_any',
  'post:submit',
  'post:approve',
  'post:publish',
  'post:delete',
  'campaign:view',
  'campaign:manage',
  'boost:request',
  'boost:approve',
  'workflow:manage',
  'review:respond',
  // engagement
  'inbox:view',
  'inbox:reply',
  'inbox:assign',
  'contact:view',
  'contact:manage',
  // measure
  'analytics:view',
  'report:manage',
  'seo:view',
  'seo:manage',
  'geo:manage',
  // ai
  'ai:use',
  'ai:keys_manage',
  // admin
  'notification:rules_manage',
  'audit:view',
  'security:manage',
  'apikey:manage',
  'webhook:manage',
  'settings:workspace',
  'data:export',
  'data:delete',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const VIEW_BASICS: Permission[] = [
  'workspace:view',
  'channel:view',
  'brandkit:view',
  'media:view',
  'post:view',
  'campaign:view',
];

const CREATOR: Permission[] = [
  ...VIEW_BASICS,
  'design:create',
  'design:edit',
  'media:upload',
  'post:create',
  'post:submit',
  'ai:use',
  'seo:view',
];

const MANAGER: Permission[] = [
  ...CREATOR,
  'post:edit_any',
  'post:approve',
  'post:publish',
  'post:delete',
  'media:delete',
  'campaign:manage',
  'boost:request',
  'boost:approve',
  'workflow:manage',
  'analytics:view',
  'report:manage',
  'seo:manage',
  'geo:manage',
  'brandkit:manage',
  'template:manage',
  'contact:view',
  'contact:manage',
  'inbox:view',
  'member:view',
];

const ADMIN: Permission[] = [
  ...MANAGER,
  'channel:connect',
  'channel:manage',
  'member:invite',
  'member:manage',
  'inbox:reply',
  'inbox:assign',
  'ai:keys_manage',
  'notification:rules_manage',
  'audit:view',
  'apikey:manage',
  'webhook:manage',
  'settings:workspace',
];

const OWNER: Permission[] = [
  ...ADMIN,
  'tenant:manage',
  'billing:view',
  'billing:manage',
  'client:manage',
  'workspace:create',
  'workspace:manage',
  'security:manage',
  'data:export',
  'data:delete',
];

export const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<Permission>>> = {
  super_admin: new Set<Permission>([...OWNER, 'platform:admin']),
  tenant_owner: new Set(OWNER),
  workspace_admin: new Set(ADMIN),
  marketing_manager: new Set(MANAGER),
  content_creator: new Set(CREATOR),
  community_manager: new Set<Permission>([
    ...VIEW_BASICS,
    'inbox:view',
    'inbox:reply',
    'inbox:assign',
    'contact:view',
    'ai:use',
  ]),
  analyst: new Set<Permission>([...VIEW_BASICS, 'analytics:view', 'seo:view', 'report:manage']),
  client_reviewer: new Set<Permission>(['review:respond']),
};

/** True when any of the given roles grants the permission. */
export function can(roles: readonly Role[], permission: Permission): boolean {
  return roles.some((r) => ROLE_PERMISSIONS[r].has(permission));
}

/** Roles that require a second factor at every sign-in (Team & Access rule: MFA for Owners and Admins). */
export const MFA_REQUIRED_ROLES: ReadonlySet<Role> = new Set([
  'super_admin',
  'tenant_owner',
  'workspace_admin',
]);

/** Roles a given role may assign to others. Nobody may grant a role higher than their own. */
export function assignableRoles(actor: readonly Role[]): Role[] {
  if (actor.includes('super_admin')) return ROLES.filter((r) => r !== 'client_reviewer');
  if (actor.includes('tenant_owner'))
    return [
      'tenant_owner',
      'workspace_admin',
      'marketing_manager',
      'content_creator',
      'community_manager',
      'analyst',
    ];
  if (actor.includes('workspace_admin'))
    return ['marketing_manager', 'content_creator', 'community_manager', 'analyst'];
  return [];
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
