import { WorkspaceClients } from '@/components/workspaces/workspace-client-list';
import { getWorkspaceClientsView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceClientsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const response = await getWorkspaceClientsView(session);
  return <WorkspaceClients clients={response.data} />;
}
