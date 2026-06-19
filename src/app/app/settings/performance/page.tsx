import { PerformanceSettingsManager } from '@/components/tenant/performance-settings-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listPerformanceReviewColumns,
  listPerformanceReviewDefinitions
} from '@/modules/performance-settings';

type PerformanceReviewColumnList = Awaited<
  ReturnType<typeof listPerformanceReviewColumns>
>;

export default async function TenantSettingsPerformancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialPerformanceReviews = await listPerformanceReviewDefinitions(
    session.tenantId,
    session
  );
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
      subtitle="Start the new performance review design here by defining tenant-scoped performance reviews, their owners, and the columns that later templates and review instances will reuse."
      showSectionIntro={false}
    >
      <PerformanceSettingsManager
        initialPerformanceReviews={initialPerformanceReviews}
        initialSelectedPerformanceReviewId={initialSelectedPerformanceReviewId}
        initialReviewColumns={initialReviewColumns}
      />
    </TenantSettingsWorkspace>
  );
}
