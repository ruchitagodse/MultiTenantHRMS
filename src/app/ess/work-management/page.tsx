import { WorkManagementWorkspace } from '@/components/ess/work-management-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkManagementWorkspaceData } from '@/modules/work-management';

export default async function EssWorkManagementPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getWorkManagementWorkspaceData(session);

  return <WorkManagementWorkspace initialData={initialData} />;
}
