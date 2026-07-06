import { PayrollSettingsTabs } from '@/components/tenant/payroll-settings-tabs';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listPayrollAssignmentOverviews,
  listSalaryComponents,
  listSalaryStructures
} from '@/modules/payroll-management';

export const dynamic = 'force-dynamic';

export default async function SettingsPayrollPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialComponents, initialStructures, initialAssignments] = await Promise.all([
    listSalaryComponents(session.tenantId, session),
    listSalaryStructures(session.tenantId, session),
    listPayrollAssignmentOverviews(session.tenantId, session)
  ]);

  return (
    <TenantSettingsWorkspace
      currentKey="payroll"
      title="Payroll Settings"
      subtitle="Manage salary components and salary structures from one payroll settings workspace."
      showSectionIntro={false}
    >
      <PayrollSettingsTabs
        initialComponents={initialComponents}
        initialStructures={initialStructures}
        initialStructureComponents={initialComponents}
        initialAssignments={initialAssignments}
      />
    </TenantSettingsWorkspace>
  );
}
