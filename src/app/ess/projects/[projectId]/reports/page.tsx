import { ScrumReportsWorkspace } from '@/components/scrum/reports/scrum-reports-workspace';

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectReportsPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  return <ScrumReportsWorkspace projectId={projectId} />;
}
