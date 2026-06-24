import { redirect } from 'next/navigation';
import { PerformanceTemplateAssignmentsWorkspace } from '@/components/tenant/performance-template-assignments-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { listPerformanceReviewTemplateAssignments } from '@/modules/performance-settings';

export default async function EssManagerPerformanceAssignPage({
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
  const initialPayload = await listPerformanceReviewTemplateAssignments(
    {
      tenantId: session.tenantId,
      ownerPath: 'manager',
      performanceReviewTemplateId
    },
    session
  );

  return (
    <PerformanceTemplateAssignmentsWorkspace
      initialPayload={initialPayload}
      ownerPath="manager"
    />
  );
}
