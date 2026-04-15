import { EmployeeDetail } from '@/components/tenant/employee-detail';

type EmployeeDetailPageProps = {
  params: Promise<{
    employeeId: string;
  }>;
};

export default async function TenantEmployeeDetailPage({
  params
}: EmployeeDetailPageProps) {
  const { employeeId } = await params;

  return <EmployeeDetail employeeId={employeeId} />;
}
