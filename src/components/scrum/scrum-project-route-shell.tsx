'use client';

import { ScrumProjectsWorkspaceView } from '@/components/scrum/scrum-projects-workspace';

type ScrumProjectRouteMode =
  | 'detail'
  | 'settings'
  | 'members'
  | 'backlog'
  | 'sprints'
  | 'board'
  | 'reports';

type ScrumProjectRouteShellProps = {
  projectId: string;
  mode?: ScrumProjectRouteMode;
};

export function ScrumProjectRouteShell({ projectId, mode = 'detail' }: ScrumProjectRouteShellProps) {
  return (
    <ScrumProjectsWorkspaceView
      key={`${projectId}:${mode}`}
      initialProjectId={projectId}
      mode={mode}
    />
  );
}
