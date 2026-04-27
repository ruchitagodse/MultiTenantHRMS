import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function PlatformRolesPage() {
  return (
    <ModulePlaceholder
      label="Platform roles"
      title="Role orchestration"
      subtitle="Platform roles and multi-actor governance will live here as the control surface expands."
      nextStep="Define the platform role matrix, then add route-level access and admin maintenance screens."
      primaryHref="/platform"
      primaryLabel="Back to dashboard"
    />
  );
}
