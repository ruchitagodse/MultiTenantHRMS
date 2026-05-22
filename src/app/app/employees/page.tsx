import { EmployeeListManager } from '@/components/tenant/employee-list-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEmployeeEditorOptions, listEmployees } from '@/modules/employees';

export default async function TenantEmployeesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [employees, options] = await Promise.all([
    listEmployees(
      {
        tenantId: session.tenantId
      },
      session
    ),
    getEmployeeEditorOptions(session.tenantId, session)
  ]);
  const initialData = {
    ...employees,
    filters: {
      ...employees.filters,
      offices: employees.filters.offices.filter(
        (office): office is string => typeof office === 'string' && office.length > 0
      ),
      jobTitles: employees.filters.jobTitles.filter(
        (jobTitle): jobTitle is string =>
          typeof jobTitle === 'string' && jobTitle.length > 0
      )
    },
    options
  };

  return <EmployeeListManager initialData={initialData} />;
}
