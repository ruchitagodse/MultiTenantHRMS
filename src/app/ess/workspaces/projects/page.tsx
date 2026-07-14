import { EssWorkspaceProjects } from '@/components/workspaces/ess-workspace-lists';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';
import { getWorkspaceProjectsView } from '@/modules/workspaces';

export default async function EssWorkspaceProjectsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [context, response] = await Promise.all([getEssPortalContext(session), getWorkspaceProjectsView(session)]);
  return <EssWorkspaceProjects projects={response.data} isManager={context.isManager}/>;
}
