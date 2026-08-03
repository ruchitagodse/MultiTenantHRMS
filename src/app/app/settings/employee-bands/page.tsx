import { EmployeeBandManager } from '@/components/tenant/employee-band-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEmployeeBands } from '@/modules/employee-bands';

export default async function TenantSettingsEmployeeBandsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialEmployeeBands = await listEmployeeBands(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="employee-bands"
      title="Employee Bands"
      subtitle="Manage reusable employee bands for your tenant."
      showSectionIntro={false}
    >
      <EmployeeBandManager initialEmployeeBands={initialEmployeeBands} />
    </TenantSettingsWorkspace>
  );
}
