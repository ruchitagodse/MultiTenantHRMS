import { WorkScheduleManager } from '@/components/tenant/work-schedule-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsWorkSchedulesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="work-schedules"
      title="Work Schedule"
      subtitle="Reusable schedule templates live here before attendance starts consuming them in later work-module delivery."
      showSectionIntro={false}
    >
      <WorkScheduleManager />
    </TenantSettingsWorkspace>
  );
}
