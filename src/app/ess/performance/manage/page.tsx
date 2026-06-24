import { PerformanceTemplatesWorkspace } from '@/components/tenant/performance-templates-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import {
  listManagerVisiblePerformanceReviewDefinitions,
  listPerformanceReviewTemplates
} from '@/modules/performance-settings';

export default async function EssManagerPerformanceWorkspacePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    return null;
  }

  const [initialPerformanceReviews, initialTemplates] = await Promise.all([
    listManagerVisiblePerformanceReviewDefinitions(session.tenantId, session),
    listPerformanceReviewTemplates(
      {
        tenantId: session.tenantId,
        ownerPath: 'manager'
      },
      session
    )
  ]);

  return (
    <PerformanceTemplatesWorkspace
      initialPerformanceReviews={initialPerformanceReviews}
      initialTemplates={initialTemplates}
      ownerPath="manager"
    />
  );
}
