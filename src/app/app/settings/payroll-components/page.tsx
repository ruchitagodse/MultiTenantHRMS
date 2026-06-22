import { PayrollComponentsManager } from '@/components/tenant/payroll-components-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listSalaryComponents } from '@/modules/payroll-management';

export default async function SettingsPayrollComponentsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await listSalaryComponents(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="payroll-components"
      title="Salary Components"
      subtitle="Configure reusable earnings and deductions for payroll setup."
      showSectionIntro={false}
    >
      <PayrollComponentsManager initialData={initialData} />
    </TenantSettingsWorkspace>
  );
}
