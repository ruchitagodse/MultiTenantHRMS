import { WorkspaceProjects } from '@/components/workspaces/workspace-project-list';
import { getWorkspaceProjectsView, listWorkspaceAssignableEmployees } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === 'string' ? query[key] : undefined;
  const page = Math.max(1, Number(value('page')) || 1);
  const pageSize = Math.min(100, Math.max(10, Number(value('pageSize')) || 25));
  const memberIds = (value('members') ?? '').split(',').filter(Boolean);
  const [response, employees] = await Promise.all([
    getWorkspaceProjectsView(session, { page, pageSize, search: value('search') ?? '', memberIds }),
    listWorkspaceAssignableEmployees(session)
  ]);
  return <WorkspaceProjects response={response} memberOptions={employees.map((employee) => ({ id: employee.id, displayName: employee.displayName }))} />;
}
