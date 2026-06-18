import { PayrollWorkspace } from '@/components/tenant/payroll-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listPayrollPeriods } from '@/modules/payroll-management';

export default async function PayrollWorkspacePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const periods = await listPayrollPeriods(session.tenantId, session);

  return <PayrollWorkspace initialPeriods={periods} />;
}
