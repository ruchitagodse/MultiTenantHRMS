import { EmployeeDetail } from '@/components/tenant/employee-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getEmployeeById,
  getEmployeeEditorOptions,
  listEmployeeDocumentCategories,
  listEmployeeDocuments,
  listEmployeePayslips
} from '@/modules/employees';
import { listWorkSchedules } from '@/modules/work-schedules';

type EmployeeDetailPageProps = {
  params: Promise<{
    employeeId: string;
  }>;
};

export default async function TenantEmployeeDetailPage({
  params
}: EmployeeDetailPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { employeeId } = await params;
  const [employee, options, workSchedules, documentCategories, documents, payslips] =
    await Promise.all([
      getEmployeeById(employeeId, session.tenantId, session),
      getEmployeeEditorOptions(session.tenantId, session),
      listWorkSchedules(session.tenantId, session),
      listEmployeeDocumentCategories(session.tenantId, session),
      listEmployeeDocuments(employeeId, session.tenantId, session),
      listEmployeePayslips(employeeId, session.tenantId, session)
    ]);

  return (
    <EmployeeDetail
      employeeId={employeeId}
      initialData={{
        employee,
        options,
        workSchedules,
        documentCategories,
        documents,
        payslips
      }}
    />
  );
}
