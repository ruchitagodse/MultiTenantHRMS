import { redirect } from 'next/navigation';
import { HireContractsManager } from '@/components/hire/hire-contracts-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireContractsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canManageHireContracts && !capabilities.isTenantAdmin) {
    redirect('/app/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Contracts"
        subtitle="Review contractor deployments, current terms, conversion readiness, and key commercial data."
      />
      <HireContractsManager />
    </div>
  );
}
