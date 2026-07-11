import { CreateActivityForm } from '@/components/workspaces/workspace-create-forms';
export default async function NewEssWorkspaceActivityPage({ params }: { params: Promise<{ projectId: string }> }) { return <CreateActivityForm apiBase="/api/ess/workspaces" returnBase="/ess/workspaces" projectId={(await params).projectId}/>; }
