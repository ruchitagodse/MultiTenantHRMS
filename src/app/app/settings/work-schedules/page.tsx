import { WorkScheduleManager } from '@/components/tenant/work-schedule-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listWorkSchedules } from '@/modules/work-schedules';

export default async function TenantSettingsWorkSchedulesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialWorkSchedules = await listWorkSchedules(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="work-schedules"
      title="Work schedules"
      subtitle="Manage reusable work schedules for your tenant."
      showSectionIntro={false}
    >
      <WorkScheduleManager initialWorkSchedules={initialWorkSchedules} />
    </TenantSettingsWorkspace>
  );
}
