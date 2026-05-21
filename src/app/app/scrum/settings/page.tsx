import { ScrumGovernanceWorkspace } from '@/components/scrum/scrum-governance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getScrumSettings } from '@/modules/scrum-task-management';

export default async function TenantScrumSettingsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const settings = await getScrumSettings(session.tenantId, session);

  return <ScrumGovernanceWorkspace mode="settings" settings={settings} />;
}
