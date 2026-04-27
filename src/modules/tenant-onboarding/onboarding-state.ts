import type { OnboardingInviteDeliveryStatus, TenantStatus } from '@prisma/client';

export type TenantOnboardingState =
  | 'draft_invited'
  | 'awaiting_tenant_login'
  | 'awaiting_required_setup'
  | 'active'
  | 'suspended';

type DeriveTenantOnboardingStateInput = {
  tenantStatus: TenantStatus;
  inviteDeliveryStatus?: OnboardingInviteDeliveryStatus | null;
  inviteClaimedAt?: Date | null;
  onboardingCompleted?: boolean | null;
};

export const deriveTenantOnboardingState = ({
  tenantStatus,
  inviteDeliveryStatus,
  inviteClaimedAt,
  onboardingCompleted
}: DeriveTenantOnboardingStateInput): TenantOnboardingState => {
  if (tenantStatus === 'suspended') {
    return 'suspended';
  }

  if (tenantStatus === 'active' && onboardingCompleted) {
    return 'active';
  }

  if (inviteDeliveryStatus !== 'sent') {
    return 'draft_invited';
  }

  if (!inviteClaimedAt) {
    return 'awaiting_tenant_login';
  }

  return 'awaiting_required_setup';
};

export const isDraftTenantOnboardingState = (
  onboardingState: TenantOnboardingState
) =>
  onboardingState === 'draft_invited' ||
  onboardingState === 'awaiting_tenant_login' ||
  onboardingState === 'awaiting_required_setup';
