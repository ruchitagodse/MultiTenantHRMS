import { EssDocumentsManager } from '@/components/ess/ess-documents-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEssEmployeeDocuments } from '@/modules/employees';
import { listEssHrDocuments } from '@/modules/hr-documents';

export default async function EssDocumentsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [documents, organizationDocuments] = await Promise.all([
    listEssEmployeeDocuments(session),
    listEssHrDocuments(session)
  ]);

  return (
    <EssDocumentsManager
      initialData={{
        documents,
        organizationDocuments
      }}
    />
  );
}
