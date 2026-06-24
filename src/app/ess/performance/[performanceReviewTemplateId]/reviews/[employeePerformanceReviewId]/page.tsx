import { redirect } from 'next/navigation';
import { PerformanceReviewRecordEditor } from '@/components/tenant/performance-review-record-editor';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { getEmployeePerformanceReview } from '@/modules/performance-settings';

export default async function EssManagerEmployeePerformanceReviewPage({
  params
}: {
  params: Promise<{
    performanceReviewTemplateId: string;
    employeePerformanceReviewId: string;
  }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    redirect('/ess');
  }

  const { performanceReviewTemplateId, employeePerformanceReviewId } = await params;
  const detail = await getEmployeePerformanceReview(
    {
      tenantId: session.tenantId,
      ownerPath: 'manager',
      performanceReviewTemplateId,
      employeePerformanceReviewId
    },
    session
  );

  return <PerformanceReviewRecordEditor initialDetail={detail} ownerPath="manager" />;
}
