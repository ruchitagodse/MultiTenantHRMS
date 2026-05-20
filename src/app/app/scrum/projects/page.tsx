import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listScrumGovernanceProjects } from '@/modules/scrum-task-management';

export default async function TenantScrumProjectsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const data = await listScrumGovernanceProjects(session.tenantId, session);

  return <ScrumGovernanceWorkspace mode="projects" projects={data.projects} />;
}
