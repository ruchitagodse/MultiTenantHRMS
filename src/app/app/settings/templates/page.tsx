import { EmailTemplateManager } from '@/components/tenant/email-template-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listTenantEmailTemplates } from '@/modules/email-templates';

export default async function TenantSettingsTemplatesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialCategory = 'tenant_onboarding' as const;
  const initialPayload = await listTenantEmailTemplates(
    {
      tenantId: session.tenantId,
      category: initialCategory
    },
    session
  );

  return (
    <TenantSettingsWorkspace
      currentKey="templates"
      title="Templates"
      subtitle="Manage tenant email templates for onboarding, leave workflows, attendance and LOP reports, helpdesk, and asset lifecycle notifications."
    >
      <EmailTemplateManager
        initialCategory={initialCategory}
        initialTemplates={initialPayload.templates}
      />
    </TenantSettingsWorkspace>
  );
}
