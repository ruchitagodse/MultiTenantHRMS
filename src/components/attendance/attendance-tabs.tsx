import Link from 'next/link';

type AttendanceTabsProps = {
  active: 'attendance' | 'audit';
};

export function AttendanceTabs({ active }: AttendanceTabsProps) {
  return (
    <nav className="flex flex-wrap gap-1 border-b border-[color:var(--border)]" aria-label="Attendance sections" role="tablist">
      <Link href="/app/attendance" role="tab" aria-selected={active === 'attendance'} aria-current={active === 'attendance' ? 'page' : undefined} className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${active === 'attendance' ? 'border-slate-950 text-slate-950' : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'}`}>
        Attendance
      </Link>
      <Link href="/app/attendance/audit" role="tab" aria-selected={active === 'audit'} aria-current={active === 'audit' ? 'page' : undefined} className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${active === 'audit' ? 'border-slate-950 text-slate-950' : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'}`}>
        Audit logs
      </Link>
    </nav>
  );
}
