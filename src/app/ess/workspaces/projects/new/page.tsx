import { CreateProjectForm } from '@/components/workspaces/workspace-create-forms';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listWorkspaceProjectCreationClients, listWorkspaceTaskAssignableEmployees } from '@/modules/workspaces';
export default async function NewEssWorkspaceProjectPage() {
    const session = assertTenantSession(await getCurrentServerSession());
    const [clients, employees] = await Promise.all([listWorkspaceProjectCreationClients(session), listWorkspaceTaskAssignableEmployees(session)]);
    return <CreateProjectForm
        apiBase="/api/ess/workspaces"
        returnBase="/ess/workspaces"
        managerRequired={false}
        clients={clients.map((item) => ({ id: item.id, label: `${item.clientCode} - ${item.displayName}` }))} managers={employees.map((item) => ({ id: item.id, label: item.displayName }))} />;
}
