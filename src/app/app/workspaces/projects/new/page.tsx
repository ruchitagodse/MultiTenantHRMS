import { CreateProjectForm } from '@/components/workspaces/workspace-create-forms';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listWorkspaceAssignableEmployees, listWorkspaceClients } from '@/modules/workspaces';
export default async function NewWorkspaceProjectPage() { const session = assertTenantSession(await getCurrentServerSession()); const [clients, employees] = await Promise.all([listWorkspaceClients(session), listWorkspaceAssignableEmployees(session)]); return <CreateProjectForm apiBase="/api/tenant/workspaces" returnBase="/app/workspaces" managerRequired clients={clients.filter((item) => item.status !== 'archived').map((item) => ({ id: item.id, label: `${item.clientCode} - ${item.displayName}` }))} managers={employees.map((item) => ({ id: item.id, label: item.displayName }))}/>; }
