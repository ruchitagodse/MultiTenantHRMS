import { ModulePlaceholder } from '@/components/ui/module-placeholder';

export default function EssLeavePage() {
  return (
    <ModulePlaceholder
      label="Leave"
      title="Employee leave workspace"
      subtitle="Leave requests, history, and manager-facing review entry will live here inside the shared ESS workspace."
      nextStep="Implement employee leave submission first, then layer manager approval entry into the same ESS flow."
      primaryHref="/ess"
      primaryLabel="Back to home"
    />
  );
}
