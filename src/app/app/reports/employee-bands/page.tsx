import { EmployeeBandReportsWorkspace } from '@/components/tenant/employee-band-reports-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getEmployeeBandHeadcountReport,
  getEmployeeBandReportSummary,
  listEmployeeBandMovements,
  listEmployeeBands,
  listEmployeesByBand
} from '@/modules/employee-bands';
import { getEmployeeEditorOptions } from '@/modules/employees';

export default async function EmployeeBandReportsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [summary, headcount, employees, movements, bands, options] = await Promise.all([
    getEmployeeBandReportSummary(session.tenantId, {}, session),
    getEmployeeBandHeadcountReport(session.tenantId, {}, session),
    listEmployeesByBand(session.tenantId, {}, session),
    listEmployeeBandMovements(session.tenantId, {}, session),
    listEmployeeBands(session.tenantId, session),
    getEmployeeEditorOptions(session.tenantId, session)
  ]);

  return (
    <EmployeeBandReportsWorkspace
      initialSummary={summary}
      initialHeadcount={headcount}
      initialEmployees={employees}
      initialMovements={movements}
      bandOptions={bands.map((band) => ({
        id: band.id,
        code: band.code,
        name: band.name,
        status: band.status
      }))}
      departmentOptions={options.departments.map((department) => ({
        id: department.id,
        name: department.name
      }))}
      officeOptions={options.offices.map((office) => ({
        id: office.id,
        name: office.name
      }))}
    />
  );
}
