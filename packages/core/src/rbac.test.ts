import { describe, expect, it } from 'vitest';
import {
  assignableRoles,
  can,
  isRole,
  MFA_REQUIRED_ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
} from './rbac.js';

describe('rbac', () => {
  it('gives the super admin every permission except acting as a guest reviewer', () => {
    for (const p of PERMISSIONS.filter((x) => x !== 'review:respond'))
      expect(can(['super_admin'], p)).toBe(true);
    expect(can(['super_admin'], 'review:respond')).toBe(false);
  });
  it('keeps platform administration away from tenant roles', () => {
    for (const r of ROLES.filter((x) => x !== 'super_admin')) expect(can([r], 'platform:admin')).toBe(false);
  });
  it('lets guests only respond to reviews', () => {
    expect([...ROLE_PERMISSIONS.client_reviewer]).toEqual(['review:respond']);
  });
  it('keeps analysts read-only', () => {
    for (const p of [
      'post:create',
      'post:publish',
      'channel:connect',
      'billing:manage',
      'inbox:reply',
    ] as const)
      expect(can(['analyst'], p)).toBe(false);
    expect(can(['analyst'], 'analytics:view')).toBe(true);
  });
  it('requires approval rights to approve and publish', () => {
    expect(can(['content_creator'], 'post:approve')).toBe(false);
    expect(can(['content_creator'], 'post:publish')).toBe(false);
    expect(can(['content_creator'], 'post:submit')).toBe(true);
    expect(can(['marketing_manager'], 'post:approve')).toBe(true);
  });
  it('restricts billing to the tenant owner', () => {
    expect(can(['workspace_admin'], 'billing:manage')).toBe(false);
    expect(can(['tenant_owner'], 'billing:manage')).toBe(true);
  });
  it('lets the community manager reply but not publish', () => {
    expect(can(['community_manager'], 'inbox:reply')).toBe(true);
    expect(can(['community_manager'], 'post:publish')).toBe(false);
  });
  it('combines multiple roles', () => {
    expect(can(['analyst', 'community_manager'], 'inbox:reply')).toBe(true);
  });
  it('never lets a role assign a role above itself', () => {
    expect(assignableRoles(['workspace_admin'])).not.toContain('tenant_owner');
    expect(assignableRoles(['workspace_admin'])).not.toContain('workspace_admin');
    expect(assignableRoles(['content_creator'])).toEqual([]);
    expect(assignableRoles(['super_admin'])).toContain('tenant_owner');
    expect(assignableRoles(['tenant_owner'])).not.toContain('super_admin');
  });
  it('requires MFA for owners and admins', () => {
    expect(MFA_REQUIRED_ROLES.has('tenant_owner')).toBe(true);
    expect(MFA_REQUIRED_ROLES.has('content_creator')).toBe(false);
  });
  it('validates role strings', () => {
    expect(isRole('analyst')).toBe(true);
    expect(isRole('root')).toBe(false);
  });
});
