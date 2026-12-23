import type { Role } from '@md/core';

export interface Me {
  id: string;
  email: string;
  name: string;
  locale: string;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  superAdmin: boolean;
  /** Signed in with a hardware security key this session (the Super Admin console needs it). */
  hardwareKey?: boolean;
  timezone?: string;
  dateFormat?: 'dmy' | 'mdy' | 'ymd';
  /** Set while a DigiSol admin views this organisation read-only. */
  impersonation?: { tenantName: string; expiresAt: string } | null;
  activeTenantId: string | null;
  roles: Role[];
  tenants: { id: string; name: string; slug: string; isPlatformOwner: boolean }[];
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  type: 'internal' | 'client';
  division: string | null;
  costCentre: string | null;
  clientName: string | null;
  timezone?: string;
  locale?: string;
  deletedAt?: string | null;
}

export type NextStep = 'done' | 'mfa' | 'mfa_setup';
export interface SessionResult {
  next: NextStep;
  tenantId: string | null;
}
