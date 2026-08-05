import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { getWorkspaceProjectPageView, listWorkspaceAssignableEmployees, listWorkspaceTaskAssignableEmployees } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceProjectDetailPage({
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

  const [response, employees, taskEmployees] = await Promise.all([
    getWorkspaceProjectPageView(projectId, session, { employeeId, startDate, endDate, includeArchivedCategories }),
    listWorkspaceAssignableEmployees(session),
    listWorkspaceTaskAssignableEmployees(session, projectId)
  ]);
  return (
    <WorkspaceProjectDetail
      response={response}
      employees={employees.map((employee) => ({ id: employee.id, label: employee.displayName }))}
      taskEmployees={taskEmployees.map((employee) => ({ id: employee.id, label: employee.displayName }))}
      employeeId={employeeId}
      startDate={startDate}
      endDate={endDate}
      includeArchivedCategories={includeArchivedCategories}
    />
  );
}
