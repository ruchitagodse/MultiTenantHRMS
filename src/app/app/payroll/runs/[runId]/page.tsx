import { PayrollRunDetailWorkspace } from '@/components/tenant/payroll-run-detail-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getPayrollRunDetail } from '@/modules/payroll-management';

type PayrollRunDetailPageProps = {
  params: Promise<{
    runId: string;
  }>;
};

export default async function PayrollRunDetailPage({ params }: PayrollRunDetailPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { runId } = await params;
  const run = await getPayrollRunDetail(runId, session);

  return <PayrollRunDetailWorkspace initialRun={run} />;
}
