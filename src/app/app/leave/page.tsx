import { LeaveManager } from '@/components/tenant/leave/leave-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function TenantLeavePage() {
  const session = assertTenantSession(await getCurrentServerSession());

  return (
    <LeaveManager
      canCreateLeaveOnBehalf={session.role === 'tenant_admin'}
    />
  );
}
