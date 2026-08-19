import { LeaveSettingsManager } from '@/components/tenant/leave/leave-settings-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getLeaveSettings } from '@/modules/leave-settings';

export default async function TenantSettingsLeavePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getLeaveSettings(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="leave"
      title="Leave"
      subtitle="Configure tenant leave policy, accrual rules, sandwich behavior, approval routing, and the leave types that future leave workflows will use."
      showSectionIntro={false}
    >
      <LeaveSettingsManager initialData={initialData} />
    </TenantSettingsWorkspace>
  );
}
