import { redirect } from 'next/navigation';
import { HireDashboardManager } from '@/components/hire/hire-dashboard-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function EssHirePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canAccessHireOperations) {
    redirect('/ess');
  }

  return (
    <HireDashboardManager capabilities={capabilities} />
  );
}
