import { EssManagerPerformanceShell } from '@/components/ess/ess-manager-performance-shell';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import {
  getManagerTeamPerformanceDashboard,
  listManagerVisiblePerformanceReviewDefinitions,
  listPerformanceReviewTemplates
} from '@/modules/performance-settings';

export default async function EssManagerPerformanceWorkspacePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const context = await getEssPortalContext(session);

  if (!context.isManager) {
    return null;
  }

  const [initialPerformanceReviews, initialTemplates, teamDashboard] = await Promise.all([
    listManagerVisiblePerformanceReviewDefinitions(session.tenantId, session),
    listPerformanceReviewTemplates(
      {
        tenantId: session.tenantId,
        ownerPath: 'manager'
      },
      session
    ),
    getManagerTeamPerformanceDashboard({ tenantId: session.tenantId }, session)
  ]);

  return (
    <EssManagerPerformanceShell
      teamDashboard={teamDashboard}
      templateProps={{
        initialPerformanceReviews,
        initialTemplates,
        ownerPath: 'manager'
      }}
    />
  );
}
