import { TenantWorkManagementWorkspace } from '@/components/tenant/tenant-work-management-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkManagementTenantData } from '@/modules/work-management';

export default async function TenantWorkManagementPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getWorkManagementTenantData(session);
  const params = await searchParams;
  return <TenantWorkManagementWorkspace initialData={initialData} initialView={params.tab === 'activity' ? 'compliance' : 'all'} />;
}
