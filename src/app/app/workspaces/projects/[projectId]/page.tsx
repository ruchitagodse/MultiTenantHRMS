import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { getWorkspaceProjectPageView, listWorkspaceAssignableEmployees, listWorkspaceTaskAssignableEmployees } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceProjectDetailPage({ params }: { params: Promise<{ projectId: string }> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { projectId } = await params;
  const [response, employees, taskEmployees] = await Promise.all([
    getWorkspaceProjectPageView(projectId, session),
    listWorkspaceAssignableEmployees(session),
    listWorkspaceTaskAssignableEmployees(session, projectId)
  ]);
  return <WorkspaceProjectDetail response={response} employees={employees.map((employee) => ({ id: employee.id, label: employee.displayName }))} taskEmployees={taskEmployees.map((employee) => ({ id: employee.id, label: employee.displayName }))} />;
}
