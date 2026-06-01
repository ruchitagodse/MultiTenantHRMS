import { ScrumProjectRouteShell } from '@/components/scrum/scrum-project-route-shell';

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectBoardPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  return <ScrumProjectRouteShell projectId={projectId} mode="board" />;
}
