import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { canManageWorkspaceProject, getWorkspaceProjectView } from '@/modules/workspaces';

export default async function EssWorkspaceProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { projectId } = await params;
  const [response, canManage] = await Promise.all([getWorkspaceProjectView(projectId, session), canManageWorkspaceProject(projectId, session)]);
  return <WorkspaceProjectDetail response={response} basePath="/ess/workspaces" canManage={canManage}/>;
}
