import { redirect } from 'next/navigation';
import { EssShell } from '@/components/ess/ess-shell';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';

type EssLayoutProps = {
  children: React.ReactNode;
};

export default async function EssLayout({ children }: EssLayoutProps) {
  const session = await getCurrentServerSession();

  try {
    const tenantSession = assertTenantSession(session);

    if (tenantSession.role !== 'employee') {
      redirect('/app');
    }

    const portalContext = await getEssPortalContext(tenantSession);

    return (
      <EssShell
        user={{
          displayName: portalContext.displayName,
          email: portalContext.email,
          designation: portalContext.designation,
          isManager: portalContext.isManager,
          directReportsCount: portalContext.directReportsCount
        }}
      >
        {children}
      </EssShell>
    );
  } catch {
    redirect('/');
  }
}
