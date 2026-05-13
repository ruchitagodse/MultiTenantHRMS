import { redirect } from 'next/navigation';
import { EssShell } from '@/components/ess/ess-shell';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { NotFoundError } from '@/shared/errors';

type EssLayoutProps = {
  children: React.ReactNode;
};

export default async function EssLayout({ children }: EssLayoutProps) {
  const session = await getCurrentServerSession();
  let tenantSession;

  try {
    tenantSession = assertTenantSession(session);
  } catch {
    redirect('/');
  }

  if (tenantSession.role !== 'employee') {
    redirect('/app');
  }

  let portalContext;

  try {
    portalContext = await getEssPortalContext(tenantSession);
  } catch (error) {
    if (error instanceof NotFoundError) {
      redirect('/?tenantError=Employee%20access%20requires%20a%20linked%20HR%20employee%20record');
    }

    throw error;
  }

  return (
    <EssShell
      user={{
        displayName: portalContext.displayName,
        email: portalContext.email,
        designation: portalContext.designation,
        isManager: portalContext.isManager,
        directReportsCount: portalContext.directReportsCount,
        tenantId: tenantSession.tenantId,
        membershipId: tenantSession.membershipId
      }}
    >
      {children}
    </EssShell>
  );
}
