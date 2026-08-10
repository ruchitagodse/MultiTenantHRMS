import { ExitSettlementWorkspace } from '@/components/tenant/exit-settlement-workspace';

export default async function ExitSettlementPage({ params }: { params: Promise<{ exitCaseId: string }> }) {
  return <ExitSettlementWorkspace exitCaseId={(await params).exitCaseId} />;
}
