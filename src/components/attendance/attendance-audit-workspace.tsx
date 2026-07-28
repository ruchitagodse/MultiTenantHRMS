'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import {
  tenantAttendanceAuditActionLabels,
  type TenantAttendanceAuditEvent
} from '@/modules/attendance/attendance-audit.types';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type AttendanceAuditWorkspaceProps = {
  events: TenantAttendanceAuditEvent[];
  filters: {
    fromDate?: string | null;
    toDate?: string | null;
    action?: string | null;
  };
  dateDisplaySettings: DateDisplaySettings;
  timezone: string;
};

const actionOptions = [
  { value: 'all', label: 'All actions' },
  ...Object.entries(tenantAttendanceAuditActionLabels).map(([value, label]) => ({
    value,
    label
  }))
];

const isActionOption = (value: string) => actionOptions.some((option) => option.value === value);

const formatJson = (value: unknown) => {
  if (value === null || value === undefined) {
    return 'No data recorded.';
  }

  if (typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>);

    if (entries.length === 0) {
      return 'No data recorded.';
    }
  }

  return JSON.stringify(value, null, 2);
};

const formatIdentity = (
  primary: string | null,
  secondary: string | null,
  fallback: string
) => ({
  label: primary?.trim() || secondary?.trim() || fallback,
  meta: secondary?.trim() || null
});

const formatTimeSummary = (event: TenantAttendanceAuditEvent, timezone: string, dateDisplaySettings: DateDisplaySettings) =>
  formatDisplayDateTimeInTimeZone(event.createdAt, timezone, '--', dateDisplaySettings);

const formatBusinessContext = (event: TenantAttendanceAuditEvent, dateDisplaySettings: DateDisplaySettings) => {
  const parts = [
    event.businessDateKey ? `Business date ${formatDisplayDate(event.businessDateKey, '--', dateDisplaySettings)}` : null,
    event.employeeDisplayName || event.employeeCode || event.employeeId
      ? `Employee ${formatIdentity(event.employeeDisplayName, event.employeeCode, event.employeeId ?? '').label}`
      : null,
    event.sessionId ? `Session ${event.sessionId}` : null,
    event.breakId ? `Break ${event.breakId}` : null
  ].filter(Boolean);

  return parts.length ? parts.join(' | ') : 'No business context';
};

const CountPill = ({
  label,
  value,
  tone = 'neutral'
}: {
  label: string;
  value: string | number;
  tone?: 'neutral' | 'brand' | 'success' | 'warning';
}) => {
  const toneClass =
    tone === 'success'
      ? 'status-pill-success'
      : tone === 'warning'
        ? 'status-pill-warning'
        : tone === 'brand'
          ? 'status-pill-brand'
          : 'status-pill-neutral';

  return (
    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
          {label}
        </p>
        <span className={toneClass}>{tone}</span>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
    </div>
  );
};

export function AttendanceAuditWorkspace({
  events,
  filters,
  dateDisplaySettings,
  timezone
}: AttendanceAuditWorkspaceProps) {
  const [selectedEvent, setSelectedEvent] = useState<TenantAttendanceAuditEvent | null>(null);
  const trimmedAction = filters.action?.trim() || 'all';
  const activeAction = isActionOption(trimmedAction) ? trimmedAction : 'all';
  const activeActionLabel =
    activeAction === 'all'
      ? 'All actions'
      : tenantAttendanceAuditActionLabels[
          activeAction as keyof typeof tenantAttendanceAuditActionLabels
        ];

  const uniqueEmployeeCount = new Set(
    events.map((event) => event.employeeId ?? event.employeeDisplayName ?? event.entityId)
  ).size;

  const selectedActionLabel = selectedEvent
    ? tenantAttendanceAuditActionLabels[selectedEvent.action]
    : null;

  useEffect(() => {
    if (!selectedEvent) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedEvent(null);
      }
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [selectedEvent]);

  const closeDrawer = () => {
    setSelectedEvent(null);
  };

  const tableRows = useMemo(() => {
    return events.map((event) => {
      const actor = formatIdentity(event.actorDisplayName, event.actorEmail, event.actorUserId);
      const employee = formatIdentity(
        event.employeeDisplayName,
        event.employeeCode,
        event.employeeId ?? event.entityId
      );

      return { event, actor, employee };
    });
  }, [events]);

  return (
    <>
      <PageHeader
        label="Attendance"
        title="Tenant attendance audit log"
        subtitle="A clean table of the important change data, with full technical details in a side drawer."
        actions={
          <Link
            href="/app/attendance"
            className="rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
          >
            Back to attendance
          </Link>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <CountPill label="Visible events" value={events.length} tone="brand" />
        <CountPill label="Employees touched" value={uniqueEmployeeCount} tone="success" />
        <CountPill label="Current filter" value={activeActionLabel} tone="warning" />
        <CountPill label="Timezone" value={timezone} tone="neutral" />
      </section>

      <SectionCard
        title="Filters"
        description="Use these filters to narrow the audit list. The drawer will keep the full record hidden until you need it."
      >
        <form
          method="get"
          action="/app/attendance/audit"
          className="grid gap-4 lg:grid-cols-[1fr_1fr_1fr_auto_auto]"
        >
          <label className="space-y-2 text-sm">
            <span className="font-medium text-slate-700">From date</span>
            <FormattedDateInput
                            name="fromDate"
              defaultValue={filters.fromDate ?? ''}
              className="control-input"
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium text-slate-700">To date</span>
            <FormattedDateInput
                            name="toDate"
              defaultValue={filters.toDate ?? ''}
              className="control-input"
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium text-slate-700">Action</span>
            <select name="action" defaultValue={activeAction} className="control-input">
              {actionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn-primary self-end">
            Apply filters
          </button>
          <Link href="/app/attendance/audit" className="btn-secondary self-end text-center">
            Reset
          </Link>
        </form>
      </SectionCard>

      <SectionCard
        title="Audit table"
        description={`Showing the latest ${String(events.length)} tenant-side attendance event${events.length === 1 ? '' : 's'} recorded in ${timezone}.`}
      >
        <div className="overflow-hidden rounded-[1.25rem] border border-[color:var(--border)] bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-[1120px] w-full border-collapse">
              <thead className="bg-[color:var(--surface-muted)] text-left text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Changed by</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.length ? (
                  tableRows.map(({ event, actor, employee }) => (
                    <tr key={event.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4 align-top text-sm text-slate-900">
                        <div className="font-semibold">
                          {formatTimeSummary(event, timezone, dateDisplaySettings)}
                        </div>
                        <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {event.correlationId ?? 'No correlation id'}
                        </div>
                      </td>
                      <td className="px-4 py-4 align-top text-sm">
                        <span className="inline-flex rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-white">
                          {tenantAttendanceAuditActionLabels[event.action]}
                        </span>
                      </td>
                      <td className="px-4 py-4 align-top text-sm">
                        <div className="font-semibold text-slate-900">{employee.label}</div>
                        <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {employee.meta ?? event.employeeId ?? 'Employee not recorded'}
                        </div>
                      </td>
                      <td className="px-4 py-4 align-top text-sm">
                        <div className="font-semibold text-slate-900">{actor.label}</div>
                        <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {actor.meta ?? event.actorRole ?? 'Unknown role'}
                        </div>
                      </td>
                      <td className="px-4 py-4 align-top text-sm text-[color:var(--text-muted)]">
                        <div className="font-medium text-slate-900">{event.summary}</div>
                        <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {formatBusinessContext(event, dateDisplaySettings)}
                        </div>
                      </td>
                      <td className="px-4 py-4 align-top text-sm">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEvent(event);
                          }}
                          className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-[color:var(--brand-strong)] transition hover:bg-[color:var(--surface-muted)]"
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="px-4 py-10 text-center text-sm text-[color:var(--text-muted)]" colSpan={6}>
                      No tenant-side attendance audit events found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-4 text-xs leading-6 text-[color:var(--text-soft)]">
          Tenant-side only means session creation or correction, break creation or correction, and correction request review events.
          Employee check-in, check-out, break start, and break end actions stay out of this viewer on purpose.
        </p>
      </SectionCard>

      {selectedEvent ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close audit details"
            className="absolute inset-0 bg-slate-950/45"
            onClick={closeDrawer}
          />
          <aside className="absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col border-l border-[color:var(--border)] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] p-6">
              <div>
                <p className="section-label">Audit details</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {selectedActionLabel ?? 'Audit event'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  {selectedEvent.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="rounded-full border border-[color:var(--border)] px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    Time
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {formatTimeSummary(selectedEvent, timezone, dateDisplaySettings)}
                  </p>
                </div>
                <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    Employee
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {formatIdentity(
                      selectedEvent.employeeDisplayName,
                      selectedEvent.employeeCode,
                      selectedEvent.employeeId ?? selectedEvent.entityId
                    ).label}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {selectedEvent.employeeCode ?? selectedEvent.employeeId ?? 'Employee not recorded'}
                  </p>
                </div>
                <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    Changed by
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {formatIdentity(
                      selectedEvent.actorDisplayName,
                      selectedEvent.actorEmail,
                      selectedEvent.actorUserId
                    ).label}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {selectedEvent.actorRole ?? 'Unknown role'}
                  </p>
                </div>
                <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    Context
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {selectedEvent.businessDateKey
                      ? formatDisplayDate(selectedEvent.businessDateKey, '--', dateDisplaySettings)
                      : '--'}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {selectedEvent.requestMethod ?? 'System write'}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <SectionCard title="Change summary" variant="muted">
                  <div className="space-y-3 text-sm leading-7 text-slate-900">
                    <p>
                      <strong className="text-slate-700">Action:</strong>{' '}
                      {tenantAttendanceAuditActionLabels[selectedEvent.action]}
                    </p>
                    <p>
                      <strong className="text-slate-700">Entity:</strong>{' '}
                      {selectedEvent.entityType.replaceAll('_', ' ')}
                    </p>
                    <p>
                      <strong className="text-slate-700">Correlation:</strong>{' '}
                      {selectedEvent.correlationId ?? '--'}
                    </p>
                    <p>
                      <strong className="text-slate-700">Request path:</strong>{' '}
                      {selectedEvent.requestPath ?? '--'}
                    </p>
                  </div>
                </SectionCard>
                <SectionCard title="Business context" variant="muted">
                  <div className="space-y-3 text-sm leading-7 text-slate-900">
                    <p>
                      <strong className="text-slate-700">Employee ID:</strong>{' '}
                      {selectedEvent.employeeId ?? '--'}
                    </p>
                    <p>
                      <strong className="text-slate-700">Session ID:</strong>{' '}
                      {selectedEvent.sessionId ?? '--'}
                    </p>
                    <p>
                      <strong className="text-slate-700">Break ID:</strong>{' '}
                      {selectedEvent.breakId ?? '--'}
                    </p>
                    <p>
                      <strong className="text-slate-700">IP address:</strong>{' '}
                      {selectedEvent.ipAddress ?? '--'}
                    </p>
                    <p>
                      <strong className="text-slate-700">User agent:</strong>{' '}
                      {selectedEvent.userAgent ?? '--'}
                    </p>
                  </div>
                </SectionCard>
              </div>

              <div className="mt-5 grid gap-4 xl:grid-cols-3">
                <SectionCard title="Before" variant="muted">
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-white p-4 text-xs leading-6 text-slate-700">
                    {formatJson(selectedEvent.beforeData)}
                  </pre>
                </SectionCard>
                <SectionCard title="After" variant="muted">
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-white p-4 text-xs leading-6 text-slate-700">
                    {formatJson(selectedEvent.afterData)}
                  </pre>
                </SectionCard>
                <SectionCard title="Metadata" variant="muted">
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-white p-4 text-xs leading-6 text-slate-700">
                    {formatJson(selectedEvent.metadata)}
                  </pre>
                </SectionCard>
              </div>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
