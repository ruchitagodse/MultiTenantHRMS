import { ExitCasesWorkspace } from '@/components/tenant/exit-cases-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listExitCases } from '@/modules/exit-cases';
import { getEmployeeEditorOptions } from '@/modules/employees';

export default async function ExitCasesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [cases, options] = await Promise.all([
    listExitCases(session.tenantId, {}, session),
    getEmployeeEditorOptions(session.tenantId, session)
  ]);

  return (
    <ExitCasesWorkspace
      initialCases={cases.map((entry) => ({
        ...entry,
        resignationDate: entry.resignationDate?.toISOString() ?? null,
        proposedLastWorkingDay: entry.proposedLastWorkingDay?.toISOString() ?? null,
        confirmedLastWorkingDay: entry.confirmedLastWorkingDay?.toISOString() ?? null,
        createdAt: entry.createdAt.toISOString(),
        retentionOutcome: entry.retentionOutcome as any,
      }))}
      employees={options.managers.map((employee) => ({ id: employee.id, name: employee.displayName, email: employee.email }))}
    />
  );
}
