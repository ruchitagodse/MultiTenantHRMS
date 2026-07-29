import { redirect } from 'next/navigation';
import { HireMastersManagerV2 } from '@/components/hire/hire-masters-manager-v2';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listHireMasterRegistry, resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireMastersPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canManageHireMasters && !capabilities.isTenantAdmin) {
    redirect('/app/hire');
  }

  const registry = listHireMasterRegistry();

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire settings"
        title="Hire masters"
        subtitle="Manage Hire-specific configuration lists independently from core HR setup."
      />
      <HireMastersManagerV2 registry={registry} />
    </div>
  );
}
