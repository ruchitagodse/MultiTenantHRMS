import { StatCard } from '@/components/ui/workspace-primitives';

type LeaveRequestKpisProps = {
  counts: {
    pendingCount: number;
    approvedCount: number;
    declinedCount: number;
    cancelledCount: number;
  };
  selectedStatus: string;
  onStatusSelect: (status: 'pending' | 'approved' | 'declined' | 'cancelled') => void;
};

export function LeaveRequestKpis({ counts, selectedStatus, onStatusSelect }: LeaveRequestKpisProps) {
  const cards = [
    ['Pending', counts.pendingCount, 'Requests waiting for tenant-admin review.', 'warning', 'pending'],
    ['Approved', counts.approvedCount, 'Requests already approved.', 'success', 'approved'],
    ['Declined', counts.declinedCount, 'Requests declined and kept in history.', 'neutral', 'declined'],
    ['Cancelled', counts.cancelledCount, 'Requests cancelled and kept in history.', 'neutral', 'cancelled']
  ] as const;

  return (
    <div className="grid gap-4 xl:grid-cols-4">
      {cards.map(([label, value, hint, tone, status]) => (
        <StatCard
          key={status}
          label={label}
          value={value}
          hint={hint}
          tone={tone}
          onClick={() => onStatusSelect(status)}
          selected={selectedStatus === status}
        />
      ))}
    </div>
  );
}
