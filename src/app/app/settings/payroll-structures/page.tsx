import { PayrollStructuresManager } from '@/components/tenant/payroll-structures-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listSalaryComponents, listSalaryStructures } from '@/modules/payroll-management';

export default async function SettingsPayrollStructuresPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialStructures, initialComponents] = await Promise.all([
    listSalaryStructures(session.tenantId, session),
    listSalaryComponents(session.tenantId, session)
  ]);

  return (
    <TenantSettingsWorkspace
      currentKey="payroll-structures"
      title="Salary Structures"
      subtitle="Build structure-wise salary mappings with amount and percentage component rules."
      showSectionIntro={false}
    >
      <PayrollStructuresManager
        initialStructures={initialStructures}
        initialComponents={initialComponents}
      />
    </TenantSettingsWorkspace>
  );
}
