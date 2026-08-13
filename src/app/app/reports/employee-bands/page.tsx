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
  const initialFilters = { employeeStatus: 'active' as const, includeArchived: false };
  const [summary, headcount, employees, movements, bands, options] = await Promise.all([
    getEmployeeBandReportSummary(session.tenantId, initialFilters, session),
    getEmployeeBandHeadcountReport(session.tenantId, { ...initialFilters, page: 1, pageSize: 10 }, session),
    listEmployeesByBand(session.tenantId, { ...initialFilters, page: 1, pageSize: 10 }, session),
    listEmployeeBandMovements(session.tenantId, { ...initialFilters, page: 1, pageSize: 10 }, session),
    listEmployeeBands(session.tenantId, session),
    getEmployeeEditorOptions(session.tenantId, session)
  ]);

  return (
    <EmployeeBandReportsWorkspace
      initialSummary={summary}
      initialHeadcount={headcount.rows}
      initialEmployees={employees.rows}
      initialMovements={movements.rows}
      initialHeadcountPagination={headcount.pagination}
      initialEmployeePagination={employees.pagination}
      initialMovementPagination={movements.pagination}
      bandOptions={bands.map((band) => ({
        id: band.id,
        code: band.code,
        name: band.name,
        status: band.status
      }))}
      departmentOptions={options.departments.map((department) => ({
        id: department.id,
        name: department.name,
        status: department.status
      }))}
      officeOptions={options.offices.map((office) => ({
        id: office.id,
        name: office.name,
        status: office.status
      }))}
    />
  );
}
