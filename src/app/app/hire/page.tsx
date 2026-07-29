import { redirect } from 'next/navigation';
import { HireDashboardManager } from '@/components/hire/hire-dashboard-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHirePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canAccessHireOperations && !capabilities.isTenantAdmin) {
    redirect('/app');
  }

  return (
    <HireDashboardManager capabilities={capabilities} isEss={false} />
  );
}
