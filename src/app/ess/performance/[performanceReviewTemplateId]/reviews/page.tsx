import { redirect } from 'next/navigation';
import { PerformanceReviewRecordsWorkspace } from '@/components/tenant/performance-review-records-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { listEmployeePerformanceReviews } from '@/modules/performance-settings';

export default async function EssManagerPerformanceReviewsPage({
  params
}: {
  params: Promise<{ performanceReviewTemplateId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    redirect('/ess');
  }

  const { performanceReviewTemplateId } = await params;
  const initialPayload = await listEmployeePerformanceReviews(
    {
      tenantId: session.tenantId,
      ownerPath: 'manager',
      performanceReviewTemplateId
    },
    session
  );

  return (
    <PerformanceReviewRecordsWorkspace
      initialPayload={initialPayload}
      ownerPath="manager"
    />
  );
}
