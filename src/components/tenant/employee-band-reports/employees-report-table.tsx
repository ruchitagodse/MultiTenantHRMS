import Link from 'next/link';
import { EmployeeBandReportPagination } from './employee-band-report-pagination';
import { TableLoading } from '@/components/ui/table-loading';
import type { EmployeeRow, PaginationState } from './employee-band-report-types';
import { employeeStatusLabel } from './employee-band-report-formatters';

export function EmployeesReportTable({ rows, pagination, pending, onPageChange, onPageSizeChange }: {
  rows: EmployeeRow[];
  pagination: PaginationState;
  pending: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  return (
    <div>
      <div className="px-5 pb-4 pt-5">
        <h2 className="text-base font-semibold text-slate-900">Employees by band</h2>
        <p className="mt-1 text-sm text-[color:var(--text-muted)]">Current employee assignments grouped through the employee-band lens.</p>
      </div>
      <div className="relative">
        <div className={`table-shell overflow-x-auto transition-opacity ${pending ? 'opacity-50' : ''}`}><table className="min-w-full text-sm">
        <thead><tr><th className="w-20 px-4 py-3 text-left font-semibold">Sr. No.</th>{['Employee', 'Band', 'Department', 'Office', 'Job title', 'Status'].map((heading) => <th key={heading} className="px-4 py-3 text-left font-semibold">{heading}</th>)}</tr></thead>
        <tbody>{rows.length === 0 ? <tr><td colSpan={7} className="px-4 py-10 text-center text-[color:var(--text-muted)]">No employees match the current filters.</td></tr> : rows.map((row, index) => <tr key={row.id} className="border-t border-[color:var(--border)]">
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
          <td className="px-4 py-4"><Link href={`/app/employees/${row.id}`} className="font-semibold text-slate-900 no-underline">{row.displayName}</Link><p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.employeeCode ?? 'No code'} / {row.email}</p></td>
          <td className="px-4 py-4">{row.employeeBand ? <><p className="font-semibold text-slate-900">{row.employeeBand.code}</p><p className="text-[color:var(--text-muted)]">{row.employeeBand.name}</p></> : <span className="text-[color:var(--text-muted)]">Unassigned</span>}</td>
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{row.department?.name ?? 'Not set'}</td>
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{row.office ?? 'Not set'}</td>
          <td className="px-4 py-4 text-[color:var(--text-muted)]">{row.designation ?? 'Not set'}</td>
          <td className="px-4 py-4"><span className="status-pill-neutral">{employeeStatusLabel(row.employeeStatus)}</span></td>
        </tr>)}</tbody>
        </table></div>
        <TableLoading pending={pending} />
      </div>
      <EmployeeBandReportPagination pagination={pagination} pending={pending} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
    </div>
  );
}
