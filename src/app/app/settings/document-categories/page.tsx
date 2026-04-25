import { EmployeeDocumentCategoryManager } from '@/components/tenant/employee-document-category-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantDocumentCategoriesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="document-categories"
      title="Document Categories"
      subtitle="Manage reusable employee document categories once for the whole tenant."
      showSectionIntro={false}
    >
      <EmployeeDocumentCategoryManager />
    </TenantSettingsWorkspace>
  );
}
