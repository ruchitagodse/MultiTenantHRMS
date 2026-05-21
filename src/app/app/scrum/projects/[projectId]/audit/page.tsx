import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listScrumGovernanceAudit } from '@/modules/scrum-task-management';

type PageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function TenantScrumProjectAuditPage({ params }: PageProps) {
  const { projectId } = await params;
  const session = assertTenantSession(await getCurrentServerSession());
  const audit = await listScrumGovernanceAudit(projectId, session);

  return <ScrumGovernanceWorkspace mode="audit" audit={audit} />;
}
