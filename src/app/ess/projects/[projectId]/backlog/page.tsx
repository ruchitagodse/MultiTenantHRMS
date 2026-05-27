import { redirect } from 'next/navigation';

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectBacklogPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  redirect(`/ess/projects/${projectId}`);
}
