import { redirect } from 'next/navigation';
import { HireRequisitionsManager } from '@/components/hire/hire-requisitions-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireRequisitionsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canManageHireRecruitment && !capabilities.isTenantAdmin) {
    redirect('/app/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Requisitions"
        subtitle="Recruiter and Hiring Manager workspace for raising and tracking requisitions."
      />
      <HireRequisitionsManager />
    </div>
  );
}
