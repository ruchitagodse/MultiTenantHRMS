import {
  TenantWorkManagementWorkspace,
  type TenantWorkspacePayload
} from '@/components/tenant/tenant-work-management-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkManagementTeamData } from '@/modules/work-management';

export default async function EssManagerTeamTasksPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getWorkManagementTeamData(session);
  const sharedWorkspaceData: TenantWorkspacePayload = initialData;
  return (
    <TenantWorkManagementWorkspace
      initialData={sharedWorkspaceData}
      apiBasePath="/api/ess/work-management"
      scope="team"
    />
  );
}
