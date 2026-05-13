import { EmailTemplateManager } from '@/components/tenant/email-template-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsTemplatesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="templates"
      title="Templates"
      subtitle="Manage tenant email templates for onboarding and leave workflows."
    >
      <EmailTemplateManager />
    </TenantSettingsWorkspace>
  );
}
