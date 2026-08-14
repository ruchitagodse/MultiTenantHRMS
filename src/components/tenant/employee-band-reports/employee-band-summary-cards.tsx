import { StatCard } from '@/components/ui/workspace-primitives';
import type { ReportSummary } from './employee-band-report-types';

export function EmployeeBandSummaryCards({ summary }: { summary: ReportSummary }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
      <StatCard label="Total bands" value={summary.totalBands} hint="Bands in this reporting view." tone="brand" />
      <StatCard label="Active bands" value={summary.activeBands} hint="Active bands available for assignment." tone="success" />
      <StatCard label="Assigned employees" value={summary.assignedEmployees} hint="Employees linked to a band." tone="success" />
      <StatCard label="Unassigned employees" value={summary.unassignedEmployees} hint="Employees without a current band." tone="warning" />
      <StatCard label="Movement events" value={summary.movementEvents} hint="Assignment changes in the filter set." tone="neutral" />
    </div>
  );
}

