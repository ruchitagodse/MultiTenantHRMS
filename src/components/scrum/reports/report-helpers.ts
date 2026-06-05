import type { ScrumReportSection } from './report-types';

export const scrumReportSections: ScrumReportSection[] = [
  {
    id: 'executive',
    label: 'Executive',
    description: 'Project health summary and quick links.'
  },
  {
    id: 'sprint_health',
    label: 'Sprint Health',
    description: 'Current sprint commitment, progress, and blockers.'
  },
  {
    id: 'burndown',
    label: 'Burndown',
    description: 'Ideal vs actual remaining sprint scope.'
  },
  {
    id: 'velocity',
    label: 'Velocity',
    description: 'Completed sprint delivery trend and commitment reliability.'
  },
  {
    id: 'team_load',
    label: 'Team Load',
    description: 'Capacity, utilization, and workload distribution by member.'
  },
  {
    id: 'blockers',
    label: 'Blockers',
    description: 'Blocked work requiring follow-up.'
  },
  {
    id: 'forecast',
    label: 'Forecast',
    description: 'Advisory outlook from backlog and velocity.'
  }
];

export const formatPercent = (value: number) => `${String(value)}%`;
