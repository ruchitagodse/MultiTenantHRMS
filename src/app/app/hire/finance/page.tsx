import { redirect } from 'next/navigation';
import { HireFinanceManager } from '@/components/hire/hire-finance-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function AppHireFinancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canRunHireFinance && !capabilities.isTenantAdmin) {
    redirect('/app/hire');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Finance"
        subtitle="Manage invoice approvals, dispatching, payments, and credit notes."
      />
      <HireFinanceManager />
    </div>
  );
}
