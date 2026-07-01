import { HrEmployeePerformanceReviewList } from '@/components/tenant/hr-employee-performance-review-list';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getHrEmployeePerformanceReviewDetail } from '@/modules/performance-settings';

export default async function TenantEmployeePerformanceReviewsPage({
  params
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { employeeId } = await params;
  const initialPayload = await getHrEmployeePerformanceReviewDetail(
    {
      tenantId: session.tenantId,
      employeeId
    },
    session
  );

  return <HrEmployeePerformanceReviewList initialPayload={initialPayload} />;
}
