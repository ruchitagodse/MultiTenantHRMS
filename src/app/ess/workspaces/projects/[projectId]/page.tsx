import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { canManageWorkspaceProject, canManageWorkspaceProjectCategories, getWorkspaceProjectPageView, listWorkspaceAssignableEmployees, listWorkspaceTaskAssignableEmployees } from '@/modules/workspaces';

export default async function EssWorkspaceProjectPage({
  params,
  searchParams
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { projectId } = await params;
  const sp = await searchParams;
  const employeeId = typeof sp.employeeId === 'string' ? sp.employeeId : undefined;
  const startDate = typeof sp.startDate === 'string' ? sp.startDate : undefined;
  const endDate = typeof sp.endDate === 'string' ? sp.endDate : undefined;
  const includeArchivedCategories = sp.includeArchivedCategories === '1';

  const [response, canManage, canManageCategories] = await Promise.all([
    getWorkspaceProjectPageView(projectId, session, { employeeId, startDate, endDate, includeArchivedCategories }),
    canManageWorkspaceProject(projectId, session),
    canManageWorkspaceProjectCategories(projectId, session)
  ]);
  const [employees, taskEmployees] = canManage
    ? await Promise.all([listWorkspaceAssignableEmployees(session), listWorkspaceTaskAssignableEmployees(session, projectId)])
    : [[], []];
  return (
    <WorkspaceProjectDetail
      response={response}
      basePath="/ess/workspaces"
      canManage={canManage}
      canManageCategories={canManageCategories}
      employees={employees.map((employee) => ({ id: employee.id, label: employee.displayName }))}
      taskEmployees={taskEmployees.map((employee) => ({ id: employee.id, label: employee.displayName }))}
      employeeId={employeeId}
      startDate={startDate}
      endDate={endDate}
      includeArchivedCategories={includeArchivedCategories}
    />
  );
}
