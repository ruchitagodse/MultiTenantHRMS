import { DepartmentManager } from '@/components/tenant/department-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsDepartmentsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="departments"
      title="Department"
      subtitle="Manage tenant departments from settings so downstream employee and org-structure flows consume a single source of truth."
      showSectionIntro={false}
    >
      <DepartmentManager />
    </TenantSettingsWorkspace>
  );
}
