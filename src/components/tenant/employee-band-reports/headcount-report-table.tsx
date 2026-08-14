import { EmployeeBandReportPagination } from './employee-band-report-pagination';
import { TableLoading } from '@/components/ui/table-loading';
import type { HeadcountRow, PaginationState } from './employee-band-report-types';
import { formatMoney, formatRange } from './employee-band-report-formatters';

export function HeadcountReportTable({ rows, pagination, pending, onPageChange, onPageSizeChange }: {
  rows: HeadcountRow[];
  pagination: PaginationState;
  pending: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  return (
    <div>
      <div className="px-5 pb-4 pt-5">
        <h2 className="text-base font-semibold text-slate-900">Headcount by band</h2>
        <p className="mt-1 text-sm text-[color:var(--text-muted)]">Current employee counts by employee band.</p>
      </div>
      <div className="relative">
        <div className={`table-shell overflow-x-auto transition-opacity ${pending ? 'opacity-50' : ''}`}>
        <table className="min-w-full text-sm">
          <thead><tr><th className="w-20 px-4 py-3 text-left font-semibold">Sr. No.</th>{['Band', 'Description', 'Salary guidance', 'Experience', 'Grade', 'Employees', 'Status'].map((heading) => <th key={heading} className="px-4 py-3 text-left font-semibold">{heading}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-[color:var(--text-muted)]">No employee-band headcount rows match the current filters.</td></tr> : rows.map((row, index) => <tr key={row.id} className="border-t border-[color:var(--border)]">
              <td className="px-4 py-4 text-[color:var(--text-muted)]">{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
              <td className="px-4 py-4"><p className="font-semibold text-slate-900">{row.code}</p><p className="text-[color:var(--text-muted)]">{row.name}</p></td>
              <td className="px-4 py-4 text-[color:var(--text-muted)]">{row.description ?? 'No description'}</td>
              <td className="px-4 py-4 text-[color:var(--text-muted)]">{formatMoney(row.minSalary)} to {formatMoney(row.maxSalary)}</td>
              <td className="px-4 py-4 text-[color:var(--text-muted)]">{formatRange(row.minExperienceYears, row.maxExperienceYears, ' yrs')}</td>
              <td className="px-4 py-4 text-[color:var(--text-muted)]">{[row.gradeCode, row.gradeName].filter(Boolean).join(' - ') || 'Not set'}</td>
              <td className="px-4 py-4 text-slate-900">{row.currentEmployeeCount}</td>
              <td className="px-4 py-4"><span className={row.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>{row.status}</span></td>
            </tr>)}
          </tbody>
        </table>
        </div>
        <TableLoading pending={pending} />
      </div>
      <EmployeeBandReportPagination pagination={pagination} pending={pending} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
    </div>
  );
}
