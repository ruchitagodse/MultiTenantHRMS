'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { LeaveAccrualManager } from '@/components/tenant/leave-accrual-manager';
import { formatDisplayDate } from '@/shared/config/date-display';

type LeaveRequest = {
  id: string;
  employeeId: string;
  leaveType: string;
  startDateKey: string;
  endDateKey: string;
  halfDayPlacement: 'none' | 'start' | 'end';
  reason: string | null;
  status: 'pending' | 'approved' | 'declined' | 'cancelled';
  reviewReason: string | null;
  createdAt: string;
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
    employeeCode: string | null;
  } | null;
};

type EmployeeOption = {
  id: string;
  displayName: string;
  email: string;
  employeeCode: string | null;
  employeeStatus: string;
  employmentStatus: string;
  department: {
    name: string | null;
  } | null;
};

type LeaveTypeOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  yearlyAllocatedDays: number | null;
  minDaysPerRequest: number | null;
  maxDaysPerRequest: number | null;
  minimumAdvanceNoticeDays: number | null;
};

type LeavePreview = {
  leaveType: LeaveTypeOption;
  blocks: string[];
  warnings: string[];
  countedLeaveDays: number;
  requestLeadDays: number;
  accountingSummary: {
    totalDays: number;
    paidDays: number;
    lopDays: number;
    label: string;
  };
};

type TenantLeaveCreateState = {
  employeeId: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  halfDayPlacement: 'none' | 'start' | 'end';
  reason: string;
  isBackdated: boolean;
  approveNow: boolean;
};

type FiltersState = {
  search: string;
  status: '' | LeaveRequest['status'];
  leaveType: string;
};

const DEFAULT_FILTERS: FiltersState = {
  search: '',
  status: '',
  leaveType: ''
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

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const getEmployeeDisplayLabel = (employee: EmployeeOption) =>
  `${employee.displayName} (${employee.email})`;

const getStatusClassName = (status: LeaveRequest['status']) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'declined'
      ? 'status-pill-danger'
      : status === 'cancelled'
        ? 'status-pill-neutral'
        : 'status-pill-warning';

const getHalfDayPlacementLabel = (halfDayPlacement: LeaveRequest['halfDayPlacement']) =>
  halfDayPlacement === 'start'
    ? 'First day half-day'
    : halfDayPlacement === 'end'
      ? 'Last day half-day'
      : 'All full days';

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const addDaysToDateKey = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const canCancelLeaveRequest = (request: LeaveRequest) => {
  const todayKey = getTodayKey();
  const graceEndKey = addDaysToDateKey(request.endDateKey, 7);

  return (
    (request.status === 'pending' || request.status === 'approved') &&
    todayKey >= request.endDateKey &&
    todayKey <= graceEndKey
  );
};

const getApprovalStageClassName = (
  status: LeaveRequest['approvals']['manager']['status']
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

const eyeIcon = (
  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
    <path
      d="M1.7 10c1.8-3 4.8-4.8 8.3-4.8S16.5 7 18.3 10c-1.8 3-4.8 4.8-8.3 4.8S3.5 13 1.7 10Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

type LeaveManagerProps = {
  initialLeaveRequests?: LeaveRequest[];
  canCreateLeaveOnBehalf?: boolean;
};

const DEFAULT_CREATE_STATE: TenantLeaveCreateState = {
  employeeId: '',
  leaveType: '',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  createdAt: '',
  halfDayPlacement: 'none',
  reason: '',
  isBackdated: false,
  approveNow: true
};

export function LeaveManager({
  initialLeaveRequests,
  canCreateLeaveOnBehalf = false
}: LeaveManagerProps) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialLeaveRequests ?? []);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingActionIds, setLoadingActionIds] = useState<Set<string>>(new Set());
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [createEmployees, setCreateEmployees] = useState<EmployeeOption[]>([]);
  const [createLeaveTypes, setCreateLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [createState, setCreateState] = useState<TenantLeaveCreateState>(DEFAULT_CREATE_STATE);
  const [createEmployeeSearch, setCreateEmployeeSearch] = useState('');
  const [createPreview, setCreatePreview] = useState<LeavePreview | null>(null);
  const [createPreviewPending, startCreatePreviewTransition] = useTransition();
  const createPreviewRequestIdRef = useRef(0);
  const [createPending, startCreateTransition] = useTransition();
  const [createError, setCreateError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'requests' | 'accrual'>('requests');

  const startAction = useCallback((actionId: string) => {
    setLoadingActionIds((current) => new Set(current).add(actionId));
  }, []);
  const finishAction = useCallback((actionId: string) => {
    setLoadingActionIds((current) => {
      const next = new Set(current);
      next.delete(actionId);
      return next;
    });
  }, []);
  const isActionLoading = (actionId: string) => loadingActionIds.has(actionId);

  const loadLeaveRequests = useCallback(
    async (actionId?: string) => {
      if (actionId) {
        startAction(actionId);
      }
      setError(null);
      try {
        const response = await requestJson<{ leaveRequests: LeaveRequest[] }>(
          '/api/tenant/leave-requests'
        );
        setLeaveRequests(response.leaveRequests);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load leave requests');
      } finally {
        if (actionId) {
          finishAction(actionId);
        }
      }
    },
    [finishAction, startAction]
  );

  useEffect(() => {
    if (initialLeaveRequests !== undefined) {
      return;
    }

    void loadLeaveRequests();
  }, [initialLeaveRequests, loadLeaveRequests]);

  const loadCreateFormData = useCallback(async () => {
    if (!canCreateLeaveOnBehalf) {
      return;
    }

    try {
      const [employeesResponse, leaveTypesResponse] = await Promise.all([
        requestJson<{ employees: EmployeeOption[] }>('/api/tenant/employees'),
        requestJson<{
          leaveTypes: LeaveTypeOption[];
          seedLeaveTypes: LeaveTypeOption[];
        }>('/api/tenant/leave-settings/types')
      ]);

      const leaveTypes = leaveTypesResponse.leaveTypes.length
        ? leaveTypesResponse.leaveTypes
        : leaveTypesResponse.seedLeaveTypes;
      const activeLeaveTypes = leaveTypes.filter((leaveType) => leaveType.status === 'active');
      setCreateEmployees(employeesResponse.employees);
      setCreateLeaveTypes(activeLeaveTypes);
      setCreateState((current) => {
        const nextEmployeeId = current.employeeId || employeesResponse.employees[0]?.id || '';
        const nextLeaveType = current.leaveType || activeLeaveTypes[0]?.code || '';
        const selectedEmployee =
          employeesResponse.employees.find((employee) => employee.id === nextEmployeeId) ?? null;
        setCreateEmployeeSearch(selectedEmployee ? getEmployeeDisplayLabel(selectedEmployee) : '');
        return {
          ...current,
          employeeId: nextEmployeeId,
          leaveType: nextLeaveType
        };
      });
    } catch (loadError) {
      setCreateError(loadError instanceof Error ? loadError.message : 'Unable to load leave form');
    }
  }, [canCreateLeaveOnBehalf]);

  useEffect(() => {
    if (!createDrawerOpen) {
      return;
    }

    void loadCreateFormData();
  }, [createDrawerOpen, loadCreateFormData]);

  const stats = useMemo(() => {
    const pendingCount = leaveRequests.filter((request) => request.status === 'pending').length;
    const approvedCount = leaveRequests.filter((request) => request.status === 'approved').length;
    const declinedCount = leaveRequests.filter((request) => request.status === 'declined').length;
    const cancelledCount = leaveRequests.filter((request) => request.status === 'cancelled').length;

    return {
      pendingCount,
      approvedCount,
      declinedCount,
      cancelledCount
    };
  }, [leaveRequests]);

  const leaveTypeOptions = useMemo(
    () =>
      Array.from(new Set(leaveRequests.map((request) => request.leaveType)))
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right)),
    [leaveRequests]
  );

  const canPreviewCreateRequest =
    canCreateLeaveOnBehalf &&
    createDrawerOpen &&
    createState.employeeId &&
    createState.leaveType &&
    createState.startDate &&
    createState.endDate;

  const selectedRequest = useMemo(
    () => leaveRequests.find((request) => request.id === selectedRequestId) ?? null,
    [leaveRequests, selectedRequestId]
  );
  const todayKey = getTodayKey();

  useEffect(() => {
    if (!createDrawerOpen) {
      return;
    }

    setCreatePreview(null);
  }, [
    createDrawerOpen,
    createState.createdAt,
    createState.employeeId,
    createState.endDate,
    createState.halfDayPlacement,
    createState.isBackdated,
    createState.leaveType,
    createState.reason,
    createState.startDate
  ]);

  const runCreatePreview = useCallback(() => {
    if (!canPreviewCreateRequest) {
      setCreateError('Select an employee, leave type, and dates before previewing.');
      return;
    }

    if (createState.isBackdated && !createState.createdAt) {
      setCreateError('Applied date is required for backdated entries.');
      return;
    }

    const requestId = createPreviewRequestIdRef.current + 1;
    createPreviewRequestIdRef.current = requestId;

    startCreatePreviewTransition(async () => {
      try {
        const response = await requestJson<{ preview: LeavePreview }>(
          '/api/tenant/leave-request-preview',
          {
            method: 'POST',
            body: JSON.stringify({
              employeeId: createState.employeeId,
              leaveType: createState.leaveType,
              startDate: createState.startDate,
              endDate: createState.endDate,
              createdAt: createState.createdAt || null,
              halfDayPlacement: createState.halfDayPlacement,
              isBackdated: createState.isBackdated,
              reason: createState.reason || null
            })
          }
        );

        if (createPreviewRequestIdRef.current !== requestId) {
          return;
        }

        setCreateError(null);
        setCreatePreview(response.preview);
      } catch (previewError) {
        if (createPreviewRequestIdRef.current !== requestId) {
          return;
        }

        setCreatePreview(null);
        setCreateError(
          previewError instanceof Error ? previewError.message : 'Unable to preview leave request'
        );
      }
    });
  }, [
    canPreviewCreateRequest,
    createState.createdAt,
    createState.employeeId,
    createState.endDate,
    createState.halfDayPlacement,
    createState.isBackdated,
    createState.leaveType,
    createState.reason,
    createState.startDate,
    startCreatePreviewTransition
  ]);

  const filteredRequests = useMemo(() => {
    const search = appliedFilters.search.trim().toLowerCase();

    return leaveRequests
      .filter((request) => {
      const matchesSearch =
        !search ||
        request.employee?.displayName.toLowerCase().includes(search) ||
        request.employee?.email.toLowerCase().includes(search) ||
        request.employee?.employeeCode?.toLowerCase().includes(search) ||
        request.leaveType.toLowerCase().includes(search) ||
        request.startDateKey.includes(search) ||
        request.endDateKey.includes(search);

      const matchesStatus =
        !appliedFilters.status || request.status === appliedFilters.status;
      const matchesLeaveType =
        !appliedFilters.leaveType || request.leaveType === appliedFilters.leaveType;

      return matchesSearch && matchesStatus && matchesLeaveType;
      })
      .sort((left, right) => {
        const byStartDate = right.startDateKey.localeCompare(left.startDateKey);
        if (byStartDate !== 0) {
          return byStartDate;
        }

        const byEndDate = right.endDateKey.localeCompare(left.endDateKey);
        if (byEndDate !== 0) {
          return byEndDate;
        }

        return right.createdAt.localeCompare(left.createdAt);
      });
  }, [appliedFilters, leaveRequests]);

  const filteredCreateEmployees = useMemo(() => {
    const search = createEmployeeSearch.trim().toLowerCase();

    if (!search) {
      return createEmployees;
    }

    return createEmployees.filter((employee) => {
      const label = getEmployeeDisplayLabel(employee).toLowerCase();
      return (
        label.includes(search) ||
        employee.displayName.toLowerCase().includes(search) ||
        employee.email.toLowerCase().includes(search) ||
        (employee.employeeCode?.toLowerCase().includes(search) ?? false)
      );
    });
  }, [createEmployeeSearch, createEmployees]);

  const selectedCreateEmployee = useMemo(
    () => createEmployees.find((employee) => employee.id === createState.employeeId) ?? null,
    [createEmployees, createState.employeeId]
  );

  const reviewLeaveRequest = (request: LeaveRequest, action: 'approve' | 'decline') => {
    const requestId = request.id;
    const actionId = `${action}:${requestId}`;
    startAction(actionId);
    setStatusMessage(null);
    setError(null);

    void (async () => {
      try {
        await requestJson(`/api/tenant/leave-requests/${requestId}`, {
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
        await loadLeaveRequests();
      } catch (reviewError) {
        setError(reviewError instanceof Error ? reviewError.message : 'Unable to review request');
      } finally {
        finishAction(actionId);
      }
    })();
  };

  const openRequestDrawer = (request: LeaveRequest) => {
    setSelectedRequestId(request.id);
    setCancelReason('');
    setStatusMessage(null);
    setError(null);
  };

  const closeRequestDrawer = () => {
    setCancelReason('');
    setSelectedRequestId(null);
  };

  const submitCancelLeaveRequest = (request: LeaveRequest) => {
    if (isActionLoading(`cancel:${request.id}`)) {
      return;
    }

    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      setError('Cancellation reason is required for HR/Admin.');
      return;
    }

    const actionId = `cancel:${request.id}`;
    startAction(actionId);
    setStatusMessage(null);
    setError(null);

    void (async () => {
      try {
        await requestJson(`/api/tenant/leave-requests/${request.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason: trimmedReason })
        });

        setStatusMessage('Leave request cancelled.');
        setCancelReason('');
        setSelectedRequestId(null);
        await loadLeaveRequests();
      } catch (cancelError) {
        setError(cancelError instanceof Error ? cancelError.message : 'Unable to cancel request');
      } finally {
        finishAction(actionId);
      }
    })();
  };

  const downloadCsv = () => {
  const rows = [
      [
        'Employee',
        'Email',
        'Leave Type',
        'Start Date',
        'End Date',
        'Day Type',
        'Status',
        'Paid Days',
        'LOP Days',
        'Reason',
        'Review Note'
      ].join(','),
      ...filteredRequests.map((request) =>
        [
          toCsvValue(request.employee?.displayName),
          toCsvValue(request.employee?.email),
          toCsvValue(request.leaveType),
          toCsvValue(formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)),
          toCsvValue(formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)),
          toCsvValue(getHalfDayPlacementLabel(request.halfDayPlacement)),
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
    link.download = 'leave-requests.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const openCreateDrawer = () => {
    setCreateDrawerOpen(true);
    setCreateError(null);
  };

  const closeCreateDrawer = () => {
    if (createPending) {
      return;
    }

    setCreateDrawerOpen(false);
    setCreatePreview(null);
    setCreateError(null);
    setCreateEmployeeSearch('');
    setCreateState({
      ...DEFAULT_CREATE_STATE,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10)
    });
  };

  const submitCreateLeaveRequest = () => {
    if (!createState.employeeId || !createState.leaveType) {
      setCreateError('Select an employee and leave type to continue.');
      return;
    }

    if (createState.isBackdated && !createState.createdAt) {
      setCreateError('Applied date is required for backdated entries.');
      return;
    }

    setCreateError(null);

    startCreateTransition(async () => {
      try {
        const response = await requestJson<{ leaveRequest: LeaveRequest }>('/api/tenant/leave-requests', {
          method: 'POST',
          body: JSON.stringify({
            employeeId: createState.employeeId,
            leaveType: createState.leaveType,
            startDate: createState.startDate,
            endDate: createState.endDate,
            createdAt: createState.createdAt || null,
            halfDayPlacement: createState.halfDayPlacement,
            isBackdated: createState.isBackdated,
            approveNow: createState.approveNow,
            reason: createState.reason || null
          })
        });

        setStatusMessage(
          (createState.approveNow ? 'Leave created and approved. ' : 'Leave created as pending. ') +
            response.leaveRequest.accounting.label +
            ' Paid ' +
            String(response.leaveRequest.accounting.paidDays) +
            ' | LOP ' +
            String(response.leaveRequest.accounting.lopDays) +
            '.'
        );
        setCreateDrawerOpen(false);
        setCreatePreview(null);
        setCreateState({
          ...DEFAULT_CREATE_STATE,
          startDate: new Date().toISOString().slice(0, 10),
          endDate: new Date().toISOString().slice(0, 10)
        });
        await loadLeaveRequests();
      } catch (submitError) {
        setCreateError(
          submitError instanceof Error ? submitError.message : 'Unable to create leave request'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Leave workspace tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'requests'}
          onClick={() => setActiveSection('requests')}
          className={activeSection === 'requests' ? 'btn-primary' : 'btn-secondary'}
        >
          Leave requests
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'accrual'}
          onClick={() => setActiveSection('accrual')}
          className={activeSection === 'accrual' ? 'btn-primary' : 'btn-secondary'}
        >
          Accrual
        </button>
      </div>

      {activeSection === 'accrual' ? <LeaveAccrualManager /> : <>
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Pending"
          value={stats.pendingCount}
          hint="Requests waiting for tenant-admin review."
          tone="warning"
        />
        <StatCard
          label="Approved"
          value={stats.approvedCount}
          hint="Requests already approved."
          tone="success"
        />
        <StatCard
          label="Declined"
          value={stats.declinedCount}
          hint="Requests declined and kept in history."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Leave"
        description="Review, filter, and act on employee leave requests from one workspace."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {canCreateLeaveOnBehalf ? (
              <button type="button" onClick={openCreateDrawer} className="btn-primary">
                Create leave
              </button>
            ) : null}
            <button type="button" onClick={downloadCsv} className="btn-secondary">
              Export
            </button>
            <button
              type="button"
              onClick={() => {
                void loadLeaveRequests('refresh');
              }}
              disabled={isActionLoading('refresh')}
              className="btn-secondary"
            >
              {isActionLoading('refresh') ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="filter-bar">
            <input
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              className="control-input"
              placeholder="Search employees, email, or leave type"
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
              <option value="">All statuses</option>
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
              <option value="">All leave types</option>
              {leaveTypeOptions.map((leaveType) => (
                <option key={leaveType} value={leaveType}>
                  {leaveType}
                </option>
              ))}
            </select>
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
            <div className="table-grid-header lg:grid-cols-[1.35fr_0.8fr_0.95fr_1fr_1fr_0.85fr_0.9fr_0.8fr]">
              <span>Employee</span>
              <span>Code</span>
              <span>Applied</span>
              <span>Start date</span>
              <span>End date</span>
              <span>Total leave</span>
              <span>Final status</span>
              <span>View</span>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No leave requests match your current filters.
              </div>
            ) : (
              filteredRequests.map((request) => (
                <div
                  key={request.id}
                  className="table-grid-row items-center lg:grid-cols-[1.35fr_0.8fr_0.95fr_1fr_1fr_0.85fr_0.9fr_0.8fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {request.employee?.displayName ?? 'Employee'}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {request.employee?.employeeCode ?? '-'}
                    </p>
                  </div>

                  <div className="text-sm text-slate-700">
                    {formatDisplayDate(request.createdAt, '--', dateDisplaySettings)}
                  </div>

                  <div className="text-sm text-slate-700">
                    {formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)}
                  </div>

                  <div className="text-sm text-slate-700">
                    {formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)}
                  </div>

                  <div className="text-sm font-semibold text-slate-700">
                    {request.accounting.totalDays}
                  </div>

                  <div>
                    <span className={getStatusClassName(request.status)}>
                      {request.status}
                    </span>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        openRequestDrawer(request);
                      }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--border)] bg-white text-slate-700 transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--surface-muted)]"
                      aria-label={`View leave request for ${request.employee?.displayName ?? 'employee'}`}
                    >
                      {eyeIcon}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </SectionCard>
      {selectedRequestId ? (
        <>
          <button
            type="button"
            aria-label="Close leave request drawer"
            className="app-drawer-backdrop"
            onClick={closeRequestDrawer}
          />
          <aside className="app-drawer-panel">
            {!selectedRequest ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Leave request</p>
                    <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                      Request details
                    </h2>
                  </div>
                  <button type="button" onClick={closeRequestDrawer} className="btn-secondary !px-4 !py-2">
                    Close
                  </button>
                </div>
                <p className="text-sm text-[color:var(--text-muted)]">Leave request not found.</p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Leave request</p>
                    <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                      {selectedRequest.employee?.displayName ?? 'Employee'} - {selectedRequest.leaveType}
                    </h2>
                    <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                      Full request information, review history, and available actions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeRequestDrawer}
                    className="btn-secondary !px-4 !py-2"
                  >
                    Close
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Employee
                    </p>
                    <p className="mt-2 text-base font-semibold text-slate-900">
                      {selectedRequest.employee?.displayName ?? '-'}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedRequest.employee?.email ?? '-'}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Code: {selectedRequest.employee?.employeeCode ?? '-'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Dates
                    </p>
                    <div className="mt-2 space-y-2 text-sm text-slate-700">
                      <p>Applied: {formatDisplayDate(selectedRequest.createdAt, '--', dateDisplaySettings)}</p>
                      <p>Start: {formatDisplayDate(selectedRequest.startDateKey, '--', dateDisplaySettings)}</p>
                      <p>End: {formatDisplayDate(selectedRequest.endDateKey, '--', dateDisplaySettings)}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Status
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className={getStatusClassName(selectedRequest.status)}>
                        {selectedRequest.status}
                      </span>
                      <span className="status-pill-neutral">
                        {getHalfDayPlacementLabel(selectedRequest.halfDayPlacement)}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                      {selectedRequest.status === 'cancelled'
                        ? selectedRequest.cancelSource === 'employee'
                          ? 'Cancelled by employee'
                          : selectedRequest.cancelSource === 'manager'
                            ? 'Cancelled by manager'
                            : 'Cancelled by HR/Admin'
                        : selectedRequest.approvals.hr.status === 'waiting'
                          ? 'Waiting for manager approval'
                          : selectedRequest.reviewReason
                            ? 'Reviewed with a note'
                            : 'No action needed'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Accounting
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {selectedRequest.accounting.label}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Total {selectedRequest.accounting.totalDays} | Paid {selectedRequest.accounting.paidDays} | LOP{' '}
                      {selectedRequest.accounting.lopDays}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Approvals
                    </p>
                    <div className="mt-3 space-y-3 text-sm">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                          Manager
                        </p>
                        <span className={getApprovalStageClassName(selectedRequest.approvals.manager.status)}>
                          {selectedRequest.approvals.manager.label}
                        </span>
                        {selectedRequest.approvals.manager.reviewReason ? (
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            {selectedRequest.approvals.manager.reviewReason}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                          HR
                        </p>
                        <span className={getApprovalStageClassName(selectedRequest.approvals.hr.status)}>
                          {selectedRequest.approvals.hr.label}
                        </span>
                        {selectedRequest.approvals.hr.reviewReason ? (
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            {selectedRequest.approvals.hr.reviewReason}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Request note
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[color:var(--text-muted)]">
                      {selectedRequest.reason ?? 'No reason provided.'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4 md:col-span-2 xl:col-span-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Review and cancellation
                    </p>

                    {selectedRequest.approvals.hr.status === 'pending' ? (
                      <div className="mt-4 space-y-3">
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Optional review note
                          <textarea
                            value={reviewNotes[selectedRequest.id] ?? ''}
                            onChange={(event) => {
                              setReviewNotes((current) => ({
                                ...current,
                                [selectedRequest.id]: event.target.value
                              }));
                            }}
                            className="control-input min-h-28"
                            placeholder="Add a note for this review"
                          />
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              reviewLeaveRequest(selectedRequest, 'decline');
                            }}
                            disabled={
                              isActionLoading(`approve:${selectedRequest.id}`) ||
                              isActionLoading(`decline:${selectedRequest.id}`)
                            }
                            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isActionLoading(`decline:${selectedRequest.id}`) ? 'Declining...' : 'Decline'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              reviewLeaveRequest(selectedRequest, 'approve');
                            }}
                            disabled={
                              isActionLoading(`approve:${selectedRequest.id}`) ||
                              isActionLoading(`decline:${selectedRequest.id}`)
                            }
                            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[color:var(--success)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isActionLoading(`approve:${selectedRequest.id}`) ? 'Approving...' : 'Approve'}
                          </button>
                        </div>
                      </div>
                    ) : selectedRequest.status === 'approved' || selectedRequest.status === 'pending' ? (
                      canCancelLeaveRequest(selectedRequest) ? (
                        <div className="mt-4 space-y-3">
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            Cancellation reason
                            <textarea
                              value={cancelReason}
                              onChange={(event) => {
                                setCancelReason(event.target.value);
                              }}
                              className="control-input min-h-28"
                              placeholder="Explain why this leave should be cancelled"
                            />
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                submitCancelLeaveRequest(selectedRequest);
                              }}
                              disabled={isActionLoading(`cancel:${selectedRequest.id}`)}
                              className="btn-secondary"
                            >
                              {isActionLoading(`cancel:${selectedRequest.id}`)
                                ? 'Cancelling...'
                                : 'Cancel leave'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                          This leave can be cancelled from {selectedRequest.endDateKey} through
                          {` ${addDaysToDateKey(selectedRequest.endDateKey, 7)}`}. After that,
                          cancellation is no longer available from this screen.
                        </p>
                      )
                    ) : (
                      <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                        {selectedRequest.status === 'cancelled'
                          ? 'This leave request has already been cancelled.'
                          : 'No action needed for this request.'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </>
      ) : null}
      {createDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close create leave drawer"
            className="app-drawer-backdrop"
            onClick={closeCreateDrawer}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Tenant leave entry</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  Create leave on behalf of employee
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  This uses the same leave validation as employee self-service, but stores the
                  entry as a tenant-created approved request.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreateDrawer}
                disabled={createPending}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)]">
              <section className="surface-muted rounded-[var(--radius-xl)] p-5">
                <p className="section-label">Employee</p>
                <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Search employee
                  <div className="relative">
                    <input
                      value={createEmployeeSearch}
                      onChange={(event) => {
                        const nextSearch = event.target.value;
                        setCreateEmployeeSearch(nextSearch);
                        setCreateState((current) => ({
                          ...current,
                          employeeId: ''
                        }));
                      }}
                      onFocus={() => {
                        if (selectedCreateEmployee) {
                          setCreateEmployeeSearch(getEmployeeDisplayLabel(selectedCreateEmployee));
                        }
                      }}
                      className="control-input"
                      placeholder="Search employees"
                      autoComplete="off"
                    />
                    {createEmployeeSearch.trim() &&
                    (!selectedCreateEmployee ||
                      createEmployeeSearch.trim().toLowerCase() !==
                        getEmployeeDisplayLabel(selectedCreateEmployee).toLowerCase()) ? (
                      <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-20 max-h-64 overflow-auto rounded-2xl border border-[color:var(--border)] bg-white shadow-lg">
                        {filteredCreateEmployees.length ? (
                          filteredCreateEmployees.map((employee) => (
                            <button
                              key={employee.id}
                              type="button"
                              onClick={() => {
                                setCreateState((current) => ({
                                  ...current,
                                  employeeId: employee.id
                                }));
                                setCreateEmployeeSearch(getEmployeeDisplayLabel(employee));
                              }}
                              className="flex w-full flex-col items-start gap-1 border-b border-[color:var(--border)] px-4 py-3 text-left text-sm last:border-b-0 hover:bg-white"
                            >
                              <span className="font-medium text-slate-900">{employee.displayName}</span>
                              <span className="text-xs text-[color:var(--text-muted)]">
                                {employee.email}
                                {employee.employeeCode ? ` - ${employee.employeeCode}` : ''}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="px-4 py-3 text-sm text-[color:var(--text-muted)]">
                            No matching employees found.
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                </label>

                {selectedCreateEmployee ? (
                  <div className="mt-5 grid gap-3 rounded-2xl border border-[color:var(--border)] bg-white p-4 text-sm">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                        Name
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedCreateEmployee.displayName}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                        Contact
                      </p>
                      <p className="mt-1 break-words text-[color:var(--text-muted)]">
                        {selectedCreateEmployee.email}
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                          Code
                        </p>
                        <p className="mt-1 text-slate-700">
                          {selectedCreateEmployee.employeeCode ?? '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                          Department
                        </p>
                        <p className="mt-1 text-slate-700">
                          {selectedCreateEmployee.department?.name ?? '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                          Employee status
                        </p>
                        <p className="mt-1 text-slate-700">
                          {selectedCreateEmployee.employeeStatus}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                          Employment
                        </p>
                        <p className="mt-1 text-slate-700">
                          {selectedCreateEmployee.employmentStatus}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-[color:var(--border)] bg-white p-4 text-sm text-[color:var(--text-muted)]">
                    Select an employee to view identity and employment details.
                  </div>
                )}
              </section>

              <section className="surface-card p-5">
                <p className="section-label">Leave details</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Leave type
                    <select
                      value={createState.leaveType}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          leaveType: event.target.value
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="">Select leave type</option>
                      {createLeaveTypes.map((leaveType) => (
                        <option key={leaveType.id} value={leaveType.code}>
                          {leaveType.name} ({leaveType.code})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Half day placement
                    <select
                      value={createState.halfDayPlacement}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          halfDayPlacement: event.target.value as TenantLeaveCreateState['halfDayPlacement']
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="none">All full days</option>
                      <option value="start">First day half-day</option>
                      <option value="end">Last day half-day</option>
                    </select>
                  </label>

                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Start date
                    <FormattedDateInput
                                            value={createState.startDate}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          startDate: event.target.value
                        }));
                      }}
                      className="control-input"
                    />
                  </label>

                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    End date
                    <FormattedDateInput
                                            value={createState.endDate}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          endDate: event.target.value
                        }));
                      }}
                      className="control-input"
                    />
                  </label>

                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Applied date
                    <FormattedDateInput
                                            value={createState.createdAt}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          createdAt: event.target.value
                        }));
                      }}
                      className="control-input"
                      disabled={!createState.isBackdated}
                    />
                  </label>

                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                    Reason
                    <input
                      value={createState.reason}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          reason: event.target.value
                        }));
                      }}
                      className="control-input"
                      placeholder="Why this leave is being added"
                    />
                  </label>
                </div>
              </section>
            </div>

            <div className="mt-5 grid gap-3 rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4 text-sm text-[color:var(--text-muted)]">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={createState.isBackdated}
                  onChange={(event) => {
                    setCreateState((current) => ({
                      ...current,
                      isBackdated: event.target.checked
                    }));
                  }}
                  className="mt-1 h-4 w-4 rounded border-[color:var(--border)] text-[color:var(--brand)] focus:ring-[color:var(--brand)]"
                />
                <span>
                  <strong className="text-slate-900">Backdated entry</strong>
                  <span className="block">
                    Use this when the leave happened in the past and you are recording it now.
                    The applied date controls timing checks for this entry.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={createState.approveNow}
                  onChange={(event) => {
                    setCreateState((current) => ({
                      ...current,
                      approveNow: event.target.checked
                    }));
                  }}
                  className="mt-1 h-4 w-4 rounded border-[color:var(--border)] text-[color:var(--brand)] focus:ring-[color:var(--brand)]"
                />
                <span>
                  <strong className="text-slate-900">Approve on creation</strong>
                  <span className="block">
                    When enabled, the leave is saved as approved immediately according to the tenant flow.
                  </span>
                </span>
              </label>
            </div>

            {createPreview ? (
              <div className="mt-5 rounded-3xl border border-[color:var(--border)] bg-white p-4">
                <p className="text-sm font-semibold text-slate-900">Preview</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {createPreview.countedLeaveDays} leave day(s) will be counted.
                </p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  Paid {createPreview.accountingSummary.paidDays} | LOP {createPreview.accountingSummary.lopDays}
                </p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {createPreview.accountingSummary.label}
                </p>
                {createPreview.warnings.length ? (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-semibold">Warnings</p>
                    <ul className="mt-2 space-y-1">
                      {createPreview.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {createPreview.blocks.length ? (
                  <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                    <p className="font-semibold">Blocked by policy</p>
                    <ul className="mt-2 space-y-1">
                      {createPreview.blocks.map((block) => (
                        <li key={block}>{block}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {createPreviewPending ? (
              <div className="mt-4 inline-flex items-center rounded-full bg-[color:var(--surface-muted)] px-4 py-2 text-sm text-[color:var(--text-muted)]">
                Previewing...
              </div>
            ) : null}

            {createError ? (
              <p className="feedback-error mt-5" role="alert">
                {createError}
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={runCreatePreview}
                disabled={createPreviewPending || !canPreviewCreateRequest}
                className="btn-secondary"
              >
                {createPreviewPending ? 'Previewing...' : 'Preview'}
              </button>
              <button
                type="button"
                onClick={submitCreateLeaveRequest}
                disabled={createPending || !createPreview || Boolean(createPreview.blocks.length)}
                className="btn-primary"
              >
                {createPending ? 'Creating...' : 'Create leave'}
              </button>
              <button
                type="button"
                onClick={closeCreateDrawer}
                disabled={createPending}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
          </aside>
        </>
      ) : null}
      </>}
    </div>
  );
}
