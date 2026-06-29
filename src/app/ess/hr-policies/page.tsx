import { EssHrPoliciesManager } from '@/components/ess/ess-hr-policies-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEssHrDocuments } from '@/modules/hr-documents';

export default async function EssHrPoliciesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const organizationDocuments = await listEssHrDocuments(session);

  return (
    <EssHrPoliciesManager
      initialData={{
        organizationDocuments: organizationDocuments.map((document) => ({
          id: document.id,
          title: document.title,
          description: document.description,
          fileName: document.fileName,
          fileUrl: document.fileUrl,
          visibleToEmployee: document.visibleToEmployee,
          createdAt: document.createdAt,
          versionNumber: document.versionNumber ?? 1
        }))
      }}
    />
  );
}
