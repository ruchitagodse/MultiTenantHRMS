import { redirect } from 'next/navigation';
import { ModulePlaceholder } from '@/components/ui/module-placeholder';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';

export default async function EssApprovalsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    redirect('/ess');
  }

  return (
    <ModulePlaceholder
      label="Approvals"
      title="Manager approvals inbox"
      subtitle="Approvals will be layered into the ESS workspace for reporting managers without creating a separate manager portal."
      nextStep="Connect leave and attendance review flows here once those operational modules are live."
      primaryHref="/ess"
      primaryLabel="Back to home"
    />
  );
}
