import { ScrumProjectsWorkspace } from '@/components/scrum/scrum-projects-workspace';

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectSettingsPage({ params }: ProjectPageProps) {
  const { projectId } = await params;

  return <ScrumProjectsWorkspace initialProjectId={projectId} mode="settings" />;
}
