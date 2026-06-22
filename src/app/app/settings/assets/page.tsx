import { AssetSettingsTabs } from '@/components/tenant/asset-settings-tabs';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { listAssetCategories } from '@/modules/asset-categories';
import { listAssetsPage, listAssetSpaces } from '@/modules/asset-management';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listVendors } from '@/modules/vendor-master';

export const dynamic = 'force-dynamic';

export default async function TenantSettingsAssetsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialAssets, initialVendors, initialCategories, initialSpaces] = await Promise.all([
    listAssetsPage(session.tenantId, session, {
      status: 'all',
      page: 1,
      pageSize: 10,
      sortBy: 'updatedAt',
      sortDirection: 'desc'
    }),
    listVendors(session.tenantId, session, {
      includeArchived: true
    }),
    listAssetCategories(session.tenantId, session, {
      includeArchived: true
    }),
    listAssetSpaces(session.tenantId, session, {
      includeArchived: true
    })
  ]);

  return (
    <TenantSettingsWorkspace
      currentKey="assets"
      title="Asset Settings"
      subtitle="Manage vendor, asset category, common space, and asset master records from one consolidated settings workspace."
      showSectionIntro={false}
    >
      <AssetSettingsTabs
        initialAssets={initialAssets}
        initialVendors={initialVendors}
        initialCategories={initialCategories}
        initialSpaces={initialSpaces}
      />
    </TenantSettingsWorkspace>
  );
}
