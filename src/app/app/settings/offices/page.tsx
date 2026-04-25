import { OfficeManager } from '@/components/tenant/office-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsOfficesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="offices"
      title="Offices"
      subtitle="Manage office locations, contact details, and timezones for your tenant."
      showSectionIntro={false}
    >
      <OfficeManager />
    </TenantSettingsWorkspace>
  );
}
