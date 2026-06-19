import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { InventoryManagementManager } from '@/components/tenant/inventory-management-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listInventoryItems } from '@/modules/inventory-management';

export const dynamic = 'force-dynamic';

export default async function TenantSettingsInventoryPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialInventoryItems = await listInventoryItems(session.tenantId, session, {
    includeArchived: true
  });

  return (
    <TenantSettingsWorkspace
      currentKey="inventory"
      title="Inventory"
      subtitle="Manage quantity-based stock records separately from asset lifecycle data."
      showSectionIntro={false}
    >
      <InventoryManagementManager initialInventoryItems={initialInventoryItems} />
    </TenantSettingsWorkspace>
  );
}
