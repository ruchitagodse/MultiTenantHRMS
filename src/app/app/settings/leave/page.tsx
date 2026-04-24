import { LeaveSettingsManager } from '@/components/tenant/leave-settings-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsLeavePage() {
  return (
    <TenantSettingsWorkspace
      currentKey="leave"
      title="Leave"
      subtitle="Configure tenant leave policy, accrual rules, sandwich behavior, approval routing, and the leave types that future leave workflows will use."
      showSectionIntro={false}
    >
      <LeaveSettingsManager />
    </TenantSettingsWorkspace>
  );
}
