import { LeaveManager } from '@/components/tenant/leave-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listTenantLeaveRequests } from '@/modules/leave';

export default async function TenantLeavePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialLeaveRequests = await listTenantLeaveRequests(
    {
      tenantId: session.tenantId
    },
    session
  );

  return (
    <LeaveManager
      initialLeaveRequests={initialLeaveRequests}
      canCreateLeaveOnBehalf={session.role === 'tenant_admin'}
    />
  );
}
