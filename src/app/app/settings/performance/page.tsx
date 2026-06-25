import { PerformanceSettingsManager } from '@/components/tenant/performance-settings-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  getPerformancePeriodSettings,
  listPerformanceReviewScoreBands,
  listPerformanceReviewColumns,
  listPerformanceReviewDefinitions
} from '@/modules/performance-settings';

type PerformanceReviewColumnList = Awaited<
  ReturnType<typeof listPerformanceReviewColumns>
>;

export default async function TenantSettingsPerformancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [
    initialPerformancePeriodSettings,
    initialPerformanceReviews,
    initialScoreBands
  ] = await Promise.all([
    getPerformancePeriodSettings(session.tenantId, session),
    listPerformanceReviewDefinitions(session.tenantId, session),
    listPerformanceReviewScoreBands(session.tenantId, session)
  ]);
  let initialSelectedPerformanceReviewId: string | null = null;
  let initialReviewColumns: PerformanceReviewColumnList = [];

  for (const performanceReview of initialPerformanceReviews) {
    const reviewColumns = await listPerformanceReviewColumns(
      performanceReview.id,
      session.tenantId,
      session
    );

    if (!initialSelectedPerformanceReviewId) {
      initialSelectedPerformanceReviewId = performanceReview.id;
      initialReviewColumns = reviewColumns;
    }

    if (reviewColumns.length > 0) {
      initialSelectedPerformanceReviewId = performanceReview.id;
      initialReviewColumns = reviewColumns;
      break;
    }
  }

  return (
    <TenantSettingsWorkspace
      currentKey="performance"
      title="Performance Review"
      subtitle="Start the new settings-first Performance Review design here by defining tenant-scoped performance reviews, their owners, and the reusable columns that later template and review flows will use."
      showSectionIntro={false}
    >
      <PerformanceSettingsManager
        initialPerformancePeriodSettings={initialPerformancePeriodSettings}
        initialPerformanceReviews={initialPerformanceReviews}
        initialSelectedPerformanceReviewId={initialSelectedPerformanceReviewId}
        initialReviewColumns={initialReviewColumns}
        initialScoreBands={initialScoreBands}
        showTemplateSection={false}
      />
    </TenantSettingsWorkspace>
  );
}
