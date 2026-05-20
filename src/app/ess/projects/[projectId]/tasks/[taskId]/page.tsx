import { ScrumProjectsWorkspaceView } from '@/components/scrum/scrum-projects-workspace';

type ProjectTaskPageProps = {
  params: Promise<{
    projectId: string;
    taskId: string;
  }>;
};

export default async function EssProjectTaskPage({ params }: ProjectTaskPageProps) {
  const { projectId, taskId } = await params;
  return <ScrumProjectsWorkspaceView initialProjectId={projectId} initialTaskId={taskId} mode="task" />;
}
