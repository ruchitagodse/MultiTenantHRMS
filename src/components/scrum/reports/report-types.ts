import type { BurndownReport, ProjectWorkspace, Sprint, VelocityReport } from '../workspace/scrum-workspace.types';

export type ScrumReportSectionId =
  | 'executive'
  | 'sprint_health'
  | 'burndown'
  | 'velocity'
  | 'team_load'
  | 'blockers'
  | 'forecast';

export type ScrumReportSection = {
  id: ScrumReportSectionId;
  label: string;
  description: string;
};

export type ScrumReportWorkspaceData = {
  projectId: string;
  workspace: ProjectWorkspace;
  velocityReport: VelocityReport | null;
  burndownReport: BurndownReport | null;
  selectedSprint: Sprint | null;
};
