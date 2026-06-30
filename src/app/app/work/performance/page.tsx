import { HrPerformanceShell } from '@/components/tenant/hr-performance-shell';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getHrPerformanceDashboard,
  listPerformanceReviewDefinitions,
  listPerformanceReviewTemplates
} from '@/modules/performance-settings';

export default async function TenantWorkPerformancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialPerformanceReviews, initialTemplates, hrDashboard] = await Promise.all([
    listPerformanceReviewDefinitions(session.tenantId, session),
    listPerformanceReviewTemplates(
      {
        tenantId: session.tenantId,
        ownerPath: 'hr',
        visibilityScope: 'all'
      },
      session
    ),
    getHrPerformanceDashboard({ tenantId: session.tenantId }, session)
  ]);

  return (
    <HrPerformanceShell
      hrDashboard={hrDashboard}
      templateProps={{
        initialPerformanceReviews,
        initialTemplates,
        ownerPath: 'hr'
      }}
    />
  );
}
