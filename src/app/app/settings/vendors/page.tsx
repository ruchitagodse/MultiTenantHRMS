import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { VendorMasterManager } from '@/components/tenant/vendor-master-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listVendors } from '@/modules/vendor-master';

export default async function TenantSettingsVendorsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialVendors = await listVendors(session.tenantId, session, {
    includeArchived: true
  });

  return (
    <TenantSettingsWorkspace
      currentKey="vendors"
      title="Vendor Master"
      subtitle="Manage tenant-scoped vendor identity and keep asset references consistent during and after migration."
      showSectionIntro={false}
    >
      <VendorMasterManager initialVendors={initialVendors} />
    </TenantSettingsWorkspace>
  );
}
