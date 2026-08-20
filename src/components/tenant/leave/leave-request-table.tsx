import { memo, type ReactNode } from 'react';
import { TableLoading } from '@/components/ui/table-loading';
import { formatDisplayDate, type DateDisplaySettings } from '@/shared/config/date-display';

type RequestRow = {
  id: string;
  createdAt: string;
  startDateKey: string;
  endDateKey: string;
  status: string;
  accounting: { totalDays: number };
  employee: { displayName: string; employeeCode: string | null } | null;
};

type LeaveRequestTableProps = {
  requests: RequestRow[];
  page: number;
  pageSize: number;
  loading?: boolean;
  dateDisplaySettings: DateDisplaySettings;
  getStatusClassName: (status: string) => string;
  viewIcon: ReactNode;
  onView: (request: RequestRow) => void;
};

export const LeaveRequestTable = memo(function LeaveRequestTable({
  requests,
  page,
  pageSize,
  loading = false,
  dateDisplaySettings,
  getStatusClassName,
  viewIcon,
  onView
}: LeaveRequestTableProps) {
  return (
    <div className="table-shell relative">
      <TableLoading pending={loading} />
      <div className="table-grid-header lg:grid-cols-[0.35fr_1.35fr_0.8fr_0.95fr_1fr_1fr_0.85fr_0.9fr_0.8fr]">
        <span>#</span><span>Employee</span><span>Code</span><span>Applied</span><span>Start date</span><span>End date</span><span>Total leave</span><span>Final status</span><span>View</span>
      </div>
      {requests.length === 0 ? (
        <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No leave requests match your current filters.</div>
      ) : requests.map((request, index) => (
        <div key={request.id} className="table-grid-row items-center lg:grid-cols-[0.35fr_1.35fr_0.8fr_0.95fr_1fr_1fr_0.85fr_0.9fr_0.8fr]">
          <div className="text-sm font-semibold text-[color:var(--text-soft)]"><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] lg:hidden">#</span>{(page - 1) * pageSize + index + 1}</div>
          <div className="min-w-0"><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Employee</span><p className="text-sm font-semibold text-slate-900">{request.employee?.displayName ?? 'Employee'}</p></div>
          <div><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Code</span><p className="text-sm font-semibold text-slate-900">{request.employee?.employeeCode ?? '-'}</p></div>
          <div className="text-sm text-slate-700"><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Applied</span>{formatDisplayDate(request.createdAt, '--', dateDisplaySettings)}</div>
          <div className="text-sm text-slate-700"><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Start date</span>{formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)}</div>
          <div className="text-sm text-slate-700"><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">End date</span>{formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)}</div>
          <div className="text-sm font-semibold text-slate-700"><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Total leave</span>{request.accounting.totalDays}</div>
          <div><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Final status</span><span className={getStatusClassName(request.status)}>{request.status}</span></div>
          <div><span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">View</span><button type="button" onClick={() => onView(request)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--border)] bg-white text-slate-700 transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--surface-muted)]" aria-label={`View leave request for ${request.employee?.displayName ?? 'employee'}`}>{viewIcon}</button></div>
        </div>
      ))}
    </div>
  );
});
