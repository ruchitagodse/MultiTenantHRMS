import type { ReactNode } from 'react';
import Link from 'next/link';

type DashboardKpi = {
  label: string;
  value: string | number;
  hint: string;
  href: string;
  tone: 'blue' | 'green' | 'orange' | 'purple' | 'amber' | 'red' | 'teal';
};

type DashboardActionItem = {
  label: string;
  count: number;
  priority: 'high' | 'medium' | 'normal';
  href: string;
};

type SnapshotCard = {
  title: string;
  value: string | number;
  meta: string[];
  href: string;
};

type HealthMetric = {
  label: string;
  value: string;
  progress: number;
  tone: 'green' | 'orange' | 'purple' | 'blue' | 'red';
  href?: string;
};

type AnnouncementItem = {
  id: string;
  title: string;
  meta: string;
};

type NotificationSummary = {
  unreadCount: number;
};

type HelpdeskSummary = {
  open: number;
  inProgress: number;
  resolvedToday: number;
};

type UpcomingEvent = {
  label: string;
  count: number;
  hint: string;
};

type PayrollReadiness = {
  periodLabel: string;
  periodRangeLabel: string;
  attendanceFrozen: boolean;
  missingSetupCount: number;
  statusLabel: string;
};

type WorkDashboardProps = {
  kpis: DashboardKpi[];
  actionItems: DashboardActionItem[];
  employeeSnapshot: SnapshotCard;
  accessSnapshot: SnapshotCard;
  departmentSnapshot: SnapshotCard;
  policySnapshot: SnapshotCard;
  attendanceLeaveHealth: HealthMetric[];
  payrollReadiness: PayrollReadiness;
  announcements: AnnouncementItem[];
  notificationSummary: NotificationSummary;
  helpdeskSummary: HelpdeskSummary;
  upcomingEvents: UpcomingEvent[];
};

const toneStyles: Record<DashboardKpi['tone'], { card: string; icon: string }> = {
  blue: {
    card: 'border-blue-100 bg-[linear-gradient(180deg,#eff6ff_0%,#ffffff_100%)]',
    icon: 'bg-blue-100 text-blue-600'
  },
  green: {
    card: 'border-emerald-100 bg-[linear-gradient(180deg,#ecfdf5_0%,#ffffff_100%)]',
    icon: 'bg-emerald-100 text-emerald-600'
  },
  orange: {
    card: 'border-orange-100 bg-[linear-gradient(180deg,#fff7ed_0%,#ffffff_100%)]',
    icon: 'bg-orange-100 text-orange-600'
  },
  purple: {
    card: 'border-violet-100 bg-[linear-gradient(180deg,#f5f3ff_0%,#ffffff_100%)]',
    icon: 'bg-violet-100 text-violet-600'
  },
  amber: {
    card: 'border-amber-100 bg-[linear-gradient(180deg,#fffbeb_0%,#ffffff_100%)]',
    icon: 'bg-amber-100 text-amber-600'
  },
  red: {
    card: 'border-rose-100 bg-[linear-gradient(180deg,#fff1f2_0%,#ffffff_100%)]',
    icon: 'bg-rose-100 text-rose-600'
  },
  teal: {
    card: 'border-cyan-100 bg-[linear-gradient(180deg,#ecfeff_0%,#ffffff_100%)]',
    icon: 'bg-cyan-100 text-cyan-600'
  }
};

const healthToneStyles: Record<HealthMetric['tone'], string> = {
  green: 'bg-emerald-500',
  orange: 'bg-orange-500',
  purple: 'bg-violet-500',
  blue: 'bg-sky-500',
  red: 'bg-rose-500'
};

function SectionFrame({
  title,
  actions,
  children,
  emphasize = false
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  emphasize?: boolean;
}) {
  return (
    <section
      className={[
        'rounded-[1.4rem] border bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.05)]',
        emphasize ? 'border-rose-100 shadow-[0_14px_36px_rgba(244,63,94,0.08)]' : 'border-slate-200'
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MetricIcon({ tone }: { tone: DashboardKpi['tone'] }) {
  const iconTone = toneStyles[tone].icon;

  return (
    <span
      className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${iconTone}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 20 20" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8">
        <path d="M4 15.5h12" />
        <path d="M5.5 12.5 8 10l2 1.8 4.5-5.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="5.5" cy="12.5" r="1" fill="currentColor" stroke="none" />
        <circle cx="8" cy="10" r="1" fill="currentColor" stroke="none" />
        <circle cx="10" cy="11.8" r="1" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export function WorkDashboard({
  kpis,
  actionItems,
  employeeSnapshot,
  accessSnapshot,
  departmentSnapshot,
  policySnapshot,
  attendanceLeaveHealth,
  payrollReadiness,
  announcements,
  notificationSummary,
  helpdeskSummary,
  upcomingEvents
}: WorkDashboardProps) {
  return (
    <div className="space-y-4">
      <section className="grid gap-4 xl:grid-cols-7 md:grid-cols-2">
        {kpis.map((item) => (
          <article
            key={item.label}
            className={`rounded-[1.3rem] border p-4 shadow-[0_10px_24px_rgba(15,23,42,0.04)] ${toneStyles[item.tone].card}`}
          >
            <div className="flex items-start gap-3">
              <MetricIcon tone={item.tone} />
              <div className="min-w-0">
                <p className="text-[11px] font-medium leading-4 text-slate-500">{item.label}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{item.value}</p>
                <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
              </div>
            </div>
            <Link href={item.href} className="mt-4 inline-flex text-sm font-medium text-blue-600 no-underline">
              Open
              <span className="ml-1" aria-hidden="true">
                →
              </span>
            </Link>
          </article>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.1fr_1.2fr_1fr]">
        <SectionFrame
          title="Action required"
          emphasize
          actions={
            <Link href="/app/attendance/corrections" className="text-sm font-medium text-blue-600 no-underline">
              View all
            </Link>
          }
        >
          <div className="space-y-2.5">
            {actionItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 px-3.5 py-3 text-sm no-underline transition hover:border-slate-200 hover:bg-slate-50"
              >
                <span className="text-slate-700">{item.label}</span>
                <span className="flex items-center gap-2">
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600">
                    {item.count}
                  </span>
                  <span
                    className={[
                      'text-xs font-medium',
                      item.priority === 'high'
                        ? 'text-rose-500'
                        : item.priority === 'medium'
                          ? 'text-amber-500'
                          : 'text-slate-400'
                    ].join(' ')}
                  >
                    {item.priority}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </SectionFrame>

        <SectionFrame title="People operations snapshot">
          <div className="grid gap-3 sm:grid-cols-2">
            {[employeeSnapshot, accessSnapshot, departmentSnapshot, policySnapshot].map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="rounded-[1.2rem] border border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] p-4 no-underline transition hover:border-slate-200 hover:shadow-sm"
              >
                <p className="text-sm font-semibold text-slate-800">{card.title}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{card.value}</p>
                <div className="mt-3 space-y-1">
                  {card.meta.map((item) => (
                    <p key={item} className="text-xs text-slate-500">
                      {item}
                    </p>
                  ))}
                </div>
                <p className="mt-3 text-sm font-medium text-blue-600">
                  Open
                  <span className="ml-1" aria-hidden="true">
                    →
                  </span>
                </p>
              </Link>
            ))}
          </div>
        </SectionFrame>

        <SectionFrame
          title="Attendance and leave health"
          actions={
            <Link href="/app/attendance/report" className="text-sm font-medium text-blue-600 no-underline">
              Monthly report
            </Link>
          }
        >
          <div className="space-y-4">
            {attendanceLeaveHealth.map((metric) => (
              <div key={metric.label}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-600">{metric.label}</span>
                  <span className="font-semibold text-slate-900">{metric.value}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-slate-100">
                  <div
                    className={`h-2 rounded-full ${healthToneStyles[metric.tone]}`}
                    style={{ width: `${metric.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionFrame>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <SectionFrame
          title="Payroll readiness"
          actions={
            <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-500">
              {payrollReadiness.periodLabel}
            </span>
          }
        >
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Current payroll period</span>
              <span className="font-medium text-slate-900">{payrollReadiness.periodRangeLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Attendance freeze status</span>
              <div className="flex items-center gap-3">
                <span
                  className={[
                    'rounded-full px-2.5 py-1 text-xs font-semibold',
                    payrollReadiness.attendanceFrozen
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-amber-50 text-amber-600'
                  ].join(' ')}
                >
                  {payrollReadiness.attendanceFrozen ? 'Frozen' : 'Not frozen'}
                </span>
                <Link href="/app/attendance/report" className="text-blue-600 no-underline">
                  Open
                </Link>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Employees missing payroll setup</span>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-rose-500">{payrollReadiness.missingSetupCount}</span>
                <Link href="/app/settings/payroll" className="text-blue-600 no-underline">
                  View details
                </Link>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Payroll readiness</span>
              <span
                className={[
                  'rounded-full px-2.5 py-1 text-xs font-semibold',
                  payrollReadiness.statusLabel === 'Ready'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-amber-50 text-amber-600'
                ].join(' ')}
              >
                {payrollReadiness.statusLabel}
              </span>
            </div>
          </div>
          <Link href="/app/payroll" className="mt-4 inline-flex text-sm font-medium text-blue-600 no-underline">
            Open payroll
            <span className="ml-1" aria-hidden="true">
              →
            </span>
          </Link>
        </SectionFrame>

        <SectionFrame title="Communication and support">
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">Recent announcements</p>
                <Link href="/app/announcements" className="text-sm font-medium text-blue-600 no-underline">
                  View all
                </Link>
              </div>
              <div className="mt-3 space-y-3">
                {announcements.length > 0 ? (
                  announcements.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-slate-100 px-3.5 py-3">
                      <p className="text-sm font-medium text-slate-800">{item.title}</p>
                      <p className="mt-1 text-xs text-slate-500">{item.meta}</p>
                    </div>
                  ))
                ) : (
                  <p className="rounded-2xl border border-dashed border-slate-200 px-3.5 py-4 text-sm text-slate-500">
                    No recent announcements yet.
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 px-3.5 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">Unread notifications</p>
                <span className="text-sm font-semibold text-rose-500">{notificationSummary.unreadCount}</span>
              </div>
              <Link href="/app/notifications" className="mt-2 inline-flex text-sm font-medium text-blue-600 no-underline">
                Open notifications
              </Link>
            </div>

            <div className="rounded-2xl border border-slate-100 px-3.5 py-3">
              <p className="text-sm font-semibold text-slate-900">Helpdesk tickets summary</p>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center text-sm">
                <div>
                  <p className="text-slate-400">Open</p>
                  <p className="mt-1 font-semibold text-rose-500">{helpdeskSummary.open}</p>
                </div>
                <div>
                  <p className="text-slate-400">In progress</p>
                  <p className="mt-1 font-semibold text-amber-500">{helpdeskSummary.inProgress}</p>
                </div>
                <div>
                  <p className="text-slate-400">Resolved today</p>
                  <p className="mt-1 font-semibold text-emerald-500">{helpdeskSummary.resolvedToday}</p>
                </div>
              </div>
              <Link href="/app/helpdesk" className="mt-3 inline-flex text-sm font-medium text-blue-600 no-underline">
                Open helpdesk
              </Link>
            </div>
          </div>
        </SectionFrame>

        <SectionFrame title="Upcoming events">
          <div className="space-y-3">
            {upcomingEvents.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 px-3.5 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800">{item.label}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
                </div>
                <span className="text-lg font-semibold tracking-tight text-slate-900">{item.count}</span>
              </div>
            ))}
          </div>
        </SectionFrame>
      </section>

      <SectionFrame title="Quick actions">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            { label: 'Add employee', href: '/app/employees', tone: 'blue' },
            { label: 'Review leave', href: '/app/leave', tone: 'green' },
            { label: 'Open attendance', href: '/app/attendance', tone: 'teal' },
            { label: 'Open payroll', href: '/app/payroll', tone: 'amber' },
            { label: 'Post announcement', href: '/app/announcements', tone: 'purple' },
            { label: 'Open helpdesk', href: '/app/helpdesk', tone: 'red' }
          ].map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`rounded-[1.15rem] border px-4 py-3 text-center text-sm font-medium no-underline transition hover:shadow-sm ${toneStyles[item.tone as DashboardKpi['tone']].card}`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </SectionFrame>
    </div>
  );
}
