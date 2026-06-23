import { EssPerformanceReviewList } from '@/components/ess/ess-performance-review-list';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEssEmployeePerformanceReviews } from '@/modules/performance-settings';

export default async function EssManagerPerformancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const employeeListPayload = await listEssEmployeePerformanceReviews(
    {
      tenantId: session.tenantId
    },
    session
  );

  return <EssPerformanceReviewList initialPayload={employeeListPayload} />;
}
