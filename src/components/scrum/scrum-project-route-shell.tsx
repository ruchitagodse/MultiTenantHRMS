'use client';

import { ScrumProjectsWorkspaceView } from '@/components/scrum/scrum-projects-workspace';

type ScrumProjectRouteShellProps = {
  projectId: string;
};

export function ScrumProjectRouteShell({ projectId }: ScrumProjectRouteShellProps) {
  return (
    <ScrumProjectsWorkspaceView
      key={projectId}
      initialProjectId={projectId}
      mode="detail"
    />
  );
}
