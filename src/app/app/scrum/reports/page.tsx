import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getScrumGovernanceReports } from '@/modules/scrum-task-management';

export default async function TenantScrumReportsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const reports = await getScrumGovernanceReports(session.tenantId, session);

  return <ScrumGovernanceWorkspace mode="reports" reports={reports} />;
}
