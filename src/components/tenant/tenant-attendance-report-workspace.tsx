'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  PageHeader,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { getTenantMonthlyAttendanceReportData } from '@/modules/attendance';

type TenantAttendanceReportWorkspaceProps = {
  data: Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>;
};

type AttendanceReportRow = TenantAttendanceReportWorkspaceProps['data']['rows'][number];

const toCsvValue = (value: string | number | null | undefined) =>
  `"${String(value ?? '').replaceAll('"', '""')}"`;

const formatNumber = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

const getStatusClassName = (code: string) => {
  switch (code) {
    case 'P':
      return 'bg-emerald-50 text-emerald-700';
    case 'PL':
      return 'bg-sky-50 text-sky-700';
    case 'HD':
      return 'bg-amber-50 text-amber-700';
    case 'LOP':
    case 'A':
      return 'bg-rose-50 text-rose-700';
    case 'WO':
    case 'NH':
      return 'bg-indigo-50 text-indigo-700';
    default:
      return 'bg-white text-slate-400';
  }
};

const getCellHref = (employeeId: string, dateKey: string, code: string) => {
  if (!code || code === 'WO' || code === 'NH') {
    return null;
  }

  if (code === 'PL' || code === 'LOP') {
    return `/app/employees/${employeeId}?tab=leave`;
  }

  const params = new URLSearchParams({
    employeeId,
    fromDate: dateKey,
    toDate: dateKey
  });

  return `/app/attendance?${params.toString()}`;
};

export function TenantAttendanceReportWorkspace({
  data
}: TenantAttendanceReportWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [month, setMonth] = useState(data.filters.month);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          data.rows
            .map((row) => row.departmentName?.trim())
            .filter((value): value is string => Boolean(value))
        )
      ).sort((left, right) => left.localeCompare(right)),
    [data.rows]
  );

  const visibleRows = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return data.rows.filter((row) => {
      const matchesSearch =
        !searchTerm ||
        row.displayName.toLowerCase().includes(searchTerm) ||
        (row.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
        (row.departmentName ?? '').toLowerCase().includes(searchTerm);
      const matchesDepartment = !department || row.departmentName === department;

      return matchesSearch && matchesDepartment;
    });
  }, [data.rows, department, search]);

  const totals = useMemo(
    () =>
      visibleRows.reduce(
        (summary, row) => ({
          workingDays: summary.workingDays + row.summary.workingDays,
          presentAdjustedLeaves:
            summary.presentAdjustedLeaves + row.summary.presentAdjustedLeaves,
          lop: summary.lop + row.summary.lop
        }),
        {
          workingDays: 0,
          presentAdjustedLeaves: 0,
          lop: 0
        }
      ),
    [visibleRows]
  );

  const applyMonth = () => {
    const params = new URLSearchParams();

    if (month) {
      params.set('month', month);
    }

    startTransition(() => {
      router.push(`/app/attendance/report?${params.toString()}`);
    });
  };

  const downloadCsv = (rows: AttendanceReportRow[]) => {
    const weekdayRow = [
      '',
      ...data.days.map((day) => day.weekday),
      'Working days',
      'Present + adjusted leaves',
      'LOP'
    ];
    const dayNumberRow = [
      'Employee Name',
      ...data.days.map((day) => day.dayNumber),
      '',
      '',
      ''
    ];
    const employeeRows = rows.map((row) => [
      row.displayName,
      ...row.cells.map((cell) => cell.code),
      row.summary.workingDays,
      formatNumber(row.summary.presentAdjustedLeaves),
      row.summary.lop
    ]);
    const spacerRow = [''];
    const legendHeader = ['Leave type', 'Meaning', 'Explanation'];
    const legendRows = data.legend.map((item) => [
      item.code,
      item.meaning,
      item.explanation
    ]);
    const csv = [
      weekdayRow,
      dayNumberRow,
      ...employeeRows,
      spacerRow,
      legendHeader,
      ...legendRows
    ]
      .map((row) => row.map(toCsvValue).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `attendance-report-${data.filters.month}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        label="Attendance"
        title="Attendance Report"
        subtitle={`Month-wise attendance matrix for ${data.filters.monthLabel}.`}
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              downloadCsv(visibleRows);
            }}
          >
            Export
          </button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Employees"
          value={visibleRows.length}
          hint="Employees visible after current filters."
          tone="brand"
        />
        <StatCard
          label="Working days"
          value={totals.workingDays}
          hint="Visible employee working-day cells excluding weekly offs and holidays."
          tone="neutral"
        />
        <StatCard
          label="Present + leaves"
          value={formatNumber(totals.presentAdjustedLeaves)}
          hint="P and PL count as 1. HD counts as 0.5."
          tone="success"
        />
        <StatCard
          label="LOP"
          value={totals.lop}
          hint="Visible loss-of-pay leave cells."
          tone="warning"
        />
      </div>

      <SectionCard
        title="Monthly attendance matrix"
        description="Daily attendance codes are shown exactly in the month-wise matrix format used for payroll review."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="month"
              value={month}
              onChange={(event) => {
                setMonth(event.target.value);
              }}
              className="control-input w-44"
            />
            <button
              type="button"
              className="btn-secondary"
              disabled={pending}
              onClick={applyMonth}
            >
              {pending ? 'Loading...' : 'Apply'}
            </button>
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
            placeholder="Search employees"
            className="control-input min-w-0"
          />
          <select
            value={department}
            onChange={(event) => {
              setDepartment(event.target.value);
            }}
            className="control-input min-w-0"
          >
            <option value="">All departments</option>
            {departments.map((departmentName) => (
              <option key={departmentName} value={departmentName}>
                {departmentName}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5 overflow-x-auto rounded-2xl border border-[color:var(--border)] bg-white">
          <table className="min-w-max border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-20 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-semibold text-slate-900">
                  &nbsp;
                </th>
                {data.days.map((day) => (
                  <th
                    key={`weekday-${day.dateKey}`}
                    className="border-b border-r border-[color:var(--border-soft)] px-3 py-2 text-center text-xs font-semibold text-[color:var(--text-muted)]"
                  >
                    {day.weekday}
                  </th>
                ))}
                <th className="border-b border-r border-[color:var(--border)] px-4 py-2 text-center text-xs font-semibold text-slate-900">
                  Working days
                </th>
                <th className="border-b border-r border-[color:var(--border)] px-4 py-2 text-center text-xs font-semibold text-slate-900">
                  Present + adjusted leaves
                </th>
                <th className="border-b border-[color:var(--border)] px-4 py-2 text-center text-xs font-semibold text-slate-900">
                  LOP
                </th>
              </tr>
              <tr>
                <th className="sticky left-0 z-20 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-semibold text-slate-900">
                  Employee Name
                </th>
                {data.days.map((day) => (
                  <th
                    key={`day-${day.dateKey}`}
                    className="border-b border-r border-[color:var(--border-soft)] px-3 py-2 text-center text-xs font-semibold text-slate-900"
                  >
                    {day.dayNumber}
                  </th>
                ))}
                <th className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                <th className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                <th className="border-b border-[color:var(--border)] bg-slate-50 px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={data.days.length + 4}
                    className="px-4 py-8 text-center text-[color:var(--text-muted)]"
                  >
                    No employees match the selected filters.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr key={row.employeeId}>
                    <th className="sticky left-0 z-10 min-w-52 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-medium text-slate-900">
                      <span className="block">{row.displayName}</span>
                      <span className="mt-1 block text-xs font-normal text-[color:var(--text-muted)]">
                        {[row.employeeCode, row.departmentName]
                          .filter((value): value is string => Boolean(value))
                          .join(' / ') || 'No department'}
                      </span>
                    </th>
                    {row.cells.map((cell) => (
                      <td
                        key={`${row.employeeId}-${cell.dateKey}`}
                        className={[
                          'h-11 min-w-11 border-b border-r border-[color:var(--border-soft)] px-2 text-center text-xs font-semibold',
                          getStatusClassName(cell.code)
                        ].join(' ')}
                      >
                        {(() => {
                          const href = getCellHref(row.employeeId, cell.dateKey, cell.code);

                          return href ? (
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg text-inherit no-underline transition hover:bg-white/80 hover:shadow-sm"
                              title={
                                cell.code === 'PL' || cell.code === 'LOP'
                                  ? 'Open employee leave details'
                                  : 'Open employee attendance detail'
                              }
                            >
                              {cell.code}
                            </a>
                          ) : (
                            cell.code
                          );
                        })()}
                      </td>
                    ))}
                    <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                      {row.summary.workingDays}
                    </td>
                    <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                      {formatNumber(row.summary.presentAdjustedLeaves)}
                    </td>
                    <td className="border-b border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                      {row.summary.lop}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Attendance code legend">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[color:var(--border)] text-left">
                <th className="px-4 py-3 font-semibold text-slate-900">Leave type</th>
                <th className="px-4 py-3 font-semibold text-slate-900">Meaning</th>
                <th className="px-4 py-3 font-semibold text-slate-900">Explanation</th>
              </tr>
            </thead>
            <tbody>
              {data.legend.map((item) => (
                <tr key={item.code} className="border-b border-[color:var(--border-soft)]">
                  <td className="px-4 py-3 font-semibold text-slate-900">{item.code}</td>
                  <td className="px-4 py-3 text-slate-800">{item.meaning}</td>
                  <td className="px-4 py-3 text-[color:var(--text-muted)]">
                    {item.explanation}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
