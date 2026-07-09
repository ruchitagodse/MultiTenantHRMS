import { redirect } from 'next/navigation';
import { ModulePlaceholder } from '@/components/ui/module-placeholder';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { resolveHireCapabilities } from '@/modules/hire';

export default async function EssHirePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const capabilities = await resolveHireCapabilities(session);

  if (!capabilities.canAccessHireOperations) {
    redirect('/ess');
  }

  return (
    <ModulePlaceholder
      label="Hire"
      title="Hire workspace"
      subtitle="Recruitment, onboarding, contracts, and hire finance operations will run here for employees with Hire module access."
      nextStep="Start the Hire foundation slice, then add masters and recruitment workflows on top of this role-gated workspace."
    />
  );
}
