import { redirect } from 'next/navigation';
import { HireCandidatesManager } from '@/components/hire/hire-candidates-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireCandidatesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canManageHireRecruitment && !capabilities.isTenantAdmin) {
    redirect('/app/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Candidates"
        subtitle="Recruiter workspace for candidate sourcing and requisition linking."
      />
      <HireCandidatesManager />
    </div>
  );
}
