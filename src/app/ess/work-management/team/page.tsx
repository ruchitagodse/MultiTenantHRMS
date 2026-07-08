import { ManagerTeamTasksWorkspace } from '@/components/ess/manager-team-tasks-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkManagementTeamData } from '@/modules/work-management';

export default async function EssManagerTeamTasksPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getWorkManagementTeamData(session);

  return <ManagerTeamTasksWorkspace initialData={initialData} />;
}
