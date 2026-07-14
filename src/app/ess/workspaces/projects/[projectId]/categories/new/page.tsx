import { CreateCategoryForm } from '@/components/workspaces/workspace-create-forms';

export default async function NewEssWorkspaceCategoryPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <CreateCategoryForm apiBase="/api/ess/workspaces" returnBase="/ess/workspaces" projectId={projectId} />;
}
