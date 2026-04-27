import { DepartmentManager } from '@/components/tenant/department-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsDepartmentsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="departments"
      title="Departments"
      subtitle="Manage departments and their timezones for your tenant."
      showSectionIntro={false}
    >
      <DepartmentManager />
    </TenantSettingsWorkspace>
  );
}
