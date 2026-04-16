import { OfficeManager } from '@/components/tenant/office-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsOfficesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="offices"
      title="Offices"
      subtitle="Manage tenant office and location records here first so later employee, attendance, and holiday modules can consume a clean office source."
      showSectionIntro={false}
    >
      <OfficeManager />
    </TenantSettingsWorkspace>
  );
}
