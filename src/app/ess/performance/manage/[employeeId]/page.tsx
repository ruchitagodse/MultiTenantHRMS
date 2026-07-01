import { redirect } from 'next/navigation';
import { ManagerDirectReportPerformanceReviewList } from '@/components/ess/manager-direct-report-performance-review-list';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { getManagerDirectReportPerformanceReviews } from '@/modules/performance-settings';

export default async function EssManagerDirectReportPerformanceReviewsPage({
  params
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    redirect('/ess');
  }

  const { employeeId } = await params;
  const initialPayload = await getManagerDirectReportPerformanceReviews(
    {
      tenantId: session.tenantId,
      employeeId
    },
    session
  );

  return <ManagerDirectReportPerformanceReviewList initialPayload={initialPayload} />;
}
