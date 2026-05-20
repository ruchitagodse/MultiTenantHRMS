import { redirect } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { TenantShell } from '@/components/tenant/tenant-shell';

type TenantLayoutProps = {
  children: React.ReactNode;
};

export default async function TenantLayout({ children }: TenantLayoutProps) {
  const session = await getCurrentServerSession();
  let tenantSession;

  try {
    tenantSession = assertTenantSession(session);
  } catch {
    redirect('/');
  }

  if (tenantSession.role !== 'tenant_admin') {
    redirect('/ess');
  }

  return (
    <TenantShell
      user={{
        displayName: tenantSession.displayName,
        email: tenantSession.email,
        tenantStatus: tenantSession.tenantStatus,
        onboardingCompleted: tenantSession.onboardingCompleted,
        tenantId: tenantSession.tenantId,
        membershipId: tenantSession.membershipId
      }}
    >
      {children}
    </TenantShell>
  );
}
