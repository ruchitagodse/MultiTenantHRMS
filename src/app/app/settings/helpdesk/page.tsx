import { HelpdeskCategoryManager } from '@/components/tenant/helpdesk-category-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listHelpdeskCategories } from '@/modules/helpdesk';

export default async function TenantSettingsHelpdeskPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialCategories = await listHelpdeskCategories(session.tenantId, session, {
    includeInactive: true
  });

  return (
    <TenantSettingsWorkspace
      currentKey="helpdesk"
      title="Helpdesk"
      subtitle="Manage tenant helpdesk categories used in employee and manager ticketing workflows."
      showSectionIntro={false}
    >
      <HelpdeskCategoryManager initialCategories={initialCategories} />
    </TenantSettingsWorkspace>
  );
}
