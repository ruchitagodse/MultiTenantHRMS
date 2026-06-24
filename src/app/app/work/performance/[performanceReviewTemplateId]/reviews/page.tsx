import { PerformanceReviewRecordsWorkspace } from '@/components/tenant/performance-review-records-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEmployeePerformanceReviews } from '@/modules/performance-settings';

export default async function TenantWorkPerformanceReviewsPage({
  params
}: {
  params: Promise<{ performanceReviewTemplateId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { performanceReviewTemplateId } = await params;
  const initialPayload = await listEmployeePerformanceReviews(
    {
      tenantId: session.tenantId,
      ownerPath: 'hr',
      performanceReviewTemplateId
    },
    session
  );

  return (
    <PerformanceReviewRecordsWorkspace
      initialPayload={initialPayload}
      ownerPath="hr"
    />
  );
}
