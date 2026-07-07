import { EmployeeDetail } from '@/components/tenant/employee-detail';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getEmployeeTabDataById
} from '@/modules/employees';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type EmployeeDetailPageProps = {
  params: Promise<{
    employeeId: string;
  }>;
  searchParams?: Promise<{
    tab?: string;
  }>;
};

export default async function TenantEmployeeDetailPage({
  params,
  searchParams
}: EmployeeDetailPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { employeeId } = await params;
  const query = (await searchParams) ?? {};
  const initialTab = query.tab === 'leave' || query.tab === 'payroll' ? query.tab : 'general';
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
      initialTab={initialTab}
    />
  );
}
