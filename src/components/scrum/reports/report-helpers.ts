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
    description: 'Completed sprint delivery trend.'
  },
  {
    id: 'predictability',
    label: 'Predictability',
    description: 'Committed vs completed sprint accuracy.'
  },
  {
    id: 'capacity',
    label: 'Capacity',
    description: 'Team availability and utilization.'
  },
  {
    id: 'workload',
    label: 'Workload',
    description: 'Remaining work distribution by member.'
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
