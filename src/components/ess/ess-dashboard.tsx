import Link from 'next/link';
import {
  InfoCard,
  PageHeader,
  SplitPanel,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { EssDashboardData } from '@/modules/ess-portal';

type EssDashboardProps = {
  data: EssDashboardData;
};

export function EssDashboard({ data }: EssDashboardProps) {
  const { employee, schedule, attendance, leave, team } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        label="ESS home"
        title={`Welcome back, ${employee.displayName}`}
        subtitle="This dashboard keeps today's schedule, attendance readiness, and your next actions visible in one place."
        actions={
          <Link href="/ess/attendance" className="btn-primary no-underline">
            Open attendance
          </Link>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today schedule"
          value={schedule?.workSchedule.name ?? 'Not resolved'}
          hint={schedule ? schedule.sourceLabel : 'Attendance stays blocked until a schedule resolves.'}
          tone={schedule ? 'brand' : 'warning'}
        />
        <StatCard
          label="Timezone"
          value={schedule?.workSchedule.timezone ?? 'Not set'}
          hint="Attendance business date will use the resolved schedule timezone."
          tone="neutral"
        />
        <StatCard
          label="Attendance"
          value={attendance.label}
          hint={attendance.nextAction}
          tone={
            attendance.state === 'completed'
              ? 'success'
              : attendance.state === 'not_marked'
                ? 'warning'
                : 'brand'
          }
        />
        <StatCard
          label="Leave snapshot"
          value={leave.pendingRequests}
          hint={leave.label}
          tone="success"
        />
      </section>

      <SplitPanel
        main={
          <div className="space-y-6">
            <section className="surface-card overflow-hidden">
              <div className="grid gap-6 border-b border-[color:var(--border)] p-6 lg:grid-cols-[1.15fr_0.85fr]">
                <div>
                  <p className="section-label">Today at a glance</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Start from the daily essentials
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    ESS is the employee-side workspace for attendance, leave, and self-service flow. Today’s dashboard now keeps the current attendance state, schedule timezone, and next action visible without mixing attendance into sign-in.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href="/ess/attendance" className="btn-primary no-underline">
                      Go to attendance
                    </Link>
                    <Link href="/ess/profile" className="btn-secondary no-underline">
                      Review my profile
                    </Link>
                  </div>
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

              <div className="grid gap-4 p-6 md:grid-cols-3">
                {[
                  {
                    title: 'Attendance',
                    text: `Today is ${attendance.label.toLowerCase()}. Business date: ${attendance.businessDateKey ?? 'not resolved yet'}.`
                  },
                  {
                    title: 'Leave',
                    text: 'Leave entry and status will live alongside attendance in the same employee workspace.'
                  },
                  {
                    title: employee.isManager ? 'Manager visibility' : 'Profile',
                    text: employee.isManager
                      ? 'Your manager dashboard additions are active because direct reports exist.'
                      : 'Employee self-service profile editing will stay limited to ESS-safe fields.'
                  }
                ].map((item) => (
                  <div key={item.title} className="surface-muted p-5">
                    <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                      {item.text}
                    </p>
                  </div>
                ))}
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
                {attendance.businessDateKey ?? 'Not resolved'} · {attendance.timezone}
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
