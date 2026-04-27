import { WorkScheduleManager } from '@/components/tenant/work-schedule-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsWorkSchedulesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="work-schedules"
      title="Work schedules"
      subtitle="Manage reusable work schedules for your tenant."
      showSectionIntro={false}
    >
      <WorkScheduleManager />
    </TenantSettingsWorkspace>
  );
}
