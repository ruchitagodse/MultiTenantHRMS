import { PerformanceTemplatePrepareWorkspace } from '@/components/tenant/performance-template-prepare-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getPerformanceReviewTemplatePreparation } from '@/modules/performance-settings';

export default async function TenantWorkPerformancePreparePage({
  params
}: {
  params: Promise<{ performanceReviewTemplateId: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { performanceReviewTemplateId } = await params;
  const initialPreparation = await getPerformanceReviewTemplatePreparation(
    {
      tenantId: session.tenantId,
      ownerPath: 'hr',
      performanceReviewTemplateId
    },
    session
  );

  return (
    <PerformanceTemplatePrepareWorkspace
      initialPreparation={initialPreparation}
      ownerPath="hr"
    />
  );
}
