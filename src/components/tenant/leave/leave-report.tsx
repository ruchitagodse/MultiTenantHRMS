'use client';

import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

type Month = {
  key: string;
  label: string;
  paidDays: number;
  lopDays: number;
  totalDays: number;
  clDays: number;
  slDays: number;
  plDays: number;
  breakdownStatus: 'not_applicable' | 'reconstructed' | 'unavailable';
  breakdownReason: string | null;
};
type Bucket = { name: string; code: string; entitlement: number; remaining: number };
type Transaction = { date: string; type: string; amount: number; paidDays: number; lopDays: number; reason: string | null; request: { leaveType: string; startDate: string; endDate: string; status: string } | null };
type Employee = { id: string; displayName: string; email: string; employeeCode: string | null; joinDate: string | null; employmentStatus: string; department: { name: string | null } | null; entitlement: number; remaining: number; hasUnsplitHistoricalAllocation?: boolean; buckets: Bucket[]; months: Month[]; transactions?: Transaction[] };
const colors = ['#4f46e5', '#f59e0b', '#059669'];
const day = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
const reportStatus = (employee: Employee, lopDays: number) => {
  if (employee.remaining < 0 || lopDays >= 2) return 'red' as const;
  if (lopDays > 0) return 'yellow' as const;
  return 'green' as const;
};
const reportStatusLabel = (employee: Employee, lopDays: number) => {
  if (employee.remaining < 0) return 'Negative balance';
  if (lopDays >= 2) return 'LOP alert';
  if (lopDays > 0) return 'LOP warning';
  return 'Within balance';
};

function BucketBar({ bucket, index }: { bucket: Bucket; index: number }) {
  const used = Math.max(0, bucket.entitlement - bucket.remaining);
  const width = bucket.entitlement ? Math.min(100, used / bucket.entitlement * 100) : 0;
  return <div className="min-w-28"><p className="text-sm font-bold">{day(used)} <span className="text-xs font-normal text-slate-400">of {day(bucket.entitlement)} left</span></p><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: colors[index % colors.length] }} /></div><p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">{bucket.name}</p></div>;
}

function MonthlyLeaveChart({
  monthsData,
  selectedMonth,
  onSelect
}: {
  monthsData: Month[];
  selectedMonth: number;
  onSelect: (month: number) => void;
}) {
  const month = monthsData[selectedMonth];
  const unavailable = month.breakdownStatus === 'unavailable';

  return <div className="mt-8">
    <p className="section-label">Monthly time off</p>
    <div className="mt-4 overflow-x-auto">
      <div className="flex h-48 min-w-[720px] items-end gap-2 border-b px-1">
        {monthsData.map((currentMonth, index) => {
          const active = index === selectedMonth;
          const segments = [
            { label: 'CL/SL', days: currentMonth.clDays + currentMonth.slDays },
            { label: 'PL', days: currentMonth.plDays },
            { label: 'LOP', days: currentMonth.lopDays }
          ].filter((segment) => segment.days > 0);
          const alertColor = currentMonth.totalDays === 0 ? 'bg-gray-300' : currentMonth.lopDays >= 2 ? 'bg-red-500' : currentMonth.lopDays > 0 ? 'bg-yellow-500' : 'bg-green-500';
          const alertTextColor = currentMonth.lopDays > 0 && currentMonth.lopDays < 2 ? 'text-slate-900' : 'text-white';

          return <button
            key={currentMonth.key}
            type="button"
            aria-label={`${currentMonth.label} leave details: ${day(currentMonth.totalDays)} days; CL/SL ${day(currentMonth.clDays + currentMonth.slDays)}, PL ${day(currentMonth.plDays)}, LOP ${day(currentMonth.lopDays)}`}
            aria-pressed={active}
            className={`flex min-w-[42px] flex-1 flex-col items-center gap-2 rounded-lg px-0.5 outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-500 ${active ? 'bg-indigo-50/70' : 'hover:bg-slate-50'}`}
            onClick={() => onSelect(index)}
          >
            <span className="flex h-36 w-full items-end rounded-t-lg bg-slate-100">
              {currentMonth.totalDays > 0 ? <span className={`flex w-full flex-col justify-end overflow-hidden rounded-t-lg ${alertColor}`} style={{ height: `${Math.min(100, currentMonth.totalDays * 14)}%` }}>
                {segments.map((segment, segmentIndex) => <span key={segment.label} title={`${segment.label}: ${day(segment.days)} days`} className={`flex w-full items-center justify-center overflow-hidden whitespace-nowrap px-0.5 text-[8px] font-bold leading-none ${alertTextColor} ${segmentIndex > 0 ? 'border-t border-white/80' : ''}`} style={{ height: `${segment.days / currentMonth.totalDays * 100}%` }}>{segment.label}</span>)}
              </span> : null}
            </span>
            <strong className="text-sm">{day(currentMonth.totalDays)}</strong>
            <span className="text-xs text-slate-500">{currentMonth.label}</span>
          </button>;
        })}
      </div>
    </div>
    <p className="mt-3 text-xs text-slate-500">Sections show CL/SL, PL and LOP. Bar colour shows the LOP alert: green none, yellow 0.5–1, red 2+. Half-days are counted as 0.5.</p>
    <div className="mt-4 rounded-xl border border-[color:var(--border)] bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-slate-900">{month.label} Leave Details</p>
        <span className="text-sm font-semibold text-slate-700">{day(month.totalDays)} days</span>
      </div>
      {unavailable ? <p className="mt-3 text-sm text-amber-800">Monthly leave-type breakdown is unavailable for this historical record.</p> : <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600"><span><strong className="text-slate-900">CL/SL:</strong> {day(month.clDays + month.slDays)}</span><span><strong className="text-slate-900">PL:</strong> {day(month.plDays)}</span><span><strong className="text-slate-900">LOP:</strong> {day(month.lopDays)}</span><span className="text-xs text-slate-500">{month.breakdownStatus === 'reconstructed' ? 'Reconstructed from attendance rules.' : 'No leave recorded for this month.'}</span></div>}
    </div>
  </div>;
}

export function LeaveReport() {
  const today = new Date();
  const [year, setYear] = useState(today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1);
  const [periodMode, setPeriodMode] = useState<'financial_year' | 'to_date'>('financial_year');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('active');
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const filterQuery = useMemo(() => { const query = new URLSearchParams({ year: String(year), period: periodMode }); if (search.trim()) query.set('search', search.trim()); if (department) query.set('department', department); if (employmentStatus) query.set('employmentStatus', employmentStatus); return query.toString(); }, [year, periodMode, search, department, employmentStatus]);
  useEffect(() => { let active = true; setLoading(true); setError(null); fetch(`/api/tenant/leave-report?${filterQuery}`, { credentials: 'include' }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message ?? 'Unable to load leave report'); return body; }).then((body) => { if (active) { setEmployees(body.employees); setSelected(null); setSelectedMonth(0); } }).catch((reason) => active && setError(reason instanceof Error ? reason.message : 'Unable to load leave report')).finally(() => active && setLoading(false)); return () => { active = false; }; }, [filterQuery]);
  useEffect(() => {
    const currentMonth = selected?.months.findIndex((month) => month.key === currentMonthKey) ?? -1;
    setSelectedMonth(currentMonth >= 0 ? currentMonth : 0);
  }, [selected?.id, selected?.months, currentMonthKey]);
  const totals = useMemo(() => employees.reduce((sum, employee) => ({ leave: sum.leave + employee.months.reduce((n, month) => n + month.totalDays, 0), lop: sum.lop + employee.months.reduce((n, month) => n + month.lopDays, 0), active: sum.active + (employee.months.find((month) => month.key === currentMonthKey)?.totalDays ? 1 : 0) }), { leave: 0, lop: 0, active: 0 }), [employees, currentMonthKey]);
  const selectedTimelineMonth = selected?.months[Math.min(selectedMonth, Math.max(0, (selected?.months.length ?? 1) - 1))] ?? null;
  const selectedTransactions = selectedTimelineMonth
    ? selected?.transactions?.filter((transaction) => transaction.date.slice(0, 7) === selectedTimelineMonth.key) ?? []
    : [];
  const individualExportHref = selected
    ? `/api/tenant/leave-report/export?${filterQuery}&employeeId=${encodeURIComponent(selected.id)}`
    : null;
  return <div className="space-y-5">
    <SectionCard title="Annual leave report" description={periodMode === 'to_date' ? 'Employee joining date to today. Click an employee to view their monthly report.' : `Apr ${year} – Mar ${year + 1} employee leave register. Click an employee to view their monthly report.`} actions={<div className="flex flex-wrap gap-2"><input className="w-40 rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" placeholder="Search employee" value={search} onChange={(event) => setSearch(event.target.value)} /><select className="rounded-xl border border-[color:var(--border)] bg-white px-3 py-2 text-sm" value={department} onChange={(event) => setDepartment(event.target.value)}><option value="">All departments</option>{Array.from(new Set(employees.map((employee) => employee.department?.name).filter((value): value is string => Boolean(value)))).map((value) => <option key={value}>{value}</option>)}</select><select className="rounded-xl border border-[color:var(--border)] bg-white px-3 py-2 text-sm" value={employmentStatus} onChange={(event) => setEmploymentStatus(event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="probation">Probation</option></select><select className="rounded-xl border border-[color:var(--border)] bg-white px-3 py-2 text-sm" value={periodMode} onChange={(event) => setPeriodMode(event.target.value as 'financial_year' | 'to_date')}><option value="financial_year">This financial year</option><option value="to_date">Joining date to today</option></select>{periodMode === 'financial_year' ? <select aria-label="Financial year" className="rounded-xl border border-[color:var(--border)] bg-white px-3 py-2 text-sm" value={year} onChange={(event) => setYear(Number(event.target.value))}>{Array.from({ length: 5 }, (_, index) => today.getFullYear() - 3 + index).map((value) => <option key={value} value={value}>{value}–{String(value + 1).slice(-2)}</option>)}</select> : null}<a className="btn-primary !py-2" href={`/api/tenant/leave-report/export?${filterQuery}`}>Export CSV</a></div>}>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['On leave this month', totals.active, 'employees', 'text-indigo-600'], ['Leave days taken', day(totals.leave), periodMode === 'to_date' ? 'since joining date' : `Apr ${year} – Mar ${year + 1}`, 'text-slate-900'], ['LOP days', day(totals.lop), 'payroll-impacting days', 'text-red-600'], ['Employees tracked', employees.length, 'active employees', 'text-amber-600']].map(([label, value, hint, color]) => <div key={label as string} className="rounded-2xl border border-[color:var(--border)] bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-slate-400">{label}</p><p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p><p className="mt-1 text-xs text-[color:var(--text-muted)]">{hint}</p></div>)}</div>
      {error ? <p className="feedback-error">{error}</p> : null}
      {loading ? <p className="py-10 text-center text-sm text-slate-500">Loading leave register…</p> : <div className="overflow-x-auto rounded-2xl border border-[color:var(--border)]"><table className="min-w-[1050px] w-full text-left"><thead className="border-b bg-slate-50"><tr className="text-[10px] font-bold uppercase tracking-[.1em] text-slate-400"><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Leave buckets</th><th className="px-4 py-3">Taken in {periodMode === 'to_date' ? 'range' : `FY ${year}–${String(year + 1).slice(-2)}`}</th><th className="px-4 py-3">This month</th><th className="px-4 py-3">LOP</th><th className="px-4 py-3">Status</th></tr></thead><tbody>{employees.map((employee) => { const current = employee.months.find((month) => month.key === currentMonthKey) ?? { totalDays: 0, label: 'Current month' }; const all = employee.months.reduce((sum, month) => sum + month.totalDays, 0); const lop = employee.months.reduce((sum, month) => sum + month.lopDays, 0); const state = reportStatus(employee, lop); return <tr key={employee.id} className="cursor-pointer border-b last:border-0 hover:bg-slate-50" onClick={() => setSelected(employee)}><td className="px-4 py-4"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">{employee.displayName.split(/\s+/).slice(0, 2).map((name) => name[0]).join('')}</span><div><p className="font-semibold text-slate-900">{employee.displayName}</p><p className="mt-1 text-xs text-slate-500">{employee.department?.name ?? employee.email}</p></div></div></td><td className="px-4 py-4"><div className="flex gap-4">{employee.buckets.length ? employee.buckets.map((bucket, index) => <BucketBar key={bucket.code} bucket={bucket} index={index} />) : <span className="text-sm text-slate-400">No balance bucket</span>}</div></td><td className="px-4 py-4"><strong className="text-lg">{day(all)}</strong><span className="ml-1 text-xs text-slate-500">days</span></td><td className="px-4 py-4"><strong>{current.totalDays ? `${day(current.totalDays)} days` : '—'}</strong><p className="text-xs text-slate-500">{current.totalDays ? current.label : 'No leave taken'}</p></td><td className="px-4 py-4"><span className={lop ? 'font-bold text-red-600' : 'text-slate-400'}>{lop ? `${day(lop)} days` : '—'}</span></td><td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${state === 'green' ? 'bg-emerald-50 text-emerald-700' : state === 'yellow' ? 'bg-amber-50 text-amber-700' : employee.remaining < 0 ? 'bg-red-100 text-red-800' : 'bg-red-50 text-red-700'}`}>{reportStatusLabel(employee, lop)}</span></td></tr>; })}</tbody></table></div>}
      {employees.some((employee) => employee.hasUnsplitHistoricalAllocation) ? <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Some historical monthly leave breakdowns could not be reconstructed from schedule and allocation data. Those months are marked unavailable rather than estimated.</p> : null}
    </SectionCard>
    {selected ? <>
      <button
        type="button"
        aria-label="Close leave report drawer"
        className="app-drawer-backdrop"
        onClick={() => setSelected(null)}
      />
      <aside className="app-drawer-panel">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="section-label">Annual leave report · {periodMode === 'to_date' ? 'Joining date to today' : `Apr ${year} – Mar ${year + 1}`}</p>
            <h2 className="mt-2 text-2xl font-semibold">Annual leave report</h2>
            <p className="mt-2 inline-flex rounded-lg bg-indigo-50 px-3 py-1 text-base font-bold text-indigo-800">{selected.displayName}</p>
            <p className="mt-2 text-sm text-slate-500">Combined balance: {day(selected.remaining)} of {day(selected.entitlement)} days remaining.</p>
          </div>
          <div className="flex items-center gap-2"><a className="btn-secondary !px-3" href={individualExportHref ?? undefined}>Export CSV</a><button type="button" className="btn-secondary !px-3" onClick={() => setSelected(null)}>Close</button></div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-slate-500">Employee ID</dt><dd className="font-semibold">{selected.employeeCode ?? '—'}</dd></div>
          <div><dt className="text-slate-500">Department</dt><dd className="font-semibold">{selected.department?.name ?? '—'}</dd></div>
          <div><dt className="text-slate-500">Joined</dt><dd className="font-semibold">{selected.joinDate ? new Date(selected.joinDate).toLocaleDateString() : '—'}</dd></div>
          <div><dt className="text-slate-500">Employment status</dt><dd className="font-semibold capitalize">{selected.employmentStatus?.replaceAll('_', ' ') ?? '—'}</dd></div>
        </dl>
        <div className="mt-8 grid grid-cols-3 gap-3">
          {[
            ['Paid leave', selected.months.reduce((sum, month) => sum + month.paidDays, 0), 'text-indigo-700 bg-indigo-50'],
            ['LOP', selected.months.reduce((sum, month) => sum + month.lopDays, 0), 'text-red-600 bg-red-50'],
            ['Remaining', selected.remaining, 'text-slate-900 bg-slate-50']
          ].map(([label, value, className]) => <div key={label as string} className={`rounded-xl p-3 ${className}`}><p className="text-xs text-slate-500">{label}</p><p className="text-xl font-bold">{day(value as number)}</p></div>)}
        </div>
        {selected.months.length ? <MonthlyLeaveChart monthsData={selected.months} selectedMonth={Math.min(selectedMonth, selected.months.length - 1)} onSelect={setSelectedMonth} /> : <p className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Joining date is unavailable, so a joining-date report cannot be shown for this employee.</p>}
        <div className="mt-8 space-y-4"><p className="section-label">Bucket balance</p>{selected.buckets.map((bucket, index) => <div key={bucket.code}><div className="flex justify-between text-sm"><span className="font-semibold">{bucket.name}</span><span>{day(bucket.remaining)} remaining of {day(bucket.entitlement)}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${bucket.entitlement ? Math.min(100, (bucket.entitlement - bucket.remaining) / bucket.entitlement * 100) : 0}%`, backgroundColor: colors[index % colors.length] }} /></div></div>)}</div>
        <div className="mt-8"><p className="section-label">Leave transaction history{selectedTimelineMonth ? ` · ${selectedTimelineMonth.label}` : ''}</p><div className="mt-3 space-y-2">{selectedTransactions.length ? selectedTransactions.map((transaction, index) => <div key={`${transaction.date}-${index}`} className="rounded-xl border border-[color:var(--border)] p-3 text-sm"><div className="flex justify-between gap-3"><strong className="capitalize">{transaction.type.replaceAll('_', ' ')}</strong><span className={transaction.amount < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-700'}>{transaction.amount > 0 ? '+' : ''}{day(transaction.amount)}</span></div><p className="mt-1 text-slate-600">{new Date(transaction.date).toLocaleDateString()} · {transaction.request ? `${transaction.request.leaveType} (${transaction.request.status})` : transaction.reason ?? 'Balance transaction'}</p><p className="mt-1 text-xs text-slate-500">Paid {day(transaction.paidDays)} · LOP {day(transaction.lopDays)}</p></div>) : <p className="text-sm text-slate-500">No leave balance transactions in the selected month.</p>}</div></div>
      </aside>
    </> : null}
  </div>;
}
