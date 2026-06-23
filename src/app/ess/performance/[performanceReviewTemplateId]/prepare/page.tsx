import { redirect } from 'next/navigation';
import { PerformanceTemplatePrepareWorkspace } from '@/components/tenant/performance-template-prepare-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { getPerformanceReviewTemplatePreparation } from '@/modules/performance-settings';

export default async function EssManagerPerformancePreparePage({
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
  const initialPreparation = await getPerformanceReviewTemplatePreparation(
    {
      tenantId: session.tenantId,
      ownerPath: 'manager',
      performanceReviewTemplateId
    },
    session
  );

  return (
    <PerformanceTemplatePrepareWorkspace
      initialPreparation={initialPreparation}
      ownerPath="manager"
    />
  );
}
