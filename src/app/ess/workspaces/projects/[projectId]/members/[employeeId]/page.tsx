import { WorkspaceMemberDetail } from '@/components/workspaces/workspace-member-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkspaceProjectView } from '@/modules/workspaces';

export default async function EssWorkspaceMemberDetailPage({ params }: { params: Promise<{ projectId: string; employeeId: string }> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { projectId, employeeId } = await params;
  const response = await getWorkspaceProjectView(projectId, session);
  return <WorkspaceMemberDetail response={response} employeeId={employeeId} basePath="/ess/workspaces" />;
}
