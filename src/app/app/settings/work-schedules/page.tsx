import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsWorkSchedulesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="work-schedules"
      title="Work Schedule"
      subtitle="Reusable schedule templates will live here before attendance begins consuming them in later work-module delivery."
    >
      <SettingsPlaceholder
        moduleLabel="Work schedules module"
        title="Schedule templates are planned after offices and job titles"
        description="This route is reserved for duration-based and clock-based work schedules, default schedule control, and per-day working-time configuration."
        nextStep="Lock `05_SSOT_work-schedules.md`, then implement tenant-scoped schedule cards and add/edit drawer flows."
      />
    </TenantSettingsWorkspace>
  );
}
