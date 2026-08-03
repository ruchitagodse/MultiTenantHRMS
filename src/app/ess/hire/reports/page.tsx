import { redirect } from 'next/navigation';
import { HireReportsManager } from '@/components/hire/hire-reports-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function EssHireReportsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canAccessHireOperations) {
    redirect('/ess/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Reports"
        subtitle="Role-scoped view of hiring funnel conversion, SLA delivery speeds, and contract/placement metrics."
      />
      <HireReportsManager isEss={true} />
    </div>
  );
}
