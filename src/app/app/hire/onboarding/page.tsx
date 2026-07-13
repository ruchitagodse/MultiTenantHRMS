import { HireOnboardingManager } from '@/components/hire/hire-onboarding-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireOnboardingPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Onboarding"
        subtitle="Track accepted offers through pre-joining, documents, joining, induction, and asset handoff."
      />
      <HireOnboardingManager />
    </div>
  );
}
