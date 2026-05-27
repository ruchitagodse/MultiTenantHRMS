import { ScrumProjectRouteShell } from '@/components/scrum/scrum-project-route-shell';

type ProjectLayoutProps = {
  children: React.ReactNode;
  params: Promise<{
    projectId: string;
  }>;
};

export default async function EssProjectLayout({ children, params }: ProjectLayoutProps) {
  const { projectId } = await params;
  return (
    <>
      {children}
      <ScrumProjectRouteShell projectId={projectId} />
    </>
  );
}
