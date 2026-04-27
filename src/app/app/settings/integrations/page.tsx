import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsIntegrationsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="integrations"
      title="Integration"
      subtitle="Integrations stays visible in the settings IA, but it remains a placeholder until its product scope is approved."
    >
      <SettingsPlaceholder
        moduleLabel="Integrations"
        title="Integration settings remain intentionally deferred"
        description="The navigation is present so the settings workspace reflects the long-term product structure, but the module contract is not locked yet."
        nextStep="Do not implement this area until a separate integration scope and provider list are approved."
      />
    </TenantSettingsWorkspace>
  );
}
