import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function AppHirePage() {
  return (
    <ModulePlaceholder
      label="Hire governance"
      title="Hire"
      subtitle="Tenant-wide Hire configuration, oversight, access correction, and governance controls will live here."
      nextStep="Configure module access, seed Hire masters, then continue into recruitment and onboarding workflows."
      primaryHref="/app/hire/settings/masters"
      primaryLabel="Manage masters"
    />
  );
}
