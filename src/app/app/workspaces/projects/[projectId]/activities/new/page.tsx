import { CreateActivityForm } from '@/components/workspaces/workspace-create-forms';
export default async function NewWorkspaceActivityPage({ params }: { params: Promise<{ projectId: string }> }) { return <CreateActivityForm apiBase="/api/tenant/workspaces" returnBase="/app/workspaces" projectId={(await params).projectId}/>; }
