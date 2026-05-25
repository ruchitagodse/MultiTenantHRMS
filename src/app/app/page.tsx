import { TenantOverview } from '@/components/tenant/tenant-overview';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { assertTenantSession } from '@/modules/auth-session';
import { getTenantById } from '@/modules/tenant-resolution';

export default async function TenantAppPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const tenant = await getTenantById(session.tenantId);

  return (
    <TenantOverview
      tenant={tenant}
      session={{
        displayName: session.displayName,
        email: session.email,
        onboardingState: session.onboardingState,
        onboardingCompleted: session.onboardingCompleted
      }}
    />
  );
}
