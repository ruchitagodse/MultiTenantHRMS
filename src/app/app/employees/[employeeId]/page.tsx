import { EmployeeDetail } from '@/components/tenant/employee-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getEmployeeTabDataById
} from '@/modules/employees';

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
  const initialData = await getEmployeeTabDataById(
    employeeId,
    session.tenantId,
    'general',
    session
  );

  if (!initialData.general) {
    throw new Error('General employee data is required');
  }

  return (
    <EmployeeDetail
      employeeId={employeeId}
      initialData={initialData}
    />
  );
}
