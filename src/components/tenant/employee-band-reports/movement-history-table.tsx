import Link from 'next/link';
import { EmployeeBandReportPagination } from './employee-band-report-pagination';
import { TableLoading } from '@/components/ui/table-loading';
import type { MovementRow, PaginationState } from './employee-band-report-types';
import { formatDate } from './employee-band-report-formatters';

export function MovementHistoryTable({ rows, pagination, pending, onPageChange, onPageSizeChange }: {
  rows: MovementRow[];
  pagination: PaginationState;
  pending: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  return (
    <div>
      <div className="px-5 pb-4 pt-5">
        <h2 className="text-base font-semibold text-slate-900">Band movement history</h2>
        <p className="mt-1 text-sm text-[color:var(--text-muted)]">Historical assignment changes derived from employee-band assignment lineage.</p>
      </div>
      <div className="relative">
        <div className={`table-shell overflow-x-auto transition-opacity ${pending ? 'opacity-50' : ''}`}><table className="min-w-full text-sm">
        <thead><tr><th className="w-20 px-4 py-3 text-left font-semibold">Sr. No.</th>{['Employee', 'Previous band', 'Current band', 'Effective dates', 'Reason'].map((heading) => <th key={heading} className="px-4 py-3 text-left font-semibold">{heading}</th>)}</tr></thead>
        <tbody>{rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-10 text-center text-[color:var(--text-muted)]">No band movement rows match the current filters.</td></tr> : rows.map((row, index) => <tr key={row.id} className="border-t border-[color:var(--border)]">
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
          <td className="px-4 py-4"><Link href={`/app/employees/${row.employee.id}`} className="font-semibold text-slate-900 no-underline">{row.employee.displayName}</Link><p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.employee.employeeCode ?? 'No code'} / {row.employee.email}</p></td>
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{row.previousEmployeeBand ? `${row.previousEmployeeBand.code} - ${row.previousEmployeeBand.name}` : 'Initial assignment'}</td>
          <td className="px-4 py-4"><p className="font-semibold text-slate-900">{row.employeeBand.code}</p><p className="text-[color:var(--text-muted)]">{row.employeeBand.name}</p></td>
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{formatDate(row.effectiveFrom)} to {formatDate(row.effectiveTo)}</td>
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{row.reason ?? 'No reason recorded'}</td>
        </tr>)}</tbody>
        </table></div>
        <TableLoading pending={pending} />
      </div>
      <EmployeeBandReportPagination pagination={pagination} pending={pending} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
    </div>
  );
}
