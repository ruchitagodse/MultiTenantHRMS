import { WorkspaceClientDetail } from '@/components/workspaces/workspace-ui';
import { getWorkspaceClientView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

export default async function WorkspaceClientDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ clientId: string }>;
  searchParams: Promise<{ updated?: string }>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const response = await getWorkspaceClientView((await params).clientId, session);
  return <WorkspaceClientDetail response={response} canEdit={session.role === 'tenant_admin'} successMessage={(await searchParams).updated === '1' ? 'Client changes saved.' : null} />;
}
