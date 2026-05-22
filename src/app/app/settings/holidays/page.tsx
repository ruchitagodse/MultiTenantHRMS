import { HolidayManager } from '@/components/tenant/holiday-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listHolidays } from '@/modules/holidays';

export default async function SettingsHolidaysPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await listHolidays(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="holidays"
      title="Holidays"
      subtitle="Manage holiday calendars for your tenant and departments."
      showSectionIntro={false}
    >
      <HolidayManager initialData={initialData} />
    </TenantSettingsWorkspace>
  );
}
