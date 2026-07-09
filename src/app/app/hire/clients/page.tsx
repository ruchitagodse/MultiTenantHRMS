import { HireClientsManager } from '@/components/hire/hire-clients-manager';
import { PageHeader } from '@/components/ui/workspace-primitives';

export default function HireClientsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Clients"
        subtitle="Manage client accounts, SPOCs, locations, billing defaults, and round-plan defaults for Hire."
      />
      <HireClientsManager />
    </div>
  );
}
