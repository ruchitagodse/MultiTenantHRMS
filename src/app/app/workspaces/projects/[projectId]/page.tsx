import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { getWorkspaceProjectView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceProjectDetailPage({ params }: { params: Promise<{ projectId: string }> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const response = await getWorkspaceProjectView((await params).projectId, session);
  return <WorkspaceProjectDetail response={response} />;
}
