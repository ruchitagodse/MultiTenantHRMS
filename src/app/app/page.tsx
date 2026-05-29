import { TenantOverview } from '@/components/tenant/tenant-overview';
import { headers } from 'next/headers';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { assertTenantSession } from '@/modules/auth-session';
import { getTenantById } from '@/modules/tenant-resolution';

export default async function TenantAppPage() {
  const requestHeaders = await headers();
  const hostLabel =
    requestHeaders.get('x-forwarded-host') ??
    requestHeaders.get('host') ??
    '';
  const session = assertTenantSession(await getCurrentServerSession());
  const tenant = await getTenantById(session.tenantId);

  return (
    <TenantOverview
      tenant={tenant}
      hostLabel={hostLabel}
      session={{
        displayName: session.displayName,
        email: session.email,
        onboardingState: session.onboardingState,
        onboardingCompleted: session.onboardingCompleted
      }}
    />
  );
}
