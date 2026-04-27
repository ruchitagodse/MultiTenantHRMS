import { HolidayManager } from '@/components/tenant/holiday-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function SettingsHolidaysPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="holidays"
      title="Holidays"
      subtitle="Manage holiday calendars for your tenant and departments."
      showSectionIntro={false}
    >
      <HolidayManager />
    </TenantSettingsWorkspace>
  );
}
