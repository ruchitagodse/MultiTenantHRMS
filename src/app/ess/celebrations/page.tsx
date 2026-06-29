import { EssCelebrationsWorkspace } from '@/components/ess/ess-celebrations-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssBirthdaySummary } from '@/modules/birthdays';
import { getEssPortalContext } from '@/modules/ess-portal';

export default async function EssCelebrationsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [employee, birthdays] = await Promise.all([
    getEssPortalContext(session),
    getEssBirthdaySummary(session.tenantId, session)
  ]);

  return (
    <EssCelebrationsWorkspace
      birthdays={birthdays}
      currentEmployeeId={employee.employeeId}
      currentEmployeeName={employee.displayName}
    />
  );
}
