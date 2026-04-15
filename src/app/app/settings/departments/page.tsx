import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsDepartmentsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="departments"
      title="Department"
      subtitle="Departments already exist operationally and will later expand here into hierarchy and org-chart friendly management."
    >
      <SettingsPlaceholder
        moduleLabel="Departments"
        title="Department hierarchy will land in a later pass"
        description="The current departments module remains live under Organization. This settings route is reserved for the future hierarchy-first configuration experience."
        nextStep="Keep department CRUD working in `/app/departments`, then expand the module toward parent-child hierarchy and org-chart compatibility."
      />
    </TenantSettingsWorkspace>
  );
}
