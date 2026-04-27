import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function PlatformGovernancePage() {
  return (
    <ModulePlaceholder
      label="Audit and governance"
      title="Platform governance"
      subtitle="Audit trails, tenant lifecycle controls, and governance workflows will be staged into this route."
      nextStep="Implement audit views and stronger platform governance actions after the core tenant and employee modules are complete."
      primaryHref="/platform"
      primaryLabel="Back to dashboard"
    />
  );
}
