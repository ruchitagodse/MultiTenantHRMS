import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getScrumGovernanceProject } from '@/modules/scrum-task-management';

type PageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function TenantScrumProjectPage({ params }: PageProps) {
  const { projectId } = await params;
  const session = assertTenantSession(await getCurrentServerSession());
  const detail = await getScrumGovernanceProject(projectId, session);

  return <ScrumGovernanceWorkspace mode="project" detail={detail} />;
}
