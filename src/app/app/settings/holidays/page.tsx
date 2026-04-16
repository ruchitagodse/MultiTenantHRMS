import { HolidayManager } from '@/components/tenant/holiday-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function SettingsHolidaysPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="holidays"
      title="Holidays"
      subtitle="Configure tenant-wide and department-scoped holiday records that later feed leave and attendance behavior."
      showSectionIntro={false}
    >
      <HolidayManager />
    </TenantSettingsWorkspace>
  );
}
