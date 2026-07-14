import { EssWorkspaceClients } from '@/components/workspaces/ess-workspace-lists';
import { getWorkspaceClientsView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function EssWorkspaceClientsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const response = await getWorkspaceClientsView(session);
  return <EssWorkspaceClients clients={response.data}/>;
}
