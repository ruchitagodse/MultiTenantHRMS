import { PerformanceTemplatesWorkspace } from '@/components/tenant/performance-templates-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listPerformanceReviewDefinitions,
  listPerformanceReviewTemplates
} from '@/modules/performance-settings';

export default async function TenantWorkPerformancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialPerformanceReviews, initialTemplates] = await Promise.all([
    listPerformanceReviewDefinitions(session.tenantId, session),
    listPerformanceReviewTemplates(
      {
        tenantId: session.tenantId,
        ownerPath: 'hr',
        visibilityScope: 'all'
      },
      session
    )
  ]);

  return (
    <PerformanceTemplatesWorkspace
      initialPerformanceReviews={initialPerformanceReviews}
      initialTemplates={initialTemplates}
      ownerPath="hr"
    />
  );
}
