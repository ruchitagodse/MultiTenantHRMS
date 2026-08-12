import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';
import { TableLoading } from '@/components/ui/table-loading';
import { ExternalLink } from 'lucide-react';
import type { CelebrationRow } from './birthday-types';

type CelebrationPageSize = 10 | 25 | 50;

const getCelebrationLabel = (row: CelebrationRow) => {
  if (row.celebrationType === 'work_anniversary') {
    return row.yearsCompleted
      ? `${String(row.yearsCompleted)} year${row.yearsCompleted === 1 ? '' : 's'} work anniversary`
      : 'Work anniversary';
  }

  return 'Birthday';
};

export function CelebrationTable({ rows, emptyText, pending, page, pageSize, onPageChange, onPageSizeChange }: { rows: CelebrationRow[]; emptyText: string; pending: boolean; page: number; pageSize: CelebrationPageSize; onPageChange: (page: number) => void; onPageSizeChange: (pageSize: CelebrationPageSize) => void }) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <>
    <div className={`relative transition-opacity ${pending ? 'opacity-50' : ''}`}>
      <div className="table-shell">
      <table className="w-full min-w-[64rem] table-fixed text-sm">
        <colgroup>
          <col className="w-[26%]" /><col className="w-[16%]" /><col className="w-[14%]" />
          <col className="w-[18%]" /><col className="w-[14%]" /><col className="w-[12%]" />
        </colgroup>
        <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
          <tr>
            <th className="whitespace-nowrap px-5 py-3.5">Employee</th>
            <th className="whitespace-nowrap px-5 py-3.5">Celebration</th>
            <th className="whitespace-nowrap px-5 py-3.5">Date</th>
            <th className="whitespace-nowrap px-5 py-3.5">Department</th>
            <th className="whitespace-nowrap px-5 py-3.5">Office</th>
            <th className="whitespace-nowrap px-5 py-3.5">Job title</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--border)]">
          {rows.length === 0 ? (
            <tr><td colSpan={6} className="px-5 py-12 text-center text-[color:var(--text-muted)]">{emptyText}</td></tr>
          ) : visibleRows.map((row) => (
            <tr key={`${row.celebrationType ?? 'birthday'}-${row.employeeId}`} className="align-middle">
              <td className="px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <EmployeeAvatar displayName={row.displayName} profilePhotoUrl={row.profilePhotoUrl} className="h-10 w-10 shrink-0 text-xs" />
                  <div className="min-w-0">
                    <a href={`/app/employees/${row.employeeId}`} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 truncate font-semibold text-slate-900 hover:underline">
                      <span className="truncate">{row.displayName}</span>
                      <ExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                    {row.employeeCode ? <p className="text-xs text-[color:var(--text-muted)]">{row.employeeCode}</p> : null}
                  </div>
                </div>
              </td>
              <td className="px-5 py-4"><span className={row.celebrationType === 'work_anniversary' ? 'status-pill-success' : 'status-pill-warning'}>{getCelebrationLabel(row)}</span></td>
              <td className="px-5 py-4"><p className="font-semibold text-slate-900">{row.birthdayLabel}</p><p className="text-xs text-[color:var(--text-muted)]">{row.isToday ? 'Today' : `${String(row.daysUntil)} day${row.daysUntil === 1 ? '' : 's'}`}</p></td>
              <td className="break-words px-5 py-4 text-[color:var(--text-muted)]">{row.department?.name ?? 'Not linked'}</td>
              <td className="break-words px-5 py-4 text-[color:var(--text-muted)]">{row.office ?? 'Not linked'}</td>
              <td className="break-words px-5 py-4 text-[color:var(--text-muted)]">{row.jobTitle ?? 'Not set'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <TableLoading pending={pending} />
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
      <span>Page {page} of {totalPages} · {rows.length} celebrations</span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">Page size<select value={pageSize} disabled={pending} className="control-input w-auto" onChange={(event) => { onPageSizeChange(Number(event.target.value) as CelebrationPageSize); }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label>
        <button type="button" className="btn-secondary" disabled={pending || page <= 1} onClick={() => { onPageChange(page - 1); }}>Previous</button>
        <button type="button" className="btn-secondary" disabled={pending || page >= totalPages} onClick={() => { onPageChange(page + 1); }}>Next</button>
      </div>
    </div>
    </>
  );
}
