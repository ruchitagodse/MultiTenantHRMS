import { redirect } from 'next/navigation';

type ProjectTaskPageProps = {
  params: Promise<{
    projectId: string;
    taskId: string;
  }>;
};

export default async function EssProjectTaskPage({ params }: ProjectTaskPageProps) {
  const { projectId } = await params;
  redirect(`/ess/projects/${projectId}`);
}
