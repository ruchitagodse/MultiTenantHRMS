import { HireReportsManager } from '@/components/hire/hire-reports-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireReportsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Reports"
        subtitle="Measure funnel conversion and delivery speed across requisitions, clients, and recruiter ownership."
      />
      <HireReportsManager />
    </div>
  );
}
