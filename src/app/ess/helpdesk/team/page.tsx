import { HelpdeskWorkspace } from '@/components/helpdesk/helpdesk-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getHelpdeskWorkspaceData } from '@/modules/helpdesk';

export default async function EssManagerHelpdeskPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getHelpdeskWorkspaceData(
    {
      tenantId: session.tenantId,
      view: 'team'
    },
    session
  );

  return (
    <HelpdeskWorkspace
      mode="manager"
      title="Team Helpdesk Tickets"
      description="View and reply to tickets raised by your direct reports, with latest updates and activity history."
      initialData={initialData}
    />
  );
}
