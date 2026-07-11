import { EssWorkspaces } from '@/components/workspaces/ess-workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { getWorkspaceProjectsView } from '@/modules/workspaces';

export default async function EssWorkspacesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [context, response] = await Promise.all([getEssPortalContext(session), getWorkspaceProjectsView(session)]);
  return <EssWorkspaces projects={response.data} isManager={context.isManager} directReportsCount={context.directReportsCount}/>;
}
