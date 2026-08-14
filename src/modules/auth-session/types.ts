import type { AppRole } from '@/shared/request/request-context';
import type { TenantOnboardingState } from '@/modules/tenant-onboarding';

export type IdentityProvider =
  | 'google.com'
  | 'microsoft.com'
  | 'password'
  | 'unknown';

export type VerifiedIdentity = {
  firebaseUid: string;
  email: string;
  displayName: string;
  provider: IdentityProvider;
};

export type TenantScopedSession = {
  scope: 'tenant';
  userId: string;
  tenantId: string;
  membershipId: string;
  role: Extract<AppRole, 'tenant_admin' | 'employee' | 'platform_admin'>;
  email: string;
  displayName: string;
  tenantStatus: 'draft' | 'active' | 'suspended';
  onboardingCompleted: boolean;
  onboardingState: TenantOnboardingState;
  onboardingAccessAllowed: boolean;
};

export type PlatformAdminSession = {
  scope: 'platform';
  userId: string;
  role: 'platform_admin';
  email: string;
  displayName: string;
};

export type AppSession = TenantScopedSession | PlatformAdminSession;

export type CreateSessionFromIdentityInput =
  | {
      routeScope: 'platform';
      idToken: string;
    }
  | {
      routeScope: 'tenant';
      idToken: string;
      tenantId: string;
    };
