import { ScrumProjectRouteShell } from '@/components/scrum/scrum-project-route-shell';

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectReportsPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  return <ScrumProjectRouteShell projectId={projectId} mode="reports" />;
}
