import { EssLeaveManager } from '@/components/ess/ess-leave-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getEmployeeLeaveWorkspaceState,
  listEmployeeLeaveRequests
} from '@/modules/leave';

export default async function EssLeavePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [leaveRequests, workspace] = await Promise.all([
    listEmployeeLeaveRequests(session.tenantId, session),
    getEmployeeLeaveWorkspaceState(session.tenantId, session)
  ]);

  return <EssLeaveManager initialData={{ leaveRequests, workspace }} />;
}
