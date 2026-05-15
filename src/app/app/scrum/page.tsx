import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getScrumGovernanceOverview } from '@/modules/scrum-task-management';

export default async function TenantScrumGovernancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const overview = await getScrumGovernanceOverview(session.tenantId, session);

  return <ScrumGovernanceWorkspace mode="overview" overview={overview} />;
}
