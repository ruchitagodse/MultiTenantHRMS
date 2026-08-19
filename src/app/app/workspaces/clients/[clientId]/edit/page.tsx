import { EditWorkspaceClientForm } from '@/components/workspaces/workspace-client-edit-form';
import { getWorkspaceClientView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { redirect } from 'next/navigation';

export default async function EditWorkspaceClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const session = assertTenantSession(await getCurrentServerSession());
  if (session.role !== 'tenant_admin') redirect(`/app/workspaces/clients/${clientId}`);
  const response = await getWorkspaceClientView(clientId, session);
  return <EditWorkspaceClientForm client={response.data} />;
}
