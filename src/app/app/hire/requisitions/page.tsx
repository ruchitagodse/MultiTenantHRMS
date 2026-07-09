import { HireRequisitionsManager } from '@/components/hire/hire-requisitions-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireRequisitionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Requisitions"
        subtitle="Create and manage internal and external hiring requirements with skills and round plans."
      />
      <HireRequisitionsManager />
    </div>
  );
}
