import { HelpdeskWorkspace } from '@/components/helpdesk/helpdesk-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getHelpdeskWorkspaceData } from '@/modules/helpdesk';

export default async function TenantHelpdeskPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await getHelpdeskWorkspaceData(
    {
      tenantId: session.tenantId,
      view: 'all'
    },
    session
  );

  return (
    <HelpdeskWorkspace
      mode="tenant_admin"
      title="Helpdesk Queue"
      description="Review and manage all tenant helpdesk tickets, including replies, statuses, priorities, and activity timeline."
      initialData={initialData}
    />
  );
}
