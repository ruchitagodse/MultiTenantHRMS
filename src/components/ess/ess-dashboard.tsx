import Link from 'next/link';
import {
  InfoCard,
  PageHeader,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import type { EssDashboardData } from '@/modules/ess-portal';
import { formatDisplayDate } from '@/shared/config/date-display';

type EssDashboardProps = {
  data: EssDashboardData;
};

export function EssDashboard({ data }: EssDashboardProps) {
  const { employee, schedule, attendance, team } = data;
  const attendanceStateTone =
    attendance.state === 'on_break'
      ? 'bg-amber-100 text-amber-800'
      : attendance.state === 'active_session'
        ? 'bg-emerald-100 text-emerald-800'
        : attendance.state === 'completed'
          ? 'bg-slate-200 text-slate-700'
          : 'bg-slate-100 text-slate-700';

  return (
    <div className="space-y-6">
      <PageHeader
        label="ESS home"
        title={`Welcome back, ${employee.displayName}`}
        subtitle="This dashboard shows a lightweight, read-only attendance snapshot with your current day context."
      />

      <SplitPanel
        main={
          <div className="space-y-6">
            <section className="surface-card overflow-hidden">
              <div className="grid gap-6 border-b border-[color:var(--border)] p-6 lg:grid-cols-[1.15fr_0.85fr]">
                <div>
                  <div className="surface-muted mb-5 p-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-lg font-semibold text-slate-900">Attendance snippet</h3>
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${attendanceStateTone}`}
                      >
                        {attendance.label}
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                      {attendance.businessDateKey
                        ? `Business date: ${formatDisplayDate(attendance.businessDateKey)}`
                        : 'Business date: Not resolved'}
                    </p>
                    <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
                      <p className="rounded-xl bg-white/70 px-3 py-2 text-[color:var(--text-muted)]">
                        <strong className="text-slate-900">Break status:</strong>{' '}
                        {attendance.state === 'on_break' ? 'On break' : 'No active break'}
                      </p>
                      <p className="rounded-xl bg-white/70 px-3 py-2 text-[color:var(--text-muted)]">
                        <strong className="text-slate-900">Checked-in status:</strong>{' '}
                        {attendance.state === 'active_session' || attendance.state === 'on_break'
                          ? 'Checked in'
                          : 'Not checked in'}
                      </p>
                      <p className="rounded-xl bg-white/70 px-3 py-2 text-[color:var(--text-muted)]">
                        <strong className="text-slate-900">Total break:</strong>{' '}
                        {attendance.totalBreakLabel}
                      </p>
                      <p className="rounded-xl bg-white/70 px-3 py-2 text-[color:var(--text-muted)]">
                        <strong className="text-slate-900">Total worked:</strong>{' '}
                        {attendance.totalWorkedLabel}
                      </p>
                    </div>
                    <p className="mt-4 text-xs text-[color:var(--text-muted)]">
                      Read-only preview. Actions are available only in Attendance workspace.
                    </p>
                    <div className="mt-4">
                      <Link href="/ess/attendance" className="btn-primary no-underline">
                        Open attendance
                      </Link>
                    </div>
                  </div>

                  <p className="section-label">Today at a glance</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Start from the daily essentials
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    This card is intentionally passive: you can quickly verify attendance and break status here, then use the attendance page for actions.
                  </p>
                </div>
                <div className="surface-muted p-5">
                  <p className="section-label">Employee context</p>
                  <div className="mt-4 space-y-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    <p>
                      <strong className="text-slate-900">Designation:</strong>{' '}
                      {employee.designation ?? 'Not set'}
                    </p>
                    <p>
                      <strong className="text-slate-900">Department:</strong>{' '}
                      {employee.departmentName ?? 'Not linked'}
                    </p>
                    <p>
                      <strong className="text-slate-900">Office:</strong>{' '}
                      {employee.office ?? 'Not linked'}
                    </p>
                    <p>
                      <strong className="text-slate-900">Schedule source:</strong>{' '}
                      {schedule?.sourceLabel ?? 'No resolved schedule'}
                    </p>
                  </div>
                </div>
              </div>

            </section>
          </div>
        }
        aside={
          <>
            <InfoCard label="My next action">
              <p>{attendance.label}</p>
              <p className="mt-3">
                <span className="font-semibold text-slate-900">Today:</span>{' '}
                {attendance.businessDateKey ? formatDisplayDate(attendance.businessDateKey) : 'Not resolved'} - {attendance.timezone}
              </p>
              <p className="mt-3">
                <Link href="/ess/attendance" className="text-[color:var(--brand)] no-underline">
                  Open attendance
                </Link>
              </p>
            </InfoCard>
            {team ? (
              <InfoCard label="Manager snapshot">
                <p>
                  <strong className="text-slate-900">Direct reports:</strong>{' '}
                  {team.summary.directReportsCount}
                </p>
                <p>
                  <strong className="text-slate-900">Marked today:</strong>{' '}
                  {team.summary.markedCount}
                </p>
                <p>
                  <strong className="text-slate-900">Pending today:</strong>{' '}
                  {team.summary.pendingCount}
                </p>
                <p className="mt-3">
                  <Link href="/ess/team-attendance" className="text-[color:var(--brand)] no-underline">
                    Open team attendance
                  </Link>
                </p>
              </InfoCard>
            ) : null}
          </>
        }
      />
    </div>
  );
}
