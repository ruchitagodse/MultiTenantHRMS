'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { TableLoading } from '@/components/ui/table-loading';
import { AttendancePagination } from '@/components/attendance/attendance-pagination';
import {
  tenantAttendanceAuditActionLabels,
  type TenantAttendanceAuditEvent
} from '@/modules/attendance/attendance-audit.types';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import { AttendanceTabs } from '@/components/attendance/attendance-tabs';

type AttendanceAuditWorkspaceProps = {
  events: TenantAttendanceAuditEvent[];
  filters: {
    fromDate?: string | null;
    toDate?: string | null;
    action?: string | null;
    employeeSearch?: string | null;
    actorSearch?: string | null;
    entityType?: string | null;
  };
  dateDisplaySettings: DateDisplaySettings;
  timezone: string;
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
};

const actionOptions = [
  { value: 'all', label: 'All actions' },
  ...Object.entries(tenantAttendanceAuditActionLabels).map(([value, label]) => ({
    value,
    label
  }))
];

const entityOptions = [
  { value: 'all', label: 'All record types' },
  { value: 'attendance_day', label: 'Attendance day' },
  { value: 'attendance_session', label: 'Attendance session' },
  { value: 'attendance_break', label: 'Attendance break' },
  { value: 'attendance_correction_request', label: 'Correction request' },
  { value: 'membership', label: 'Membership / device access' }
];

const isActionOption = (value: string) => actionOptions.some((option) => option.value === value);
const isEntityOption = (value: string) => entityOptions.some((option) => option.value === value);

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
  value
}: {
  label: string;
  value: string | number;
}) => {
  return (
    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
          {label}
        </p>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
    </div>
  );
};

export function AttendanceAuditWorkspace({
  events,
  filters,
  dateDisplaySettings,
  timezone,
  pagination
}: AttendanceAuditWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selectedEvent, setSelectedEvent] = useState<TenantAttendanceAuditEvent | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const trimmedAction = filters.action?.trim() || 'all';
  const activeAction = isActionOption(trimmedAction) ? trimmedAction : 'all';
  const trimmedEntity = filters.entityType?.trim() || 'all';
  const activeEntity = isEntityOption(trimmedEntity) ? trimmedEntity : 'all';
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

    const handleDrawerKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedEvent(null);
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) {
        return;
      }
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
        )
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleDrawerKeyDown);

    const previousFocus = document.activeElement as HTMLElement | null;
    drawerRef.current?.focus();

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleDrawerKeyDown);
      (lastTriggerRef.current ?? previousFocus)?.focus?.();
    };
  }, [selectedEvent]);

  const closeDrawer = () => {
    setSelectedEvent(null);
  };

  const navigateWithFilters = (nextPage: number, nextPageSize = pagination.pageSize) => {
    const params = new URLSearchParams();
    if (filters.fromDate) params.set('fromDate', filters.fromDate);
    if (filters.toDate) params.set('toDate', filters.toDate);
    if (activeAction !== 'all') params.set('action', activeAction);
    if (filters.employeeSearch) params.set('employeeSearch', filters.employeeSearch);
    if (filters.actorSearch) params.set('actorSearch', filters.actorSearch);
    if (activeEntity !== 'all') params.set('entityType', activeEntity);
    params.set('page', String(nextPage));
    params.set('pageSize', String(nextPageSize));
    startTransition(() => {
      router.push(`/app/attendance/audit?${params.toString()}`);
    });
  };

  const submitFilters = (form: HTMLFormElement) => {
    const formData = new FormData(form);
    const getFormValue = (name: string, fallback = '') => {
      const value = formData.get(name);
      return typeof value === 'string' ? value.trim() : fallback;
    };
    const fromDate = getFormValue('fromDate');
    const toDate = getFormValue('toDate');
    const action = getFormValue('action', 'all');
    const employeeSearch = getFormValue('employeeSearch');
    const actorSearch = getFormValue('actorSearch');
    const entityType = getFormValue('entityType', 'all');

    if (fromDate && !/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
      setFilterError('From date must use YYYY-MM-DD format.');
      return;
    }
    if (toDate && !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      setFilterError('To date must use YYYY-MM-DD format.');
      return;
    }
    if (entityType !== 'all' && !isEntityOption(entityType)) {
      setFilterError('Select a valid record type.');
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setFilterError('From date must be on or before the To date.');
      return;
    }

    setFilterError(null);
    const params = new URLSearchParams();
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    if (action !== 'all') params.set('action', action);
    if (employeeSearch) params.set('employeeSearch', employeeSearch);
    if (actorSearch) params.set('actorSearch', actorSearch);
    if (entityType !== 'all') params.set('entityType', entityType);
    params.set('page', '1');
    params.set('pageSize', String(pagination.pageSize));
    startTransition(() => {
      router.push(`/app/attendance/audit?${params.toString()}`);
    });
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
      <AttendanceTabs active="audit" />
      <PageHeader
        label="Audit"
        title="Tenant activity audit log"
        subtitle="Review attendance and device-access activity, with full technical details in a side drawer."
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
        <CountPill label="Visible events" value={events.length} />
        <CountPill label="Employees touched" value={uniqueEmployeeCount} />
        <CountPill label="Current filter" value={activeActionLabel} />
        <CountPill label="Timezone" value={timezone} />
      </section>

      <SectionCard
        label="Search and refine"
        title="Audit filters"
        description="Narrow the activity log by employee, actor, record type, action, or date range."
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitFilters(event.currentTarget);
          }}
          className="space-y-6"
        >
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2 md:grid-cols-3">
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-deep)]">
            <span>Employee</span>
            <input
              name="employeeSearch"
              defaultValue={filters.employeeSearch ?? ''}
              placeholder="Search by name, code, or ID"
              className="control-input normal-case tracking-normal placeholder:normal-case"
              disabled={pending}
            />
            </label>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-deep)]">
            <span>Changed by</span>
            <input
              name="actorSearch"
              defaultValue={filters.actorSearch ?? ''}
              placeholder="Search by name or email"
              className="control-input normal-case tracking-normal placeholder:normal-case"
              disabled={pending}
            />
            </label>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-deep)]">
            <span>Record type</span>
            <select name="entityType" defaultValue={activeEntity} className="control-input" disabled={pending}>
              {entityOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            </label>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-deep)]">
            <span>Action</span>
            <select name="action" defaultValue={activeAction} className="control-input" disabled={pending}>
              {actionOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            </label>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-deep)]">
            <span>From date</span>
            <FormattedDateInput
              name="fromDate"
              defaultValue={filters.fromDate ?? ''}
              disabled={pending}
              className="control-input normal-case tracking-normal"
            />
            </label>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-deep)]">
            <span>To date</span>
            <FormattedDateInput
              name="toDate"
              defaultValue={filters.toDate ?? ''}
              disabled={pending}
              className="control-input normal-case tracking-normal"
            />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[color:var(--border)] pt-6">
            <button type="submit" className="btn-primary min-w-40 !rounded-2xl" disabled={pending}>
              {pending ? 'Applying filters...' : 'Apply filters'}
            </button>
            <button
              type="button"
              className="btn-secondary min-w-28 !rounded-2xl"
              disabled={pending}
              onClick={() => {
                setFilterError(null);
                startTransition(() => {
                  router.push(`/app/attendance/audit?page=1&pageSize=${pagination.pageSize}`);
                });
              }}
            >
              {pending ? 'Resetting...' : 'Reset'}
            </button>
          </div>
        </form>
        {filterError ? <p className="feedback-error mt-4" role="alert">{filterError}</p> : null}
        <div className="mt-8 border-t border-[color:var(--border)] pt-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Audit table</h2>
              <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                Showing the latest {String(events.length)} tenant activity event{events.length === 1 ? '' : 's'} recorded in {timezone}.
              </p>
            </div>
          </div>
        <div className={`relative overflow-hidden rounded-[1.25rem] border border-[color:var(--border)] bg-white transition-opacity ${pending ? 'opacity-50' : 'opacity-100'}`} aria-busy={pending}>
          <TableLoading pending={pending} />
          <div className="table-shell overflow-x-auto">
            <table className="min-w-[1120px] w-full border-collapse">
              <thead className="bg-[color:var(--surface-muted)] text-left text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                <tr>
                  <th className="w-16 px-4 py-3">Sr.</th>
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
                  tableRows.map(({ event, actor, employee }, index) => (
                    <tr key={event.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4 align-top text-sm text-[color:var(--text-muted)]">
                        {(pagination.page - 1) * pagination.pageSize + index + 1}
                      </td>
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
                        {event.employeeId ? (
                          <Link href={`/app/employees/${event.employeeId}`} className="font-semibold text-slate-900 hover:underline">
                            {employee.label}
                          </Link>
                        ) : <div className="font-semibold text-slate-900">{employee.label}</div>}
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
                            lastTriggerRef.current = document.activeElement as HTMLButtonElement;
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
                    <td className="px-4 py-10 text-center text-sm text-[color:var(--text-muted)]" colSpan={7}>
                      No tenant activity audit events found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-4 text-xs leading-6 text-[color:var(--text-soft)]">
          This viewer includes attendance activity, device-restriction setting changes, and denied restricted-device attendance actions.
        </p>
        <AttendancePagination
          start={pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1}
          end={Math.min(pagination.page * pagination.pageSize, pagination.totalCount)}
          total={pagination.totalCount}
          page={pagination.page}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          pending={pending}
          onPageChange={(nextPage) => { navigateWithFilters(nextPage); }}
          onPageSizeChange={(nextPageSize) => { navigateWithFilters(1, nextPageSize); }}
        />
        </div>
      </SectionCard>

      {selectedEvent ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close audit details"
            className="absolute inset-0 bg-slate-950/45"
            onClick={closeDrawer}
          />
          <aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="attendance-audit-drawer-title"
            className="absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col border-l border-[color:var(--border)] bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] p-6">
              <div>
                <p className="section-label">Audit details</p>
                <h2 id="attendance-audit-drawer-title" className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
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
