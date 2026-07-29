import { redirect } from 'next/navigation';
import { HireClientsManager } from '@/components/hire/hire-clients-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireClientsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canManageHireClients && !capabilities.isTenantAdmin) {
    redirect('/app/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Clients"
        subtitle="Manage client accounts, SPOCs, locations, and default configurations."
      />
      <HireClientsManager />
    </div>
  );
}
