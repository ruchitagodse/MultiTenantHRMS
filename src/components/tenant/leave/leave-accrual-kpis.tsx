import { StatCard } from '@/components/ui/workspace-primitives';

type AccrualKpisProps = {
  considered: number;
  eligible: number;
  processed: number;
  notApplicable: number;
  failed: number;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
};

export function LeaveAccrualKpis({
  considered,
  eligible,
  processed,
  notApplicable,
  failed,
  statusFilter,
  onStatusFilterChange
}: AccrualKpisProps) {
  return (
    <div className="grid gap-4 xl:grid-cols-5">
      <StatCard label="Considered" value={considered} hint="Employees included in this preview." tone="brand" onClick={() => onStatusFilterChange('all')} selected={statusFilter === 'all'} />
      <StatCard label="Eligible" value={eligible} hint="Employees eligible for accrual." tone="success" onClick={() => onStatusFilterChange('eligible')} selected={statusFilter === 'eligible'} />
      <StatCard label="Processed" value={processed} hint="Employees successfully processed." tone="success" onClick={() => onStatusFilterChange('processed')} selected={statusFilter === 'processed'} />
      <StatCard label="Not applicable" value={notApplicable} hint="Employees excluded from accrual." tone="neutral" onClick={() => onStatusFilterChange('not_applicable')} selected={statusFilter === 'not_applicable'} />
      <StatCard label="Failed" value={failed} hint="Employees that need attention." tone="warning" onClick={() => onStatusFilterChange('failed')} selected={statusFilter === 'failed'} />
    </div>
  );
}
