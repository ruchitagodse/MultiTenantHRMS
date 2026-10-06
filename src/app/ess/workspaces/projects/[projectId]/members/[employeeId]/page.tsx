import { WorkspaceMemberDetail } from '@/components/workspaces/workspace-member-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getWorkspaceProjectMemberView } from '@/modules/workspaces';

const parsePageNumber = (value: string | undefined, fallback: number) => {
  const parsed = Number(value ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

export default async function EssWorkspaceMemberDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ projectId: string; employeeId: string }>;
  searchParams?: Promise<{ page?: string; pageSize?: string; taskSearch?: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { projectId, employeeId } = await params;
  const query = (await searchParams) ?? {};
  const response = await getWorkspaceProjectMemberView(projectId, employeeId, session, {
    page: parsePageNumber(query.page, 1),
    pageSize: parsePageNumber(query.pageSize, 10),
    search: query.taskSearch
  });
  return (
    <WorkspaceMemberDetail
      initialData={response}
      projectId={projectId}
      employeeId={employeeId}
      basePath="/ess/workspaces"
      taskSearch={query.taskSearch}
    />
  );
}
