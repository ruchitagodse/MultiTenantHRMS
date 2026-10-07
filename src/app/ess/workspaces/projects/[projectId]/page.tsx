import { WorkspaceProjectDetail } from '@/components/workspaces/workspace-project-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { canCreateWorkspaceProjectTask, canManageWorkspaceProject, canManageWorkspaceProjectCategories, getWorkspaceProjectPageView, listWorkspaceAssignableEmployees, listWorkspaceTaskAssignableEmployees } from '@/modules/workspaces';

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
  const categoryEmployeeId = typeof sp.categoryEmployeeId === 'string' ? sp.categoryEmployeeId : undefined;
  const categoryStartDate = typeof sp.categoryStartDate === 'string' ? sp.categoryStartDate : undefined;
  const categoryEndDate = typeof sp.categoryEndDate === 'string' ? sp.categoryEndDate : undefined;
  const taskEmployeeId = typeof sp.taskEmployeeId === 'string' ? sp.taskEmployeeId : undefined;
  const taskStartDate = typeof sp.taskStartDate === 'string' ? sp.taskStartDate : undefined;
  const taskEndDate = typeof sp.taskEndDate === 'string' ? sp.taskEndDate : undefined;
  const taskSearch = typeof sp.taskSearch === 'string' ? sp.taskSearch : undefined;
  const memberEmployeeId = typeof sp.memberEmployeeId === 'string' ? sp.memberEmployeeId : undefined;
  const memberStartDate = typeof sp.memberStartDate === 'string' ? sp.memberStartDate : undefined;
  const memberEndDate = typeof sp.memberEndDate === 'string' ? sp.memberEndDate : undefined;
  const includeArchivedCategories = sp.includeArchivedCategories === '1';

  const [response, categoriesResponse, tasksResponse, membersResponse, canManage, canCreateTasks, canManageCategories] = await Promise.all([
    getWorkspaceProjectPageView(projectId, session),
    getWorkspaceProjectPageView(projectId, session, {
      employeeId: categoryEmployeeId,
      startDate: categoryStartDate,
      endDate: categoryEndDate,
      includeArchivedCategories
    }),
    getWorkspaceProjectPageView(projectId, session, {
      employeeId: taskEmployeeId,
      startDate: taskStartDate,
      endDate: taskEndDate,
      search: taskSearch
    }),
    getWorkspaceProjectPageView(projectId, session, {
      employeeId: memberEmployeeId,
      startDate: memberStartDate,
      endDate: memberEndDate,
      includeInactiveMembers: true
    }),
    canManageWorkspaceProject(projectId, session),
    canCreateWorkspaceProjectTask(projectId, session),
    canManageWorkspaceProjectCategories(projectId, session)
  ]);
  const [employees, taskEmployees] = canCreateTasks
    ? await Promise.all([listWorkspaceAssignableEmployees(session), listWorkspaceTaskAssignableEmployees(session, projectId)])
    : [[], []];
  return (
    <WorkspaceProjectDetail
      response={response}
      categoriesResponse={categoriesResponse}
      tasksResponse={tasksResponse}
      membersResponse={membersResponse}
      basePath="/ess/workspaces"
      canManage={canManage}
      canCreateTasks={canCreateTasks}
      canManageCategories={canManageCategories}
      employees={(canManage ? employees : taskEmployees).map((employee) => ({ id: employee.id, label: employee.displayName }))}
      taskEmployees={taskEmployees.map((employee) => ({
        id: employee.id,
        label: `${employee.displayName}${response.data.members.find((member) => member.employee.id === employee.id)?.isDefaultMember ? ' (Default member)' : ''}`
      }))}
      categoryEmployeeId={categoryEmployeeId}
      categoryStartDate={categoryStartDate}
      categoryEndDate={categoryEndDate}
      taskEmployeeId={taskEmployeeId}
      taskStartDate={taskStartDate}
      taskEndDate={taskEndDate}
      taskSearch={taskSearch}
      memberEmployeeId={memberEmployeeId}
      memberStartDate={memberStartDate}
      memberEndDate={memberEndDate}
      includeArchivedCategories={includeArchivedCategories}
    />
  );
}
