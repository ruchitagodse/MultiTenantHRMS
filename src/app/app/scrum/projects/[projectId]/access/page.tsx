import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getScrumGovernanceProject,
  listAssignableEmployees
} from '@/modules/scrum-task-management';

type PageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function TenantScrumProjectAccessPage({ params }: PageProps) {
  const { projectId } = await params;
  const session = assertTenantSession(await getCurrentServerSession());
  const [detail, employees] = await Promise.all([
    getScrumGovernanceProject(projectId, session),
    listAssignableEmployees(projectId, session)
  ]);

  return (
    <ScrumGovernanceWorkspace
      mode="access"
      detail={detail}
      employees={employees.employees}
    />
  );
}
