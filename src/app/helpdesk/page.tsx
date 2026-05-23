import { redirect } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function HelpdeskRouteBridgePage() {
  const session = assertTenantSession(await getCurrentServerSession());

  if (session.role === 'tenant_admin') {
    redirect('/app/helpdesk');
  }

  redirect('/ess/helpdesk');
}
