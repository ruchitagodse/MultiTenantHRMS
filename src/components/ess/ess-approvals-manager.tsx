'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate, type DateDisplaySettings } from '@/shared/config/date-display';

type ApprovalRequest = {
  id: string;
  employeeId: string;
  leaveType: string;
  startDateKey: string;
  endDateKey: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'declined' | 'cancelled';
  reviewReason: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  cancelSource?: 'employee' | 'manager' | 'hr_admin' | null;
  accounting: {
    totalDays: number;
    paidDays: number;
    lopDays: number;
    label: string;
  };
  approvals: {
    manager: {
      status: 'not_required' | 'waiting' | 'pending' | 'approved' | 'declined';
      label: string;
      required: boolean;
      reviewReason: string | null;
    };
    hr: {
      status: 'not_required' | 'waiting' | 'pending' | 'approved' | 'declined';
      label: string;
      required: boolean;
      reviewReason: string | null;
    };
  };
  employee: {
    id: string;
    displayName: string;
    email: string;
  } | null;
};

type ApprovalWorkspace = {
  todayDateKey: string;
  policy: {
    approvalMode: 'manager_only' | 'hr_only' | 'manager_then_hr' | 'manager_and_hr_parallel';
    finalApprovalAuthority: 'manager' | 'hr' | 'both';
  };
  canManagerReview: boolean;
  actionLabel: string;
  summary: {
    directReportsCount: number;
    pendingCount: number;
    approvedCount: number;
    declinedCount: number;
    cancelledCount: number;
  };
  leaveRequests: ApprovalRequest[];
};

type FiltersState = {
  search: string;
  status: '' | ApprovalRequest['status'];
  leaveType: string;
  fromDate: string;
  toDate: string;
};

const DEFAULT_FILTERS: FiltersState = {
  search: '',
  status: '',
  leaveType: '',
  fromDate: '',
  toDate: ''
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);
  const errorData = data as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(errorData?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const getStatusClassName = (status: ApprovalRequest['status']) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'declined'
      ? 'status-pill-danger'
      : status === 'cancelled'
        ? 'status-pill-neutral'
        : 'status-pill-warning';

const getApprovalStageClassName = (
  status: ApprovalRequest['approvals']['manager']['status']
) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'declined'
      ? 'status-pill-danger'
      : status === 'not_required'
        ? 'status-pill-neutral'
        : status === 'waiting'
          ? 'status-pill-brand'
          : 'status-pill-warning';

const toCsvValue = (value: string | null | undefined) =>
  `"${(value ?? '').replaceAll('"', '""')}"`;

const addDaysToDateKey = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const canCancelLeaveRequest = (request: ApprovalRequest, todayDateKey: string) => {
  const graceEndKey = addDaysToDateKey(request.startDateKey, 7);

  return (
    (request.status === 'pending' || request.status === 'approved') &&
    todayDateKey >= request.startDateKey &&
    todayDateKey <= graceEndKey
  );
};

export function EssApprovalsManager() {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const [workspace, setWorkspace] = useState<ApprovalWorkspace | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const todayKey = workspace?.todayDateKey ?? '';

  const loadWorkspace = () => {
    startTransition(() => {
      void (async () => {
        setError(null);

        try {
          const nextWorkspace = await requestJson<ApprovalWorkspace>('/api/ess/approvals');
          setWorkspace(nextWorkspace);
        } catch (loadError) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load approvals');
        }
      })();
    });
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const leaveTypeOptions = useMemo(
    () =>
      [
        ...new Set(
          (workspace?.leaveRequests ?? []).map((request) => request.leaveType).filter(Boolean)
        )
      ].sort((left, right) => left.localeCompare(right)),
    [workspace?.leaveRequests]
  );

  const filteredRequests = useMemo(() => {
    const requests = workspace?.leaveRequests ?? [];
    const search = appliedFilters.search.trim().toLowerCase();

    return requests.filter((request) => {
      const matchesSearch =
        !search ||
        request.employee?.displayName.toLowerCase().includes(search) ||
        request.employee?.email.toLowerCase().includes(search) ||
        request.leaveType.toLowerCase().includes(search) ||
        request.startDateKey.includes(search) ||
        request.endDateKey.includes(search);

      const matchesStatus = !appliedFilters.status || request.status === appliedFilters.status;
      const matchesLeaveType =
        !appliedFilters.leaveType || request.leaveType === appliedFilters.leaveType;
      const matchesFromDate =
        !appliedFilters.fromDate || request.startDateKey >= appliedFilters.fromDate;
      const matchesToDate =
        !appliedFilters.toDate || request.endDateKey <= appliedFilters.toDate;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesLeaveType &&
        matchesFromDate &&
        matchesToDate
      );
    });
  }, [appliedFilters, workspace?.leaveRequests]);

  const reviewRequest = (request: ApprovalRequest, action: 'approve' | 'decline') => {
    const requestId = request.id;
    setStatusMessage(null);
    setError(null);

    startTransition(() => {
      void (async () => {
        try {
          await requestJson(`/api/ess/approvals/${requestId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              action,
              reviewReason: reviewNotes[requestId] || null
            })
          });

          setStatusMessage(
            action === 'approve'
              ? 'Leave request approved. ' +
                request.accounting.label +
                ' Paid ' +
                String(request.accounting.paidDays) +
                ' | LOP ' +
                String(request.accounting.lopDays) +
                '.'
              : 'Leave request declined.'
          );
          loadWorkspace();
        } catch (reviewError) {
          setError(
            reviewError instanceof Error ? reviewError.message : 'Unable to review leave request'
          );
        }
      })();
    });
  };

  const cancelRequest = (requestId: string) => {
    const reason = window.prompt('Please enter cancellation reason');
    if (!reason || !reason.trim()) {
      setError('Cancellation reason is required for manager.');
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(() => {
      void (async () => {
        try {
          await requestJson(`/api/ess/approvals/${requestId}`, {
            method: 'DELETE',
            body: JSON.stringify({ reason: reason.trim() })
          });

          setStatusMessage('Leave request cancelled.');
          loadWorkspace();
        } catch (cancelError) {
          setError(
            cancelError instanceof Error ? cancelError.message : 'Unable to cancel leave request'
          );
        }
      })();
    });
  };

  const downloadCsv = () => {
  const rows = [
      ['Employee', 'Email', 'Leave Type', 'Start Date', 'End Date', 'Status', 'Paid Days', 'LOP Days', 'Reason', 'Review Note'].join(','),
        ...filteredRequests.map((request) =>
          [
            toCsvValue(request.employee?.displayName),
            toCsvValue(request.employee?.email),
          toCsvValue(request.leaveType),
          toCsvValue(formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)),
          toCsvValue(formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)),
          toCsvValue(request.status),
          toCsvValue(String(request.accounting.paidDays)),
          toCsvValue(String(request.accounting.lopDays)),
          toCsvValue(request.reason),
            toCsvValue(request.reviewReason)
          ].join(',')
        )
      ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'manager-approvals.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const summary = workspace?.summary ?? {
    directReportsCount: 0,
    pendingCount: 0,
    approvedCount: 0,
    declinedCount: 0,
    cancelledCount: 0
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Direct reports"
          value={summary.directReportsCount}
          hint="Employees currently in this reporting line."
          tone="brand"
        />
        <StatCard
          label="Pending"
          value={summary.pendingCount}
          hint="Requests still waiting in the manager queue."
          tone="warning"
        />
        <StatCard
          label="Approved"
          value={summary.approvedCount}
          hint="Requests already approved from this queue."
          tone="success"
        />
        <StatCard
          label="Declined"
          value={summary.declinedCount}
          hint="Requests declined and kept in history."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      {workspace ? <p className="feedback-warning">{workspace.actionLabel}</p> : null}

      <SectionCard
        label="Approvals"
        title="Manager approvals"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                downloadCsv();
              }}
              className="btn-secondary"
            >
              Export
            </button>
            <button
              type="button"
              onClick={() => {
                loadWorkspace();
              }}
              className="btn-secondary"
            >
              Refresh
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)]">
            <input
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              className="control-input"
              placeholder="Search employee, email, leave type"
            />
            <select
              value={filters.status}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  status: event.target.value as FiltersState['status']
                }));
              }}
              className="control-input"
            >
              <option value="">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="declined">Declined</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={filters.leaveType}
              onChange={(event) => {
                setFilters((current) => ({ ...current, leaveType: event.target.value }));
              }}
              className="control-input"
            >
              <option value="">All Leave Types</option>
              {leaveTypeOptions.map((leaveType) => (
                <option key={leaveType} value={leaveType}>
                  {leaveType}
                </option>
              ))}
            </select>
            <FormattedDateInput
                            value={filters.fromDate}
              onChange={(event) => {
                setFilters((current) => ({ ...current, fromDate: event.target.value }));
              }}
              className="control-input"
              aria-label="From date"
            />
            <DateInputAssist mode="date" value={filters.fromDate} settings={dateDisplaySettings} />
            <FormattedDateInput
                            value={filters.toDate}
              onChange={(event) => {
                setFilters((current) => ({ ...current, toDate: event.target.value }));
              }}
              className="control-input"
              aria-label="To date"
            />
            <DateInputAssist mode="date" value={filters.toDate} settings={dateDisplaySettings} />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setAppliedFilters(filters);
                setStatusMessage(null);
              }}
              className="btn-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters(DEFAULT_FILTERS);
                setAppliedFilters(DEFAULT_FILTERS);
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          </div>

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[1.2fr_0.8fr_0.75fr_0.75fr_0.8fr_0.8fr_0.7fr_1.2fr]">
              <span>Employee</span>
              <span>Leave Type</span>
              <span>Start Date</span>
              <span>End Date</span>
              <span>Manager Approval</span>
              <span>HR Approval</span>
              <span>Final Status</span>
              <span>Action</span>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No leave requests match the current filters.
              </div>
            ) : (
              filteredRequests.map((request) => (
                <div
                  key={request.id}
                  className="table-grid-row items-start lg:grid-cols-[1.2fr_0.8fr_0.75fr_0.75fr_0.8fr_0.8fr_0.7fr_1.2fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {request.employee?.displayName ?? 'Employee'}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {request.employee?.email ?? 'No email'}
                    </p>
                    {request.reason ? (
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Reason: {request.reason}
                      </p>
                    ) : null}
                    {request.reviewReason ? (
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Review note: {request.reviewReason}
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Policy result: {request.accounting.label}
                    </p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      Paid {request.accounting.paidDays} | LOP {request.accounting.lopDays}
                    </p>
                  </div>

                  <p className="text-sm text-slate-700">{request.leaveType}</p>
                  <p className="text-sm text-slate-700">
                    {formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)}
                  </p>
                  <p className="text-sm text-slate-700">
                    {formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)}
                  </p>
                  <div className="space-y-2">
                    <span className={getApprovalStageClassName(request.approvals.manager.status)}>
                      {request.approvals.manager.label}
                    </span>
                    {request.approvals.manager.reviewReason ? (
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {request.approvals.manager.reviewReason}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    <span className={getApprovalStageClassName(request.approvals.hr.status)}>
                      {request.approvals.hr.label}
                    </span>
                    {request.approvals.hr.reviewReason ? (
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {request.approvals.hr.reviewReason}
                      </p>
                    ) : null}
                  </div>
                  <div>
              <span className={getStatusClassName(request.status)}>{request.status}</span>
                  </div>

                  {request.approvals.manager.status === 'pending' ? (
                    <div className="w-full max-w-xl space-y-3">
                      <input
                        value={reviewNotes[request.id] ?? ''}
                        onChange={(event) => {
                          setReviewNotes((current) => ({
                            ...current,
                            [request.id]: event.target.value
                          }));
                        }}
                        className="control-input min-w-[16rem]"
                        placeholder="Optional review note"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            reviewRequest(request, 'decline');
                          }}
                          disabled={pending}
                          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            reviewRequest(request, 'approve');
                          }}
                          disabled={pending}
                          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[color:var(--success)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Approve
                        </button>
                        {canCancelLeaveRequest(request, todayKey) ? (
                          <button
                            type="button"
                            onClick={() => {
                              cancelRequest(request.id);
                            }}
                            disabled={pending}
                            className="btn-secondary !rounded-xl !px-4 !py-2"
                          >
                            Cancel
                          </button>
                        ) : (
                          <p className="text-xs text-[color:var(--text-muted)]">
                            Cancellation is available from {request.startDateKey} through{' '}
                            {addDaysToDateKey(request.startDateKey, 7)}.
                          </p>
                        )}
                      </div>
                    </div>
                  ) : request.status === 'approved' || request.status === 'pending' ? (
                    canCancelLeaveRequest(request, todayKey) ? (
                      <div className="w-full max-w-md space-y-3">
                        <button
                          type="button"
                          onClick={() => {
                            cancelRequest(request.id);
                          }}
                          disabled={pending}
                          className="btn-secondary"
                        >
                          Cancel leave
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-[color:var(--text-muted)]">
                        This leave can be cancelled from {request.startDateKey} through{' '}
                        {addDaysToDateKey(request.startDateKey, 7)} on the manager screen.
                      </p>
                    )
                  ) : (
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {request.status === 'cancelled'
                        ? request.cancelSource === 'employee'
                          ? 'Cancelled by employee'
                          : request.cancelSource === 'manager'
                            ? 'Cancelled by manager'
                            : 'Cancelled by HR/Admin'
                        : request.approvals.manager.status === 'waiting'
                          ? 'Waiting for prior stage'
                          : request.reviewReason
                            ? 'Reviewed with note'
                            : 'No further action'}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
