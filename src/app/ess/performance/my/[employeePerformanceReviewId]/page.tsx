import { EssPerformanceReviewEditor } from '@/components/ess/ess-performance-review-editor';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssEmployeePerformanceReview } from '@/modules/performance-settings';

export default async function EssMyPerformanceReviewPage({
  params
}: {
  params: Promise<{ employeePerformanceReviewId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { employeePerformanceReviewId } = await params;
  const initialDetail = await getEssEmployeePerformanceReview(
    {
      tenantId: session.tenantId,
      employeePerformanceReviewId
    },
    session
  );

  return <EssPerformanceReviewEditor initialDetail={initialDetail} />;
}
