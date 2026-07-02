import Link from 'next/link';
import { EssAttendanceActionHero } from '@/components/ess/ess-attendance-action-hero';
import { EssBirthdayCelebrations } from '@/components/ess/ess-birthday-celebrations';
import {
  InfoCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import type { EssDashboardData } from '@/modules/ess-portal';
import { type DateDisplaySettings, formatDisplayDate } from '@/shared/config/date-display';

type EssDashboardProps = {
  data: EssDashboardData;
  initialNowIso: string;
  dateDisplaySettings: DateDisplaySettings;
};

export function EssDashboard({ data, initialNowIso, dateDisplaySettings }: EssDashboardProps) {
  const { employee, schedule, attendance, team, announcements, birthdays } = data;
  const celebrationGreeting = birthdays.currentEmployeeBirthday
    ? { type: 'birthday' as const }
    : birthdays.currentEmployeeAnniversary
      ? {
          type: 'work_anniversary' as const,
          yearsCompleted: birthdays.currentEmployeeAnniversary.yearsCompleted ?? null
        }
      : null;

  return (
    <div className="space-y-4">
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--border)] px-4 py-3 md:px-5 md:py-4">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-900 md:text-sm md:normal-case md:tracking-normal">
              Announcements
            </p>
            {announcements.unreadCount > 0 ? (
              <span className="status-pill-warning">
                {announcements.unreadCount} unread
              </span>
            ) : (
              <span className="status-pill-neutral">All read</span>
            )}
          </div>
          <Link href="/ess/announcements" className="text-sm font-semibold text-[color:var(--brand)] no-underline">
            View all
          </Link>
        </div>
        <div className="p-2">
          {announcements.items.length === 0 ? (
            <p className="px-2 py-2 text-xs text-[color:var(--text-muted)] md:text-sm">
              No announcements yet.
            </p>
          ) : (
            <div className="min-h-[10.2rem] max-h-[10.2rem] space-y-2 overflow-y-auto pr-1">
              {announcements.items.map((item) => (
                <Link
                  key={item.id}
                  href={`/ess/announcements/${item.id}`}
                  className={[
                    'block rounded-xl border px-2.5 py-2 no-underline transition md:px-3',
                    item.readAt
                      ? 'border-[color:var(--border)] bg-white hover:bg-slate-50'
                      : 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] hover:bg-[color:var(--brand-soft)]'
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 md:text-sm">
                        {item.title}
                      </p>
                      <p className="line-clamp-1 text-[11px] text-[color:var(--text-muted)] md:text-xs">
                        {item.subject}
                      </p>
                    </div>
                    {!item.readAt ? (
                      <span className="mt-0.5 h-2.5 w-2.5 rounded-full bg-rose-500" />
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <EssBirthdayCelebrations
        birthdays={birthdays}
        currentEmployeeId={employee.employeeId}
      />

      <EssAttendanceActionHero
        initialToday={attendance}
        initialNowIso={initialNowIso}
        employeeDisplayName={employee.displayName}
        celebrationGreeting={celebrationGreeting}
      />

      <SplitPanel
        main={
          <div className="space-y-6">
            <section className="surface-card overflow-hidden">
              <div className="grid gap-6 border-b border-[color:var(--border)] p-6 lg:grid-cols-[1.15fr_0.85fr]">
                <div>
                  <p className="section-label">Today at a glance</p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                    Start from the daily essentials
                  </h2>
                  <p className="mt-3 text-xs leading-6 text-[color:var(--text-muted)] md:text-sm md:leading-7">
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
                {attendance.businessDateKey
                  ? formatDisplayDate(attendance.businessDateKey, '--', dateDisplaySettings)
                  : 'Not resolved'}{' '}
                - {attendance.timezone}
              </p>
              <p className="mt-3 flex flex-wrap gap-3">
                <Link href="/ess/attendance" className="text-[color:var(--brand)] no-underline">
                  Open attendance
                </Link>
                <Link href="/ess/profile?tab=payslips" className="text-[color:var(--brand)] no-underline">
                  Open payslips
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
