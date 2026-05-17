import { ScrumProjectsWorkspaceView } from '@/components/scrum/scrum-projects-workspace';

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectBacklogPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  return <ScrumProjectsWorkspaceView initialProjectId={projectId} mode="backlog" />;
}
