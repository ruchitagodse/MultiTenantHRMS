import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsPermissionsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="permissions"
      title="Permission"
      subtitle="Permission management stays visible in the settings workspace but remains deferred until the role model is finalized."
    >
      <SettingsPlaceholder
        moduleLabel="Permissions"
        title="Permission settings are intentionally deferred"
        description="This route exists so the settings information architecture is stable, but the actual permission model should not be implemented until it is approved beyond the current v1 roles."
        nextStep="Keep this as a placeholder until the role and permission model is finalized."
      />
    </TenantSettingsWorkspace>
  );
}
