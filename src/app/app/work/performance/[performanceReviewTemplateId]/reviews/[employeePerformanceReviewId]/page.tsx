import { PerformanceReviewRecordEditor } from '@/components/tenant/performance-review-record-editor';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEmployeePerformanceReview } from '@/modules/performance-settings';

export default async function TenantWorkEmployeePerformanceReviewPage({
  params
}: {
  params: Promise<{
    performanceReviewTemplateId: string;
    employeePerformanceReviewId: string;
  }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { performanceReviewTemplateId, employeePerformanceReviewId } = await params;
  const detail = await getEmployeePerformanceReview(
    {
      tenantId: session.tenantId,
      ownerPath: 'hr',
      performanceReviewTemplateId,
      employeePerformanceReviewId
    },
    session
  );

  return <PerformanceReviewRecordEditor initialDetail={detail} ownerPath="hr" />;
}
