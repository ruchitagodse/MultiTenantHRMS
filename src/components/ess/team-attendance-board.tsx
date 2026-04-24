import Link from 'next/link';
import {
  PageHeader,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { getManagerTeamAttendanceSummary } from '@/modules/attendance';

type TeamAttendanceBoardProps = {
  data: NonNullable<Awaited<ReturnType<typeof getManagerTeamAttendanceSummary>>>;
};

export function TeamAttendanceBoard({ data }: TeamAttendanceBoardProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Manager view"
        title="Team attendance"
        subtitle="This view stays inside ESS and gives reporting managers a simple, real-time picture of direct-report attendance without creating a separate manager portal."
        actions={
          <Link href="/ess" className="btn-secondary no-underline">
            Back to home
          </Link>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Direct reports"
          value={data.summary.directReportsCount}
          hint="Current active direct reports in ESS scope."
          tone="brand"
        />
        <StatCard
          label="Marked today"
          value={data.summary.markedCount}
          hint="Employees who have at least one attendance session for today."
          tone="success"
        />
        <StatCard
          label="Active now"
          value={data.summary.activeCount}
          hint="Employees currently checked in or on a break."
          tone="brand"
        />
        <StatCard
          label="Pending"
          value={data.summary.pendingCount}
          hint="Direct reports without attendance marked yet today."
          tone="warning"
        />
      </div>

      <SectionCard
        title="Today's team attendance"
        description="Attendance state is resolved employee by employee using each direct report's schedule timezone and active schedule source."
      >
        <div className="table-shell">
          {data.reports.map((report) => (
            <div key={report.employeeId} className="table-row">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{report.displayName}</p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {report.designation ?? 'Designation not set'} - {report.office ?? 'Office not linked'}
                </p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {report.scheduleName} - {report.timezone}
                </p>
              </div>
              <div className="text-right text-sm text-[color:var(--text-muted)]">
                <p className="font-semibold text-slate-900">{report.attendanceLabel}</p>
                <p className="mt-1">{report.totalWorkedLabel}</p>
                <p className="mt-1">Business date: {report.businessDateKey}</p>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
