'use client';

import Link from 'next/link';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import type { EssHolidayPageData, EssHolidayRecord } from '@/modules/ess-portal';
import { formatDisplayDate, type DateDisplaySettings } from '@/shared/config/date-display';

type EssHolidaysWorkspaceProps = {
  data: EssHolidayPageData;
};

const formatHolidayScopeLabel = (scope: EssHolidayRecord['scope']) =>
  scope === 'tenant' ? 'Tenant-wide' : 'Department';

const formatHolidayTypeLabel = (holidayType: EssHolidayRecord['holidayType']) =>
  holidayType === 'compulsory' ? 'Compulsory' : 'Optional';

export function EssHolidaysWorkspace({ data }: EssHolidaysWorkspaceProps) {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const { employee, holidays, summary } = data;

  return (
    <div className="space-y-6">
      <section className="surface-card overflow-hidden">
        <div className="grid gap-0 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="p-6 md:p-8">
            <p className="section-label">ESS holidays</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 md:text-[2.35rem]">
              Holiday calendar
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[color:var(--text-muted)] md:text-base md:leading-8">
              View the holidays that apply to your account. This includes tenant-wide holidays and,
              when applicable, holidays mapped to your department.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/ess/attendance" className="btn-secondary">
                Open attendance
              </Link>
              <Link href="/ess/leave" className="btn-secondary">
                Open leave
              </Link>
            </div>
          </div>

          <div className="surface-muted p-6 md:p-8">
            <p className="section-label">Your context</p>
            <div className="mt-4 space-y-3 text-sm leading-7 text-[color:var(--text-muted)]">
              <p>
                <strong className="text-slate-900">Employee:</strong> {employee.displayName}
              </p>
              <p>
                <strong className="text-slate-900">Department:</strong>{' '}
                {employee.departmentName ?? 'Not linked'}
              </p>
              <p>
                <strong className="text-slate-900">Designation:</strong>{' '}
                {employee.designation ?? 'Not set'}
              </p>
              <p>
                <strong className="text-slate-900">Office:</strong>{' '}
                {employee.office ?? 'Not linked'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Visible holidays"
          value={summary.totalVisible}
          hint="All holidays available to your employee profile."
          tone="brand"
        />
        <StatCard
          label="Tenant-wide"
          value={summary.tenantWide}
          hint="Holidays that apply across the tenant."
          tone="success"
        />
        <StatCard
          label="Department scoped"
          value={summary.departmentScoped}
          hint="Holidays linked to your department."
          tone="neutral"
        />
        <StatCard
          label="Next holiday"
          value={
            summary.nextHoliday
              ? formatDisplayDate(summary.nextHoliday.holidayDateKey, 'Not set', dateDisplaySettings)
              : 'Not set'
          }
          hint={summary.nextHoliday ? summary.nextHoliday.name : 'No upcoming holiday recorded.'}
          tone="warning"
        />
      </div>

      <SectionCard
        title="Holiday list"
        description="The list is read-only for ESS users and stays aligned with the tenant holiday calendar."
      >
        {holidays.length === 0 ? (
          <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
            No holidays are available for your profile yet.
          </div>
        ) : (
          <div className="grid gap-4">
            {holidays.map((holiday) => (
              <article key={holiday.id} className="surface-muted border border-[color:var(--border)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-semibold text-slate-900">{holiday.name}</h3>
                      <span className="status-pill-brand">
                        {formatHolidayScopeLabel(holiday.scope)}
                      </span>
                      <span
                        className={
                          holiday.holidayType === 'compulsory'
                            ? 'status-pill-warning'
                            : 'status-pill-neutral'
                        }
                      >
                        {formatHolidayTypeLabel(holiday.holidayType)}
                      </span>
                      {holiday.isToday ? <span className="status-pill-warning">Today</span> : null}
                      {holiday.isUpcoming && !holiday.isToday ? (
                        <span className="status-pill-success">Upcoming</span>
                      ) : null}
                    </div>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {formatDisplayDate(holiday.holidayDateKey, '--', dateDisplaySettings)}
                      {holiday.departmentName ? ` - ${holiday.departmentName}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="status-pill-neutral">
                      {holiday.appliesToEmployeeDepartment
                        ? 'Matches your department'
                        : 'Company-wide'}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
