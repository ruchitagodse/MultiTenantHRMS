import { redirect } from 'next/navigation';
import { HireOnboardingManager } from '@/components/hire/hire-onboarding-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireOnboardingPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (
    !capabilities.canManageHireOnboarding &&
    !capabilities.canManageHireRecruitment &&
    !capabilities.isTenantAdmin
  ) {
    redirect('/app/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Onboarding"
        subtitle="Accepted offers, pre-joining status, BGV readiness, and full/light handoff tracking."
      />
      <HireOnboardingManager />
    </div>
  );
}
