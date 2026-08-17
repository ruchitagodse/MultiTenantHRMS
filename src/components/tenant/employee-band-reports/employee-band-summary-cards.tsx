import { StatCard } from '@/components/ui/workspace-primitives';
import type { ReportSummary } from './employee-band-report-types';

export type EmployeeBandKpi = keyof ReportSummary;

export function EmployeeBandSummaryCards({
  summary,
  selected,
  onSelect
}: {
  summary: ReportSummary;
  selected: EmployeeBandKpi | null;
  onSelect: (kpi: EmployeeBandKpi) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
      <StatCard label="Total bands" value={summary.totalBands} hint="Show all bands in the headcount report." tone="brand" onClick={() => { onSelect('totalBands'); }} selected={selected === 'totalBands'} />
      <StatCard label="Active bands" value={summary.activeBands} hint="Show active bands available for assignment." tone="success" onClick={() => { onSelect('activeBands'); }} selected={selected === 'activeBands'} />
      <StatCard label="Assigned employees" value={summary.assignedEmployees} hint="Show employees currently linked to a band." tone="success" onClick={() => { onSelect('assignedEmployees'); }} selected={selected === 'assignedEmployees'} />
      <StatCard label="Unassigned employees" value={summary.unassignedEmployees} hint="Show employees who need a band assignment." tone="warning" onClick={() => { onSelect('unassignedEmployees'); }} selected={selected === 'unassignedEmployees'} />
      <StatCard label="Movement events" value={summary.movementEvents} hint="Open assignment movement history." tone="neutral" onClick={() => { onSelect('movementEvents'); }} selected={selected === 'movementEvents'} />
    </div>
  );
}

