import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsOfficesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="offices"
      title="Offices"
      subtitle="Office and location management is the next tenant configuration module in the dependency order."
    >
      <SettingsPlaceholder
        moduleLabel="Offices module"
        title="Office and location records are planned next"
        description="This screen will manage office cards, HQ designation, timezone-aware location details, and office status from the settings workspace."
        nextStep="Lock `05_SSOT_offices.md`, then implement tenant-scoped office list and add/edit drawer flows."
      />
    </TenantSettingsWorkspace>
  );
}
