import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function TenantLeavePage() {
  return (
    <ModulePlaceholder
      label="Leave"
      title="Leave management"
      subtitle="Leave flows will sit on top of employee, holiday, and notification rules as the next operational slice develops."
      nextStep="Finish holiday configuration and employee readiness first so leave policies and requests have the right base data."
      primaryHref="/app/employees"
      primaryLabel="Review employees"
    />
  );
}
