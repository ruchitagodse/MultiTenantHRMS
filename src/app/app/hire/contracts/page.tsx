import { HireContractsManager } from '@/components/hire/hire-contracts-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireContractsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Contracts"
        subtitle="Monitor contractor placements, current terms, conversion eligibility, and post-joining commercial status."
      />
      <HireContractsManager />
    </div>
  );
}
