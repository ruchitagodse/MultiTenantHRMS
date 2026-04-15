import { platformAdminUtils } from '@/modules/platform-admin';

describe('platform-admin utilities', () => {
  it('normalizes slug-like keys', () => {
    expect(platformAdminUtils.normalizeKey(' Acme HR Team ')).toBe('acme-hr-team');
  });

  it('reports draft invited when email delivery has not completed', () => {
    expect(
      platformAdminUtils.serializeTenantOnboarding({
        status: 'draft',
        inviteDeliveryStatus: 'failed',
        onboardingCompleted: false
      })
    ).toBe('draft_invited');
  });

  it('reports awaiting tenant login after invite delivery', () => {
    expect(
      platformAdminUtils.serializeTenantOnboarding({
        status: 'draft',
        inviteDeliveryStatus: 'sent',
        onboardingCompleted: false
      })
    ).toBe('awaiting_tenant_login');
  });

  it('reports awaiting required setup after invite is claimed', () => {
    expect(
      platformAdminUtils.serializeTenantOnboarding({
        status: 'draft',
        inviteDeliveryStatus: 'sent',
        inviteClaimedAt: new Date(),
        onboardingCompleted: false
      })
    ).toBe('awaiting_required_setup');
  });

  it('reports suspended for suspended tenants', () => {
    expect(
      platformAdminUtils.serializeTenantOnboarding({
        status: 'suspended',
        onboardingCompleted: false
      })
    ).toBe('suspended');
  });
});
