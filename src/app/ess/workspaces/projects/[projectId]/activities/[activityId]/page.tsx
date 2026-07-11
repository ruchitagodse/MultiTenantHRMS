import { WorkspaceActivityDetail } from '@/components/workspaces/workspace-activity-detail';
import { getWorkspaceActivityView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function EssWorkspaceActivityPage({ params }: { params: Promise<{ projectId: string; activityId: string }> }) {
  const { projectId, activityId } = await params;
  const session = assertTenantSession(await getCurrentServerSession());
  const response = await getWorkspaceActivityView(projectId, activityId, session);
  return <WorkspaceActivityDetail response={response} basePath="/ess/workspaces"/>;
}
