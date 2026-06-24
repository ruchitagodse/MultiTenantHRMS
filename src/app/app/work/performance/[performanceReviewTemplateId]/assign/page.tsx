import { PerformanceTemplateAssignmentsWorkspace } from '@/components/tenant/performance-template-assignments-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listPerformanceReviewTemplateAssignments } from '@/modules/performance-settings';

export default async function TenantWorkPerformanceAssignPage({
  params
}: {
  params: Promise<{ performanceReviewTemplateId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { performanceReviewTemplateId } = await params;
  const initialPayload = await listPerformanceReviewTemplateAssignments(
    {
      tenantId: session.tenantId,
      ownerPath: 'hr',
      performanceReviewTemplateId
    },
    session
  );

  return (
    <PerformanceTemplateAssignmentsWorkspace
      initialPayload={initialPayload}
      ownerPath="hr"
    />
  );
}
