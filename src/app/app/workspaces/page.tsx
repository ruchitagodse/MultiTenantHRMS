import { WorkspaceDashboard } from '@/components/workspaces/workspace-ui';
import { getWorkspaceDashboardView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspacesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  return <WorkspaceDashboard response={await getWorkspaceDashboardView(session)} />;
}
