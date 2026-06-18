import { AssetMasterManager } from '@/components/tenant/asset-master-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { listAssetsPage } from '@/modules/asset-management';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export const dynamic = 'force-dynamic';

export default async function TenantSettingsAssetsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialResponse = await listAssetsPage(session.tenantId, session, {
    status: 'all',
    page: 1,
    pageSize: 10,
    sortBy: 'updatedAt',
    sortDirection: 'desc'
  });

  return (
    <TenantSettingsWorkspace
      currentKey="assets"
      title="Asset Master"
      subtitle="Manage tenant-scoped asset records and keep them ready for employee allocation."
      showSectionIntro={false}
    >
      <AssetMasterManager initialResponse={initialResponse} />
    </TenantSettingsWorkspace>
  );
}
