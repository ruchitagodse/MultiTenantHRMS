import { HireCandidatesManager } from '@/components/hire/hire-candidates-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireCandidatesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Candidates"
        subtitle="Source candidates, keep duplicate controls visible, and link profiles to requisitions."
      />
      <HireCandidatesManager />
    </div>
  );
}
