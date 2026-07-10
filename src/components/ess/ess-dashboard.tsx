import Link from 'next/link';
import type { ReactNode } from 'react';
import { EssAttendanceActionHero } from '@/components/ess/ess-attendance-action-hero';
import { EssBirthdayCelebrations } from '@/components/ess/ess-birthday-celebrations';
import { ScoreTrendChart } from '@/components/ess/score-trend-chart';
import { SplitPanel } from '@/components/ui/workspace-primitives';
import type { EssDashboardData } from '@/modules/ess-portal';
import { type DateDisplaySettings, formatDisplayDate } from '@/shared/config/date-display';

type EssDashboardProps = {
  data: EssDashboardData;
  initialNowIso: string;
  dateDisplaySettings: DateDisplaySettings;
};

const pluralize = (count: number, singular: string, plural = `${singular}s`) =>
  count === 1 ? singular : plural;

type MetricCardProps = {
  label: string;
  value: ReactNode;
  hint: string;
  valueClassName?: string;
};

function MetricCard({ label, value, hint, valueClassName = 'text-2xl' }: MetricCardProps) {
  return (
    <div className="surface-muted flex flex-col p-4 md:p-5">
      <p className="section-label">{label}</p>
      <p
        className={`mt-3 font-semibold tracking-tight text-slate-900 ${valueClassName}`}
      >
        {value}
      </p>
      <p className="mt-2 text-xs leading-5 text-[color:var(--text-muted)]">{hint}</p>
    </div>
  );
}

type PerformanceReviewCardProps = {
  currentScore: number | null;
  currentBand: string | null;
  currentBandColor: string | null;
  assignedCount: number;
  pendingCount: number;
  employeeCompletedCount: number;
  averageScore: number | null;
  trendSeries: EssDashboardData['performanceReview']['trendSeries'];
};

function PerformanceReviewCard({
  currentScore,
  currentBand,
  currentBandColor,
  assignedCount,
  pendingCount,
  employeeCompletedCount,
  averageScore,
  trendSeries
}: PerformanceReviewCardProps) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const fraction = currentScore === null ? 0 : Math.max(0, Math.min(1, currentScore / 5));
  const dashOffset = circumference * (1 - fraction);
  const ringColor = currentBandColor ?? 'var(--brand)';
  const completionRatio = assignedCount > 0 ? employeeCompletedCount / assignedCount : 0;
  const completionPercent = Math.round(completionRatio * 100);
  const sortedTrendSeries = [...trendSeries].sort((left, right) => {
    const leftLatest = left.points[left.points.length - 1]?.periodEnd ?? '';
    const rightLatest = right.points[right.points.length - 1]?.periodEnd ?? '';
    return rightLatest.localeCompare(leftLatest);
  });
  const spotlightSeries = trendSeries.length > 0 ? sortedTrendSeries[0] : null;
  const spotlightPoints = spotlightSeries
    ? spotlightSeries.points
        .slice(-4)
        .map((point) => ({ label: point.cycleName, score: point.finalScore }))
    : [];
  const spotlightLatestScore = spotlightSeries
    ? [...spotlightSeries.points].reverse().find((point) => point.finalScore !== null)
    : null;

  return (
    <section className="surface-card p-5">
      <div className="flex items-center justify-between">
        <p className="section-label">Performance review</p>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M4 20V10M10 20V4M16 20v-6M22 20H2" />
          </svg>
        </span>
      </div>

      <div className="mt-4 flex justify-center">
        <div className="relative h-32 w-32">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="var(--border)"
              strokeWidth="10"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-semibold tracking-tight text-slate-900">
              {currentScore === null ? '--' : currentScore.toFixed(1)}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
              out of 5.0
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 text-center">
        <p
          className="text-lg font-semibold text-slate-900"
          style={currentBandColor ? { color: currentBandColor } : undefined}
        >
          {currentBand ?? 'Not set'}
        </p>
        <p className="text-xs text-[color:var(--text-muted)]">Current band achievement</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[color:var(--border)] p-3 text-center">
          <p className="text-xl font-semibold text-slate-900">{assignedCount}</p>
          <p className="mt-1 text-xs text-[color:var(--text-muted)]">Assigned reviews</p>
        </div>
        <div className="rounded-xl border border-[color:var(--border)] p-3 text-center">
          <p className="text-xl font-semibold text-[color:var(--brand)]">{pendingCount}</p>
          <p className="mt-1 text-xs text-[color:var(--text-muted)]">Pending my input</p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl bg-[color:var(--surface-muted)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Self-review progress</p>
            <p className="text-xs text-[color:var(--text-muted)]">
              {employeeCompletedCount} of {assignedCount} submitted
            </p>
          </div>
          <p className="text-lg font-semibold text-[color:var(--brand)]">{completionPercent}%</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
          <div
            className="h-full rounded-full bg-[color:var(--brand)] transition-[width]"
            style={{ width: `${String(completionPercent)}%` }}
          />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-base font-semibold text-slate-900">{employeeCompletedCount}</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
              Submitted
            </p>
          </div>
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-base font-semibold text-[color:var(--brand)]">{pendingCount}</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
              Waiting
            </p>
          </div>
          <div className="rounded-xl bg-white p-2.5">
            <p className="text-base font-semibold text-slate-900">
              {averageScore === null ? '--' : averageScore.toFixed(1)}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
              Avg score
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-[color:var(--border)] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Score trend</p>
            <p className="text-xs text-[color:var(--text-muted)]">
              {spotlightSeries ? spotlightSeries.performanceReviewName : 'Waiting for finalized scores'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold text-slate-900">
              {spotlightLatestScore?.finalScore !== null && spotlightLatestScore
                ? spotlightLatestScore.finalScore.toFixed(1)
                : '--'}
            </p>
            <p className="text-[11px] text-[color:var(--text-muted)]">
              {spotlightLatestScore?.finalScoreBandLabel ?? 'Latest result'}
            </p>
          </div>
        </div>
        <div className="mt-3">
          <ScoreTrendChart
            points={spotlightPoints}
            height={144}
            emptyTitle="No finalized scores yet"
            emptyHint="Your trend appears here once a review gets a computed score"
          />
        </div>
      </div>

      <Link
        href="/ess/performance"
        className="btn-secondary mt-4 w-full no-underline"
      >
        Detailed analytics
      </Link>
    </section>
  );
}

type AnnouncementItem = EssDashboardData['announcements']['items'][number];

function AnnouncementsAsideCard({
  items,
  dateDisplaySettings
}: {
  items: AnnouncementItem[];
  dateDisplaySettings: DateDisplaySettings;
}) {
  const latest = items.slice(0, 2);

  return (
    <section className="surface-card p-5">
      <p className="section-label">Latest announcements</p>
      {latest.length === 0 ? (
        <p className="mt-4 text-sm text-[color:var(--text-muted)]">No announcements yet.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {latest.map((item) => (
            <Link
              key={item.id}
              href={`/ess/announcements/${item.id}`}
              className="flex gap-3 no-underline"
            >
              <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <path d="M14 3v4a1 1 0 0 0 1 1h4" />
                  <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z" />
                  <path d="M9 13h6M9 17h4" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                <p className="line-clamp-1 text-xs text-[color:var(--text-muted)]">{item.subject}</p>
                {item.publishedAt ? (
                  <p className="mt-1 text-[11px] text-[color:var(--text-soft)]">
                    {formatDisplayDate(item.publishedAt.slice(0, 10), '--', dateDisplaySettings)}
                  </p>
                ) : null}
              </div>
            </Link>
          ))}
        </div>
      )}
      <Link
        href="/ess/announcements"
        className="btn-secondary mt-4 w-full no-underline"
      >
        View all announcements
      </Link>
    </section>
  );
}

type ManagerSnapshotCardProps = {
  directReportsCount: number;
  activeCount: number;
  markedCount: number;
  pendingCount: number;
};

function ManagerSnapshotCard({
  directReportsCount,
  activeCount,
  markedCount,
  pendingCount
}: ManagerSnapshotCardProps) {
  return (
    <section className="surface-card p-5">
      <div className="flex items-center justify-between">
        <p className="section-label">Manager snapshot</p>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[color:var(--brand-soft)] p-4">
        <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-deep)] text-white">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--brand-deep)]">
            Direct reports
          </p>
          <p className="text-lg font-semibold tracking-tight text-slate-900">
            {directReportsCount} {directReportsCount === 1 ? 'employee' : 'employees'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-[color:var(--brand-soft)] p-3 text-center">
          <p className="text-lg font-semibold text-[color:var(--brand-deep)]">{activeCount}</p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            Active
          </p>
        </div>
        <div className="rounded-xl bg-[color:var(--success-soft)] p-3 text-center">
          <p className="text-lg font-semibold text-[color:var(--success)]">{markedCount}</p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            Marked
          </p>
        </div>
        <div className="rounded-xl bg-[color:var(--warning-soft)] p-3 text-center">
          <p className="text-lg font-semibold text-[color:var(--warning)]">{pendingCount}</p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            Pending
          </p>
        </div>
      </div>

      <Link
        href="/ess/team-attendance"
        className="btn-secondary mt-4 w-full no-underline"
      >
        Open team attendance
      </Link>
    </section>
  );
}

type QuickResourceIcon =
  | 'workspace'
  | 'attendance'
  | 'leave'
  | 'helpdesk'
  | 'performance'
  | 'holidays';

type QuickResource = {
  href: string;
  label: string;
  icon: QuickResourceIcon;
};

const QUICK_RESOURCES: QuickResource[] = [
  { href: '/ess/projects', label: 'Projects', icon: 'workspace' },
  { href: '/ess/work-management', label: 'Work Management', icon: 'workspace' },
  { href: '/ess/attendance', label: 'Attendance', icon: 'attendance' },
  { href: '/ess/leave', label: 'Leave', icon: 'leave' },
  { href: '/ess/helpdesk', label: 'Helpdesk', icon: 'helpdesk' },
  { href: '/ess/performance', label: 'Performance', icon: 'performance' },
  { href: '/ess/holidays', label: 'Holidays', icon: 'holidays' }
];

const QUICK_RESOURCE_ICON_PATHS: Record<QuickResourceIcon, ReactNode> = {
  workspace: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  attendance: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  leave: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  helpdesk: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19" />
    </>
  ),
  performance: <path d="M4 20V10M10 20V4M16 20v-6M22 20H2" />,
  holidays: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
      <path d="M12 14v3M10.5 15.5h3" />
    </>
  )
};

function QuickResources() {
  return (
    <section className="surface-card p-4 md:p-5">
      <p className="section-label">Quick resources</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {QUICK_RESOURCES.map((resource) => (
          <Link
            key={resource.href}
            href={resource.href}
            className="flex items-center gap-2 rounded-2xl border border-[color:var(--border)] px-3 py-3 no-underline transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)]"
          >
            <span className="flex-shrink-0 text-[color:var(--brand)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-[18px] w-[18px]"
                aria-hidden="true"
              >
                {QUICK_RESOURCE_ICON_PATHS[resource.icon]}
              </svg>
            </span>
            <span className="truncate text-sm font-medium text-slate-900">{resource.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

type AttentionIconName = 'star' | 'bell' | 'userCheck' | 'clipboard';

const ATTENTION_ICON_PATHS: Record<AttentionIconName, ReactNode> = {
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z" />,
  bell: (
    <>
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  userCheck: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M16 11l2 2 4-4" />
    </>
  ),
  clipboard: (
    <>
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 14l2 2 4-4" />
    </>
  )
};

type AttentionRowData = {
  href: string;
  title: string;
  icon: AttentionIconName;
};

function AttentionGroup({
  label,
  items,
  tone
}: {
  label: string;
  items: AttentionRowData[];
  tone: 'you' | 'team';
}) {
  if (items.length === 0) {
    return null;
  }

  const iconColor = tone === 'team' ? 'text-[color:var(--brand)]' : 'text-[color:var(--text-muted)]';

  return (
    <div>
      <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
        {label}
      </p>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex items-center gap-3 rounded-xl px-2 py-2.5 no-underline transition hover:bg-[color:var(--surface-muted)]"
            >
              <span className={iconColor}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[18px] w-[18px]"
                  aria-hidden="true"
                >
                  {ATTENTION_ICON_PATHS[item.icon]}
                </svg>
              </span>
              <span className="flex-1 text-sm text-slate-900">{item.title}</span>
              <span className="text-lg text-[color:var(--text-soft)]" aria-hidden="true">
                &rsaquo;
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EssDashboard({ data, initialNowIso, dateDisplaySettings }: EssDashboardProps) {
  const {
    employee,
    attendance,
    team,
    announcements,
    birthdays,
    leave,
    nextHoliday,
    performanceReview,
    managerActions
  } = data;

  const isBirthday = Boolean(birthdays.currentEmployeeBirthday);

  const leaveBalanceDisplay =
    leave.balanceDays === null
      ? null
      : Number.isInteger(leave.balanceDays)
        ? String(leave.balanceDays)
        : leave.balanceDays.toFixed(1);
  const holidayValue = nextHoliday
    ? nextHoliday.isToday
      ? 'Today'
      : formatDisplayDate(nextHoliday.holidayDateKey, '--', dateDisplaySettings)
    : '--';
  const holidayHint = nextHoliday ? nextHoliday.name : 'None scheduled';
  const celebrationGreeting = birthdays.currentEmployeeBirthday
    ? { type: 'birthday' as const }
    : birthdays.currentEmployeeAnniversary
      ? {
          type: 'work_anniversary' as const,
          yearsCompleted: birthdays.currentEmployeeAnniversary.yearsCompleted ?? null
        }
      : null;

  const attentionForYou: AttentionRowData[] = [];
  if (performanceReview.pendingCount > 0) {
    attentionForYou.push({
      href: '/ess/performance',
      title:
        performanceReview.pendingCount === 1
          ? 'Complete your self-review'
          : `Complete ${String(performanceReview.pendingCount)} self-reviews`,
      icon: 'star'
    });
  }
  if (announcements.unreadCount > 0) {
    attentionForYou.push({
      href: '/ess/announcements',
      title: `${String(announcements.unreadCount)} unread ${pluralize(announcements.unreadCount, 'announcement')}`,
      icon: 'bell'
    });
  }

  const attentionForTeam: AttentionRowData[] = [];
  if (managerActions) {
    if (managerActions.pendingLeaveApprovals > 0) {
      attentionForTeam.push({
        href: '/ess/approvals',
        title: `${String(managerActions.pendingLeaveApprovals)} leave ${pluralize(managerActions.pendingLeaveApprovals, 'request')} to approve`,
        icon: 'userCheck'
      });
    }
    if (managerActions.reviewsToConduct > 0) {
      attentionForTeam.push({
        href: '/ess/performance/manage',
        title: `${String(managerActions.reviewsToConduct)} ${pluralize(managerActions.reviewsToConduct, 'review')} to conduct`,
        icon: 'clipboard'
      });
    }
  }

  const attentionCount = attentionForYou.length + attentionForTeam.length;

  return (
    <SplitPanel
      main={
        <div className="space-y-4">
          <EssAttendanceActionHero
            initialToday={attendance}
            initialNowIso={initialNowIso}
            employeeDisplayName={employee.displayName}
            employeeDesignation={employee.designation}
            employeeProfilePhotoUrl={employee.profilePhotoUrl}
            celebrationGreeting={celebrationGreeting}
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label="Leave balance"
              value={
                leaveBalanceDisplay === null ? (
                  '--'
                ) : (
                  <>
                    {leaveBalanceDisplay}
                    <span className="text-base font-medium text-[color:var(--text-soft)]"> days</span>
                  </>
                )
              }
              hint={leaveBalanceDisplay === null ? 'Not configured' : 'Available paid leave'}
            />
            <MetricCard
              label="Pending leave"
              value={leave.pendingRequests}
              hint={leave.pendingRequests > 0 ? 'Awaiting review' : 'Nothing pending'}
            />
            <MetricCard
              label="Next holiday"
              value={holidayValue}
              hint={holidayHint}
              valueClassName="text-lg whitespace-nowrap"
            />
            <MetricCard
              label="Unread updates"
              value={announcements.unreadCount}
              hint={announcements.unreadCount > 0 ? 'New announcements' : 'You are current'}
            />
          </div>

          <EssBirthdayCelebrations
            birthdays={birthdays}
            currentEmployeeId={employee.employeeId}
          />

          <section className="surface-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3 md:px-5 md:py-4">
              <p className="section-label">Needs your attention</p>
              {attentionCount > 0 ? (
                <span className="status-pill-warning">{attentionCount}</span>
              ) : (
                <span className="status-pill-success">Clear</span>
              )}
            </div>
            {attentionCount === 0 ? (
              <p className="px-4 py-5 text-sm text-[color:var(--text-muted)] md:px-5">
                You are all caught up. Nothing needs your attention right now.
              </p>
            ) : (
              <div className="space-y-1 p-2 md:p-3">
                <AttentionGroup label="For you" items={attentionForYou} tone="you" />
                <AttentionGroup label="For your team" items={attentionForTeam} tone="team" />
              </div>
            )}
          </section>

          <QuickResources />
        </div>
      }
      aside={
        <div className="space-y-6 xl:pt-1">
          <div className="xl:sticky xl:top-4 xl:space-y-6">
            {isBirthday ? (
              <section className="surface-card border border-[color:var(--brand-soft)] bg-[color:var(--brand-soft)] p-5">
                <p className="text-sm font-semibold text-[color:var(--brand-deep)]">Happy birthday,</p>
                <p className="mt-2 text-2xl font-semibold leading-tight text-slate-900">
                  {employee.displayName}
                </p>
                <p className="mt-2 text-sm leading-7 text-slate-500">
                  Wishing you a great day and a wonderful year ahead.
                </p>
              </section>
            ) : null}

            <PerformanceReviewCard
              currentScore={performanceReview.currentScore}
              currentBand={performanceReview.currentBand}
              currentBandColor={performanceReview.currentBandColor}
              assignedCount={performanceReview.assignedCount}
              pendingCount={performanceReview.pendingCount}
              employeeCompletedCount={performanceReview.employeeCompletedCount}
              averageScore={performanceReview.averageScore}
              trendSeries={performanceReview.trendSeries}
            />

            <AnnouncementsAsideCard
              items={announcements.items}
              dateDisplaySettings={dateDisplaySettings}
            />

            {team ? (
              <ManagerSnapshotCard
                directReportsCount={team.summary.directReportsCount}
                activeCount={team.summary.activeCount}
                markedCount={team.summary.markedCount}
                pendingCount={team.summary.pendingCount}
              />
            ) : null}
          </div>
        </div>
      }
    />
  );
}
