import { OfficeManager } from '@/components/tenant/office-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listOffices } from '@/modules/offices';
import { listWorkScheduleAssignments, listWorkSchedules } from '@/modules/work-schedules';

export default async function TenantSettingsOfficesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [offices, workSchedules, assignments] = await Promise.all([
    listOffices(session.tenantId, session),
    listWorkSchedules(session.tenantId, session),
    listWorkScheduleAssignments(
      {
        tenantId: session.tenantId,
        assigneeType: 'office',
        activeOn: new Date().toISOString()
      },
      session
    )
  ]);

  return (
    <TenantSettingsWorkspace
      currentKey="offices"
      title="Offices"
      subtitle="Manage office locations, contact details, and timezones for your tenant."
      showSectionIntro={false}
    >
      <OfficeManager initialData={{ offices, workSchedules, assignments }} />
    </TenantSettingsWorkspace>
  );
}
