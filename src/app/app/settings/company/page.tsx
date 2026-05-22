import { CompanyInfoSettings } from '@/components/tenant/company-info-settings';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTenantSettings } from '@/modules/tenant-settings';

export default async function TenantSettingsCompanyPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialSettings = await getTenantSettings(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="company"
      title="Company Info"
      subtitle="Refine the tenant company profile, contact basics, branding, and onboarding-ready defaults from one place."
      showSectionIntro={false}
    >
      <CompanyInfoSettings initialSettings={initialSettings} />
    </TenantSettingsWorkspace>
  );
}
