import { DepartmentManager } from '@/components/tenant/department-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listDepartments } from '@/modules/departments';
import { listWorkScheduleAssignments, listWorkSchedules } from '@/modules/work-schedules';

export default async function TenantSettingsDepartmentsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [departments, workSchedules, assignments] = await Promise.all([
    listDepartments(session.tenantId, session),
    listWorkSchedules(session.tenantId, session),
    listWorkScheduleAssignments(
      {
        tenantId: session.tenantId,
        assigneeType: 'department',
        activeOn: new Date().toISOString()
      },
      session
    )
  ]);

  return (
    <TenantSettingsWorkspace
      currentKey="departments"
      title="Departments"
      subtitle="Manage departments and their timezones for your tenant."
      showSectionIntro={false}
    >
      <DepartmentManager initialData={{ departments, workSchedules, assignments }} />
    </TenantSettingsWorkspace>
  );
}
