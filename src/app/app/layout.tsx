import { redirect } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { TenantShell } from '@/components/tenant/tenant-shell';

type TenantLayoutProps = {
  children: React.ReactNode;
};

export default async function TenantLayout({ children }: TenantLayoutProps) {
  const session = await getCurrentServerSession();

  try {
    const tenantSession = assertTenantSession(session);

    if (tenantSession.role !== 'tenant_admin') {
      redirect('/ess');
    }

    return (
      <TenantShell
        user={{
          displayName: tenantSession.displayName,
          email: tenantSession.email,
          tenantStatus: tenantSession.tenantStatus,
          onboardingCompleted: tenantSession.onboardingCompleted
        }}
      >
        {children}
      </TenantShell>
    );
  } catch {
    redirect('/');
  }
}
