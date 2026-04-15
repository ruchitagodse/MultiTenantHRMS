import { headers } from 'next/headers';
import { TenantOverview } from '@/components/tenant/tenant-overview';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { assertTenantSession } from '@/modules/auth-session';
import { resolveTenantByHost } from '@/modules/tenant-resolution';

export default async function TenantAppPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const requestHeaders = await headers();
  const tenant = await resolveTenantByHost(requestHeaders.get('host') ?? '');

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
