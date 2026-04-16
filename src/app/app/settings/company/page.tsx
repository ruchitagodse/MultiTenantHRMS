import { CompanyInfoSettings } from '@/components/tenant/company-info-settings';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsCompanyPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="company"
      title="Company Info"
      subtitle="Refine the tenant company profile, contact basics, branding, and onboarding-ready defaults from one place."
      showSectionIntro={false}
    >
      <CompanyInfoSettings />
    </TenantSettingsWorkspace>
  );
}
