import { AssetCategoryMasterManager } from '@/components/tenant/asset-category-master-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { listAssetCategories } from '@/modules/asset-categories';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function TenantSettingsAssetCategoriesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialCategories = await listAssetCategories(session.tenantId, session, {
    includeArchived: true
  });

  return (
    <TenantSettingsWorkspace
      currentKey="asset-categories"
      title="Asset Category Master"
      subtitle="Define governed asset categories, lock identifier rules, and keep legacy assets compatible during migration."
      showSectionIntro={false}
    >
      <AssetCategoryMasterManager initialCategories={initialCategories} />
    </TenantSettingsWorkspace>
  );
}
