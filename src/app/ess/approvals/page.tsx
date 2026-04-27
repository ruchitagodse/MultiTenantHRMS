import { redirect } from 'next/navigation';
import { EssApprovalsManager } from '@/components/ess/ess-approvals-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';

export default async function EssApprovalsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    redirect('/ess');
  }

  return <EssApprovalsManager />;
}
