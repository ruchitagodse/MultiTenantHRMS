import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';
import Link from 'next/link';
import { TableLoading } from '@/components/ui/table-loading';
import type { BirthdayPagination, CelebrationReadinessRecord } from '@/modules/birthdays';
import { ExternalLink } from 'lucide-react';

export function StatusPill({ complete, completeLabel, missingLabel }: { complete: boolean; completeLabel: string; missingLabel: string }) {
  return <span className={complete ? 'status-pill-success' : 'status-pill-warning'}>{complete ? completeLabel : missingLabel}</span>;
}

export function ReadinessTable({ rows, onView, onManage, pending, pagination, onPageChange, onPageSizeChange }: { rows: CelebrationReadinessRecord[]; onView: (row: CelebrationReadinessRecord) => void; onManage: (row: CelebrationReadinessRecord) => void; pending: boolean; pagination: BirthdayPagination; onPageChange: (page: number) => void; onPageSizeChange: (pageSize: 10 | 25 | 50) => void }) {
  return (
    <>
    <div className={`relative transition-opacity ${pending ? 'opacity-50' : ''}`}>
      <div className="table-shell">
      <table className="w-full min-w-[68rem] table-fixed text-sm">
        <colgroup><col className="w-[7%]" /><col className="w-[32%]" /><col className="w-[31%]" /><col className="w-[18%]" /><col className="w-[12%]" /></colgroup>
        <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
          <tr><th className="whitespace-nowrap px-5 py-3.5">Sr. No.</th><th className="whitespace-nowrap px-5 py-3.5">Employee</th><th className="whitespace-nowrap px-5 py-3.5">Profile readiness</th><th className="whitespace-nowrap px-5 py-3.5">Card images</th><th className="whitespace-nowrap px-5 py-3.5 text-right">Action</th></tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--border)]">
          {rows.length === 0 ? <tr><td colSpan={5} className="px-5 py-12 text-center text-[color:var(--text-muted)]">No employees found for these filters.</td></tr> : rows.map((row, index) => (
            <tr key={row.employeeId} className="align-top">
              <td className="px-5 py-4 text-[color:var(--text-muted)]">{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
              <td className="px-5 py-4"><div className="flex items-center gap-3"><EmployeeAvatar displayName={row.displayName} profilePhotoUrl={row.profilePhotoUrl} className="h-11 w-11 shrink-0 text-xs" /><div><Link href={`/app/employees/${row.employeeId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-slate-900 underline-offset-2 hover:underline">{row.displayName}<ExternalLink size={14} aria-hidden="true" /></Link><p className="mt-0.5 text-xs text-[color:var(--text-muted)]">{[row.jobTitle, row.department?.name].filter(Boolean).join(' / ') || 'No work context'}</p>{row.employeeCode ? <p className="text-xs text-[color:var(--text-muted)]">{row.employeeCode}</p> : null}</div></div></td>
              <td className="px-5 py-4"><div className="flex flex-wrap gap-2"><StatusPill complete={row.hasProfilePhoto} completeLabel="Photo added" missingLabel="Missing photo" /><StatusPill complete={row.hasBirthday} completeLabel="DOB added" missingLabel="Missing DOB" /><StatusPill complete={row.hasJoinDate} completeLabel="Join date added" missingLabel="Missing join date" /></div></td>
              <td className="px-5 py-4"><div className="flex flex-wrap gap-2"><StatusPill complete={Boolean(row.birthdayCard)} completeLabel="Birthday uploaded" missingLabel="Birthday missing" /><StatusPill complete={Boolean(row.anniversaryCard)} completeLabel="Anniversary uploaded" missingLabel="Anniversary missing" /></div></td>
              <td className="px-5 py-4 text-right"><div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={pending} onClick={() => { onView(row); }}>View details</button><button type="button" className="btn-primary px-3 py-1.5 text-xs" disabled={pending} onClick={() => { onManage(row); }}>Manage cards</button></div></td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <TableLoading pending={pending} />
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
      <span>Page {pagination.page} of {pagination.totalPages} · {pagination.totalCount} employees</span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          Page size
          <select value={pagination.pageSize} disabled={pending} className="control-input w-auto" onChange={(event) => { onPageSizeChange(Number(event.target.value) as 10 | 25 | 50); }}>
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </label>
        <button type="button" className="btn-secondary" disabled={pending || pagination.page <= 1} onClick={() => { onPageChange(pagination.page - 1); }}>Previous</button>
        <button type="button" className="btn-secondary" disabled={pending || pagination.page >= pagination.totalPages} onClick={() => { onPageChange(pagination.page + 1); }}>Next</button>
      </div>
    </div>
    </>
  );
}
