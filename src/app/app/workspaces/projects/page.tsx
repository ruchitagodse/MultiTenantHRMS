import { WorkspaceProjects } from '@/components/workspaces/workspace-project-list';
import { getWorkspaceProjectsView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceProjectsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const response = await getWorkspaceProjectsView(session);
  return <WorkspaceProjects projects={response.data} />;
}
