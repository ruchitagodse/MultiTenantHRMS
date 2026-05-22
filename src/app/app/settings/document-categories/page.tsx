import { EmployeeDocumentCategoryManager } from '@/components/tenant/employee-document-category-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEmployeeDocumentCategories } from '@/modules/employees';

export default async function TenantDocumentCategoriesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialCategories = await listEmployeeDocumentCategories(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="document-categories"
      title="Document Categories"
      subtitle="Manage reusable employee document categories once for the whole tenant."
      showSectionIntro={false}
    >
      <EmployeeDocumentCategoryManager initialCategories={initialCategories} />
    </TenantSettingsWorkspace>
  );
}
