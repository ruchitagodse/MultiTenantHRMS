import { HireFinanceManager } from '@/components/hire/hire-finance-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireFinancePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Finance"
        subtitle="Track fee events and invoices raised from hire operations, starting with conversion-driven billing."
      />
      <HireFinanceManager />
    </div>
  );
}
