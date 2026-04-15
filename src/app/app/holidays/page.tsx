import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function TenantHolidaysPage() {
  return (
    <ModulePlaceholder
      label="Holidays"
      title="Holiday setup"
      subtitle="Tenant-wide and department-specific holiday rules will live here once the next operations module begins."
      nextStep="Departments are already available, so the next implementation step is holiday configuration with department-first precedence."
      primaryHref="/app/departments"
      primaryLabel="Review departments"
    />
  );
}
