import {
  TenantWorkManagementWorkspace,
  type TenantWorkspacePayload
} from '@/components/tenant/tenant-work-management-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkManagementTeamData } from '@/modules/work-management';

export default async function EssManagerTeamTasksPage({
  searchParams
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getWorkManagementTeamData(session);
  const sharedWorkspaceData: TenantWorkspacePayload = initialData;
  const params = await searchParams;
  return (
    <TenantWorkManagementWorkspace
      initialData={sharedWorkspaceData}
      initialView={params.tab === 'activity' ? 'compliance' : 'all'}
      apiBasePath="/api/ess/work-management"
      scope="team"
    />
  );
}
