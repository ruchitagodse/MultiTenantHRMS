import Link from 'next/link';
import { EssAttendanceActionHero } from '@/components/ess/ess-attendance-action-hero';
import {
  InfoCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import type { EssDashboardData } from '@/modules/ess-portal';
import { formatDisplayDate } from '@/shared/config/date-display';

type EssDashboardProps = {
  data: EssDashboardData;
  initialNowIso: string;
};

export function EssDashboard({ data, initialNowIso }: EssDashboardProps) {
  const { employee, schedule, attendance, team } = data;

  return (
    <div className="space-y-6">
      <EssAttendanceActionHero
        initialToday={attendance}
        initialNowIso={initialNowIso}
        employeeDisplayName={employee.displayName}
      />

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
                    Track your day context, schedule, and team snapshot from one place.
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
