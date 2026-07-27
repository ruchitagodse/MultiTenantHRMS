import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { canManageWorkspaceProject, getWorkspaceProjectPageView, listWorkspaceAssignableEmployees, listWorkspaceTaskAssignableEmployees } from '@/modules/workspaces';

export default async function EssWorkspaceProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { projectId } = await params;
  const [response, canManage] = await Promise.all([getWorkspaceProjectPageView(projectId, session), canManageWorkspaceProject(projectId, session)]);
  const [employees, taskEmployees] = canManage
    ? await Promise.all([listWorkspaceAssignableEmployees(session), listWorkspaceTaskAssignableEmployees(session, projectId)])
    : [[], []];
  return <WorkspaceProjectDetail response={response} basePath="/ess/workspaces" canManage={canManage} employees={employees.map((employee) => ({ id: employee.id, label: employee.displayName }))} taskEmployees={taskEmployees.map((employee) => ({ id: employee.id, label: employee.displayName }))}/>;
}
