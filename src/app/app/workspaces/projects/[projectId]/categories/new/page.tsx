import { CreateCategoryForm } from '@/components/workspaces/workspace-create-forms';

export default async function NewWorkspaceCategoryPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <CreateCategoryForm apiBase="/api/tenant/workspaces" returnBase="/app/workspaces" projectId={projectId} />;
}
