import { TenantWorkManagementWorkspace } from '@/components/tenant/tenant-work-management-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkManagementTenantData } from '@/modules/work-management';

export default async function TenantWorkManagementPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getWorkManagementTenantData(session);

  return <TenantWorkManagementWorkspace initialData={initialData} />;
}
