import { HelpdeskWorkspace } from '@/components/helpdesk/helpdesk-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getHelpdeskWorkspaceData } from '@/modules/helpdesk';

export default async function EssHelpdeskPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getHelpdeskWorkspaceData(
    {
      tenantId: session.tenantId,
      view: 'own'
    },
    session
  );

  return (
    <HelpdeskWorkspace
      mode="employee"
      title="My Helpdesk Tickets"
      description="Create and track your own support tickets, add replies, upload attachments, and close resolved requests."
      initialData={initialData}
    />
  );
}
