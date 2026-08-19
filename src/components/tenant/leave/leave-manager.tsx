'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { TableLoading } from '@/components/ui/table-loading';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { LeaveAccrualManager } from '@/components/tenant/leave/leave-accrual-manager';
import { LeaveWorkspaceTabs } from '@/components/tenant/leave/leave-workspace-tabs';
import { LeaveRequestKpis } from '@/components/tenant/leave/leave-request-kpis';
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
  createdByMembership?: {
    role: string;
    displayName: string;
    email: string;
  } | null;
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
      reviewedAt?: string | null;
    };
    hr: {
      status: 'not_required' | 'waiting' | 'pending' | 'approved' | 'declined';
      label: string;
      required: boolean;
      reviewReason: string | null;
      reviewedAt?: string | null;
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

type LeaveUrlState = {
  tab: 'requests' | 'accrual';
  filters: FiltersState;
  page: number;
  pageSize: number;
  sort: 'createdAt' | 'startDate' | 'status';
  sortDirection: 'asc' | 'desc';
};

const DEFAULT_FILTERS: FiltersState = {
  search: '',
  status: 'pending',
  leaveType: ''
};

const DEFAULT_LEAVE_URL_STATE: LeaveUrlState = {
  tab: 'requests',
  filters: DEFAULT_FILTERS,
  page: 1,
  pageSize: 25,
  sort: 'createdAt',
  sortDirection: 'desc'
};

const parseLeaveUrlState = (searchParams: { get(name: string): string | null }): LeaveUrlState => {
  const tab = searchParams.get('tab');
  const status = searchParams.get('status');
  const page = Number(searchParams.get('page'));
  const pageSize = Number(searchParams.get('pageSize'));
  const sort = searchParams.get('sort');
  const sortDirection = searchParams.get('sortDirection');

  return {
    tab: tab === 'accrual' ? 'accrual' : DEFAULT_LEAVE_URL_STATE.tab,
    filters: {
      search: searchParams.get('search') ?? DEFAULT_FILTERS.search,
      status:
        status === 'pending' ||
        status === 'approved' ||
        status === 'declined' ||
        status === 'cancelled'
          ? status
          : DEFAULT_FILTERS.status,
      leaveType: searchParams.get('leaveType') ?? DEFAULT_FILTERS.leaveType
    },
    page: Number.isInteger(page) && page > 0 ? page : DEFAULT_LEAVE_URL_STATE.page,
    pageSize: [10, 25, 50].includes(pageSize) ? pageSize : DEFAULT_LEAVE_URL_STATE.pageSize,
    sort:
      sort === 'startDate' || sort === 'status' || sort === 'createdAt'
        ? sort
        : DEFAULT_LEAVE_URL_STATE.sort,
    sortDirection: sortDirection === 'asc' ? 'asc' : DEFAULT_LEAVE_URL_STATE.sortDirection
  };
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

const getDateKeysBetween = (startDateKey: string, endDateKey: string) => {
  const dateKeys: string[] = [];
  let currentDateKey = startDateKey;

  while (currentDateKey <= endDateKey) {
    dateKeys.push(currentDateKey);
    currentDateKey = addDaysToDateKey(currentDateKey, 1);
  }

  return dateKeys;
};

const getWeekdayLabel = (dateKey: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(`${dateKey}T00:00:00.000Z`)
  );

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

type LeaveConfirmation = {
  action: 'decline' | 'cancel';
  request: LeaveRequest;
};

type LeaveListResponse = {
  leaveRequests: LeaveRequest[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  statusCounts: Record<LeaveRequest['status'], number>;
  leaveTypes: string[];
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
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialUrlState = useMemo(() => parseLeaveUrlState(searchParams), [searchParams]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialLeaveRequests ?? []);
  const [pagination, setPagination] = useState<LeaveListResponse['pagination']>({
    page: initialUrlState.page,
    pageSize: initialUrlState.pageSize,
    total: 0,
    totalPages: 1
  });
  const [statusCounts, setStatusCounts] = useState<LeaveListResponse['statusCounts']>({
    pending: 0,
    approved: 0,
    declined: 0,
    cancelled: 0
  });
  const [availableLeaveTypes, setAvailableLeaveTypes] = useState<string[]>([]);
  const [leaveTypeColors, setLeaveTypeColors] = useState<Record<string, string>>({});
  const [leaveRequestsLoading, setLeaveRequestsLoading] = useState(false);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<FiltersState>(initialUrlState.filters);
  const [appliedFilters, setAppliedFilters] = useState<FiltersState>(initialUrlState.filters);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingActionIds, setLoadingActionIds] = useState<Set<string>>(new Set());
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
  const [selectedRequestLoading, setSelectedRequestLoading] = useState(false);
  const [selectedRequestError, setSelectedRequestError] = useState<string | null>(null);
  const [selectedRequestActionError, setSelectedRequestActionError] = useState<string | null>(null);
  const [leaveConfirmation, setLeaveConfirmation] = useState<LeaveConfirmation | null>(null);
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
  const [createFormLoading, setCreateFormLoading] = useState(false);
  const [activeSection, setActiveSection] = useState<'requests' | 'accrual'>(initialUrlState.tab);
  const [page, setPage] = useState(initialUrlState.page);
  const [pageSize, setPageSize] = useState(initialUrlState.pageSize);
  const [sort, setSort] = useState<LeaveUrlState['sort']>(initialUrlState.sort);
  const [sortDirection, setSortDirection] = useState<LeaveUrlState['sortDirection']>(
    initialUrlState.sortDirection
  );
  const lastAppliedUrlRef = useRef(searchParams.toString());
  const syncingFromUrlRef = useRef(false);
  const leaveRequestsAbortControllerRef = useRef<AbortController | null>(null);
  const leaveRequestsRequestSequenceRef = useRef(0);
  const selectedRequestAbortControllerRef = useRef<AbortController | null>(null);
  const selectedRequestIdRef = useRef<string | null>(null);
  const selectedRequestCacheRef = useRef(new Map<string, LeaveRequest>());
  const viewDrawerCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const createFormAbortControllerRef = useRef<AbortController | null>(null);
  const createEmployeeSearchAbortControllerRef = useRef<AbortController | null>(null);
  const createFormRequestSequenceRef = useRef(0);
  const createEmployeeSearchRequestSequenceRef = useRef(0);

  useEffect(() => {
    const serializedUrl = searchParams.toString();
    if (lastAppliedUrlRef.current === serializedUrl) {
      return;
    }

    const nextUrlState = parseLeaveUrlState(searchParams);
    lastAppliedUrlRef.current = serializedUrl;
    syncingFromUrlRef.current = true;
    setActiveSection(nextUrlState.tab);
    setFilters(nextUrlState.filters);
    setAppliedFilters(nextUrlState.filters);
    setPage(nextUrlState.page);
    setPageSize(nextUrlState.pageSize);
    setSort(nextUrlState.sort);
    setSortDirection(nextUrlState.sortDirection);
  }, [searchParams]);

  useEffect(() => {
    if (syncingFromUrlRef.current) {
      syncingFromUrlRef.current = false;
      return;
    }

    const nextSearchParams = new URLSearchParams(searchParams.toString());
    const nextUrlState: LeaveUrlState = {
      tab: activeSection,
      filters: appliedFilters,
      page,
      pageSize,
      sort,
      sortDirection
    };

    const setOrDelete = (key: string, value: string, defaultValue: string) => {
      if (value === defaultValue) {
        nextSearchParams.delete(key);
      } else {
        nextSearchParams.set(key, value);
      }
    };

    setOrDelete('tab', nextUrlState.tab, DEFAULT_LEAVE_URL_STATE.tab);
    setOrDelete('search', nextUrlState.filters.search, DEFAULT_FILTERS.search);
    setOrDelete('status', nextUrlState.filters.status, DEFAULT_FILTERS.status);
    setOrDelete('leaveType', nextUrlState.filters.leaveType, DEFAULT_FILTERS.leaveType);
    setOrDelete('page', String(nextUrlState.page), String(DEFAULT_LEAVE_URL_STATE.page));
    setOrDelete('pageSize', String(nextUrlState.pageSize), String(DEFAULT_LEAVE_URL_STATE.pageSize));
    setOrDelete('sort', nextUrlState.sort, DEFAULT_LEAVE_URL_STATE.sort);
    setOrDelete('sortDirection', nextUrlState.sortDirection, DEFAULT_LEAVE_URL_STATE.sortDirection);

    const nextQuery = nextSearchParams.toString();
    if (nextQuery === searchParams.toString()) {
      lastAppliedUrlRef.current = nextQuery;
      return;
    }

    lastAppliedUrlRef.current = nextQuery;
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }, [activeSection, appliedFilters, page, pageSize, pathname, router, searchParams, sort, sortDirection]);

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
      leaveRequestsAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      leaveRequestsAbortControllerRef.current = abortController;
      const requestSequence = leaveRequestsRequestSequenceRef.current + 1;
      leaveRequestsRequestSequenceRef.current = requestSequence;
      setLeaveRequestsLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams();
        if (appliedFilters.search.trim()) query.set('search', appliedFilters.search.trim());
        if (appliedFilters.status) query.set('status', appliedFilters.status);
        if (appliedFilters.leaveType) query.set('leaveType', appliedFilters.leaveType);
        query.set('page', String(page));
        query.set('pageSize', String(pageSize));
        query.set('sort', sort);
        query.set('sortDirection', sortDirection);

        const response = await requestJson<LeaveListResponse>(
          `/api/tenant/leave-requests?${query.toString()}`,
          { signal: abortController.signal }
        );
        setLeaveRequests(response.leaveRequests);
        setPagination(response.pagination);
        setStatusCounts(response.statusCounts);
        setAvailableLeaveTypes(response.leaveTypes);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : 'Unable to load leave requests');
      } finally {
        if (leaveRequestsRequestSequenceRef.current === requestSequence) {
          setLeaveRequestsLoading(false);
        }
        if (actionId) {
          finishAction(actionId);
        }
      }
    },
    [appliedFilters, finishAction, page, pageSize, sort, sortDirection, startAction]
  );

  useEffect(() => {
    void loadLeaveRequests();
    return () => leaveRequestsAbortControllerRef.current?.abort();
  }, [loadLeaveRequests]);

  const loadCreateFormData = useCallback(async () => {
    if (!canCreateLeaveOnBehalf) {
      return;
    }

    createFormAbortControllerRef.current?.abort();
    const abortController = new AbortController();
    createFormAbortControllerRef.current = abortController;
    const requestSequence = createFormRequestSequenceRef.current + 1;
    createFormRequestSequenceRef.current = requestSequence;
    setCreateFormLoading(true);

    try {
      const [employeesResponse, leaveTypesResponse] = await Promise.all([
        requestJson<{ employees: EmployeeOption[] }>('/api/tenant/employees?page=1&pageSize=50', {
          signal: abortController.signal
        }),
        requestJson<{
          leaveTypes: LeaveTypeOption[];
          seedLeaveTypes: LeaveTypeOption[];
        }>('/api/tenant/leave-settings/types', { signal: abortController.signal })
      ]);

      if (createFormRequestSequenceRef.current !== requestSequence) {
        return;
      }

      const leaveTypes = leaveTypesResponse.leaveTypes.length
        ? leaveTypesResponse.leaveTypes
        : leaveTypesResponse.seedLeaveTypes;
      const activeLeaveTypes = leaveTypes.filter((leaveType) => leaveType.status === 'active');
      setCreateEmployees(employeesResponse.employees);
      setCreateLeaveTypes(activeLeaveTypes);
      setLeaveTypeColors((current) => ({
        ...current,
        ...activeLeaveTypes.reduce<Record<string, string>>((map, leaveType) => {
          const color = leaveType.defaultColor ?? '#0b6e69';
          map[leaveType.name] = color;
          map[leaveType.code] = color;
          return map;
        }, {})
      }));
      setCreateState((current) => {
        const nextLeaveType = current.leaveType || activeLeaveTypes[0]?.code || '';
        return {
          ...current,
          leaveType: nextLeaveType
        };
      });
    } catch (loadError) {
      if (loadError instanceof DOMException && loadError.name === 'AbortError') {
        return;
      }

      setCreateError(loadError instanceof Error ? loadError.message : 'Unable to load leave form');
    } finally {
      if (createFormRequestSequenceRef.current === requestSequence) {
        setCreateFormLoading(false);
      }
    }
  }, [canCreateLeaveOnBehalf]);

  useEffect(() => {
    if (!createDrawerOpen) {
      return;
    }

    void loadCreateFormData();
    return () => createFormAbortControllerRef.current?.abort();
  }, [createDrawerOpen, loadCreateFormData]);

  useEffect(() => {
    if (!createDrawerOpen || !canCreateLeaveOnBehalf) {
      return;
    }

    const search = createEmployeeSearch.trim();
    if (!search) {
      return;
    }

    const selectedEmployee = createEmployees.find(
      (employee) => employee.id === createState.employeeId
    );
    if (
      selectedEmployee &&
      search.toLowerCase() === getEmployeeDisplayLabel(selectedEmployee).toLowerCase()
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      createEmployeeSearchAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      createEmployeeSearchAbortControllerRef.current = abortController;
      const requestSequence = createEmployeeSearchRequestSequenceRef.current + 1;
      createEmployeeSearchRequestSequenceRef.current = requestSequence;

      void requestJson<{ employees: EmployeeOption[] }>(
        `/api/tenant/employees?search=${encodeURIComponent(search)}&page=1&pageSize=50`,
        { signal: abortController.signal }
      )
        .then((response) => {
          if (createEmployeeSearchRequestSequenceRef.current !== requestSequence) {
            return;
          }

          setCreateEmployees(response.employees);
        })
        .catch((searchError: unknown) => {
          if (searchError instanceof DOMException && searchError.name === 'AbortError') {
            return;
          }

          setCreateError(
            searchError instanceof Error ? searchError.message : 'Unable to search employees'
          );
        });
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      createEmployeeSearchAbortControllerRef.current?.abort();
    };
  }, [
    canCreateLeaveOnBehalf,
    createDrawerOpen,
    createEmployeeSearch,
    createEmployees,
    createState.employeeId
  ]);

  useEffect(() => {
    if (!canCreateLeaveOnBehalf) {
      return;
    }

    void requestJson<{
      leaveTypes: LeaveTypeOption[];
      seedLeaveTypes: LeaveTypeOption[];
    }>('/api/tenant/leave-settings/types')
      .then((response) => {
        const leaveTypes = response.leaveTypes.length
          ? response.leaveTypes
          : response.seedLeaveTypes;
        setLeaveTypeColors(
          leaveTypes.reduce<Record<string, string>>((map, leaveType) => {
            const color = leaveType.defaultColor ?? '#0b6e69';
            map[leaveType.name] = color;
            map[leaveType.code] = color;
            return map;
          }, {})
        );
      })
      .catch(() => undefined);
  }, [canCreateLeaveOnBehalf]);

  const stats = useMemo(() => {
    return {
      pendingCount: statusCounts.pending,
      approvedCount: statusCounts.approved,
      declinedCount: statusCounts.declined,
      cancelledCount: statusCounts.cancelled
    };
  }, [statusCounts]);

  const leaveTypeOptions = useMemo(
    () =>
      availableLeaveTypes
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right)),
    [availableLeaveTypes]
  );

  const canPreviewCreateRequest =
    canCreateLeaveOnBehalf &&
    createDrawerOpen &&
    createState.employeeId &&
    createState.leaveType &&
    createState.startDate &&
    createState.endDate;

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
    return leaveRequests;
  }, [leaveRequests]);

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

  const selectedRequestLeaveTypeColor = selectedRequest
    ? leaveTypeColors[selectedRequest.leaveType] ?? '#0b6e69'
    : '#0b6e69';
  const selectedRequestDateKeys = selectedRequest
    ? getDateKeysBetween(selectedRequest.startDateKey, selectedRequest.endDateKey)
    : [];
  const selectedRequestInitials = selectedRequest?.employee?.displayName
    ? selectedRequest.employee.displayName
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'EM';
  const selectedApprovalHistory = selectedRequest
    ? [
        {
          key: 'applied',
          label:
            selectedRequest.createdByMembership?.role === 'employee'
              ? 'Applied by employee'
              : selectedRequest.createdByMembership
                ? 'Applied by admin'
                : 'Applied',
          date: selectedRequest.createdAt,
          note: null,
          tone: 'neutral'
        },
        ...(selectedRequest.approvals.manager.status !== 'not_required'
          ? [
              {
                key: 'manager',
                label:
                  selectedRequest.approvals.manager.status === 'waiting'
                    ? 'Waiting for manager approval'
                    : `Manager ${selectedRequest.approvals.manager.status}`,
                date:
                  selectedRequest.approvals.manager.reviewedAt ?? selectedRequest.createdAt,
                note: selectedRequest.approvals.manager.reviewReason,
                tone:
                  selectedRequest.approvals.manager.status === 'approved' ? 'success' : 'neutral'
              }
            ]
          : []),
        ...(selectedRequest.approvals.hr.status !== 'not_required'
          ? [
              {
                key: 'hr',
                label:
                  selectedRequest.approvals.hr.status === 'waiting'
                    ? 'Waiting for HR approval'
                    : `HR ${selectedRequest.approvals.hr.status}`,
                date: selectedRequest.approvals.hr.reviewedAt ?? selectedRequest.createdAt,
                note: selectedRequest.approvals.hr.reviewReason,
                tone: selectedRequest.approvals.hr.status === 'approved' ? 'success' : 'neutral'
              }
            ]
          : [])
      ]
    : [];

  const applyStatusKpiFilter = (status: LeaveRequest['status']) => {
    const nextStatus = appliedFilters.status === status ? '' : status;
    const nextFilters = { ...appliedFilters, status: nextStatus };
    setFilters(nextFilters);
    setAppliedFilters((current) => ({ ...current, status: nextStatus }));
    setPage(1);
    setStatusMessage(null);
  };

  const reviewLeaveRequest = (request: LeaveRequest, action: 'approve' | 'decline') => {
    const requestId = request.id;
    const actionId = `${action}:${requestId}`;
    startAction(actionId);
    setStatusMessage(null);
    setError(null);
    if (selectedRequestIdRef.current === requestId) {
      setSelectedRequestActionError(null);
    }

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
        const message = reviewError instanceof Error ? reviewError.message : 'Unable to review request';
        if (selectedRequestIdRef.current === requestId) {
          setSelectedRequestActionError(message);
        } else {
          setError(message);
        }
      } finally {
        setLeaveConfirmation(null);
        finishAction(actionId);
      }
    })();
  };

  const openRequestDrawer = (request: LeaveRequest) => {
    selectedRequestAbortControllerRef.current?.abort();
    selectedRequestIdRef.current = request.id;
    setSelectedRequestId(request.id);
    setSelectedRequestError(null);
    setSelectedRequestActionError(null);
    setCancelReason('');
    setStatusMessage(null);
    setError(null);

    const cachedRequest = selectedRequestCacheRef.current.get(request.id);
    if (cachedRequest) {
      setSelectedRequest(cachedRequest);
      setSelectedRequestLoading(false);
      return;
    }

    setSelectedRequest(null);
    setSelectedRequestLoading(true);
    const abortController = new AbortController();
    selectedRequestAbortControllerRef.current = abortController;

    void requestJson<{ leaveRequest: LeaveRequest }>(
      `/api/tenant/leave-requests/${request.id}`,
      { signal: abortController.signal }
    )
      .then((response) => {
        if (selectedRequestIdRef.current !== request.id) {
          return;
        }

        selectedRequestCacheRef.current.set(request.id, response.leaveRequest);
        setSelectedRequest(response.leaveRequest);
        setSelectedRequestError(null);
      })
      .catch((detailError) => {
        if (detailError instanceof DOMException && detailError.name === 'AbortError') {
          return;
        }

        if (selectedRequestIdRef.current === request.id) {
          setSelectedRequestError(
            detailError instanceof Error ? detailError.message : 'Unable to load leave request details'
          );
        }
      })
      .finally(() => {
        if (selectedRequestIdRef.current === request.id) {
          setSelectedRequestLoading(false);
        }
      });
  };

  const closeRequestDrawer = useCallback(() => {
    selectedRequestAbortControllerRef.current?.abort();
    selectedRequestIdRef.current = null;
    setLeaveConfirmation(null);
    setCancelReason('');
    setSelectedRequestId(null);
    setSelectedRequest(null);
    setSelectedRequestLoading(false);
    setSelectedRequestError(null);
    setSelectedRequestActionError(null);
  }, []);

  useEffect(() => {
    if (!selectedRequestId || leaveConfirmation) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Esc' || event.code === 'Escape') {
        closeRequestDrawer();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeRequestDrawer, leaveConfirmation, selectedRequestId]);

  useEffect(() => {
    if (selectedRequestId) {
      viewDrawerCloseButtonRef.current?.focus();
    }
  }, [selectedRequestId]);

  const requestCancelLeaveConfirmation = (request: LeaveRequest) => {
    if (isActionLoading(`cancel:${request.id}`)) {
      return;
    }

    if (!cancelReason.trim()) {
      setSelectedRequestActionError('Cancellation reason is required for HR/Admin.');
      return;
    }

    setLeaveConfirmation({ action: 'cancel', request });
  };

  const submitCancelLeaveRequest = (request: LeaveRequest) => {
    if (isActionLoading(`cancel:${request.id}`)) {
      return;
    }

    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      setSelectedRequestActionError('Cancellation reason is required for HR/Admin.');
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
        setSelectedRequestActionError(
          cancelError instanceof Error ? cancelError.message : 'Unable to cancel request'
        );
      } finally {
        setLeaveConfirmation(null);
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

    createFormAbortControllerRef.current?.abort();
    createEmployeeSearchAbortControllerRef.current?.abort();
    setCreateFormLoading(false);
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
      <LeaveWorkspaceTabs
        activeSection={activeSection}
        disabled={leaveRequestsLoading}
        onChange={(section) => {
          setActiveSection(section);
          setPage(1);
        }}
      />

      {activeSection === 'accrual' ? <LeaveAccrualManager /> : <>
      <LeaveRequestKpis
        counts={stats}
        selectedStatus={appliedFilters.status}
        onStatusSelect={applyStatusKpiFilter}
      />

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
              disabled={leaveRequestsLoading || isActionLoading('refresh')}
              className="btn-secondary"
            >
              {leaveRequestsLoading || isActionLoading('refresh') ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <label className="grid gap-1">
              <span className="sr-only">Search employees, email, or leave type</span>
              <input
                value={filters.search}
                disabled={leaveRequestsLoading}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, search: event.target.value }));
                }}
                className="control-input"
                placeholder="Search employees, email, or leave type"
              />
            </label>
            <label className="grid gap-1">
              <span className="sr-only">Filter by status</span>
              <select
                value={filters.status}
                disabled={leaveRequestsLoading}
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
            </label>
            <label className="grid gap-1">
              <span className="sr-only">Filter by leave type</span>
              <select
                value={filters.leaveType}
                disabled={leaveRequestsLoading}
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
            </label>
            <select
              value={sort}
              disabled={leaveRequestsLoading}
              onChange={(event) => {
                setSort(event.target.value as LeaveUrlState['sort']);
                setPage(1);
              }}
              className="control-input"
              aria-label="Sort leave requests"
            >
              <option value="createdAt">Sort by applied date</option>
              <option value="startDate">Sort by start date</option>
              <option value="status">Sort by status</option>
            </select>
            <select
              value={sortDirection}
              disabled={leaveRequestsLoading}
              onChange={(event) => {
                setSortDirection(event.target.value as LeaveUrlState['sortDirection']);
                setPage(1);
              }}
              className="control-input"
              aria-label="Sort direction"
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </div>

          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={leaveRequestsLoading}
              onClick={() => {
                setAppliedFilters(filters);
                setPage(1);
                setStatusMessage(null);
              }}
              className="btn-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              disabled={leaveRequestsLoading}
              onClick={() => {
                setFilters(DEFAULT_FILTERS);
                setAppliedFilters(DEFAULT_FILTERS);
                setPage(1);
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          </div>

          <div className="table-shell relative">
            <TableLoading pending={leaveRequestsLoading} />
            <div className="table-grid-header lg:grid-cols-[0.35fr_1.35fr_0.8fr_0.95fr_1fr_1fr_0.85fr_0.9fr_0.8fr]">
              <span>#</span>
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
              filteredRequests.map((request, index) => (
                <div
                  key={request.id}
                  className="table-grid-row items-center lg:grid-cols-[0.35fr_1.35fr_0.8fr_0.95fr_1fr_1fr_0.85fr_0.9fr_0.8fr]"
                >
                  <div className="text-sm font-semibold text-[color:var(--text-soft)]">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] lg:hidden">#</span>
                    {(pagination.page - 1) * pagination.pageSize + index + 1}
                  </div>
                  <div className="min-w-0">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Employee</span>
                    <p className="text-sm font-semibold text-slate-900">
                      {request.employee?.displayName ?? 'Employee'}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Code</span>
                    <p className="text-sm font-semibold text-slate-900">
                      {request.employee?.employeeCode ?? '-'}
                    </p>
                  </div>

                  <div className="text-sm text-slate-700">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Applied</span>
                    {formatDisplayDate(request.createdAt, '--', dateDisplaySettings)}
                  </div>

                  <div className="text-sm text-slate-700">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Start date</span>
                    {formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)}
                  </div>

                  <div className="text-sm text-slate-700">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">End date</span>
                    {formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)}
                  </div>

                  <div className="text-sm font-semibold text-slate-700">
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Total leave</span>
                    {request.accounting.totalDays}
                  </div>

                  <div>
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">Final status</span>
                    <span className={getStatusClassName(request.status)}>
                      {request.status}
                    </span>
                  </div>

                  <div>
                    <span className="mb-1 block text-xs font-medium uppercase tracking-[0.12em] text-[color:var(--text-soft)] lg:hidden">View</span>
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

          <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-[color:var(--text-muted)]">
            <label className="flex items-center gap-2">
              <span>Rows per page</span>
                <select
                  value={pageSize}
                  disabled={leaveRequestsLoading}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                  className="control-input !w-20 !py-2"
                  aria-label="Rows per page"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
            </label>
            <span className="whitespace-nowrap">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={leaveRequestsLoading || page <= 1}
                className="btn-secondary !px-3 !py-2"
              >
                Previous
            </button>
            <button
                type="button"
                onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
                disabled={
                  leaveRequestsLoading || page >= pagination.totalPages || pagination.total === 0
                }
                className="btn-secondary !px-3 !py-2"
              >
                Next
            </button>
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
            {selectedRequestLoading ? (
              <div className="relative min-h-64 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xl font-semibold text-slate-900">Loading request details</h2>
                  <button
                    ref={viewDrawerCloseButtonRef}
                    type="button"
                    onClick={closeRequestDrawer}
                    className="btn-secondary !px-4 !py-2"
                  >
                    Close
                  </button>
                </div>
                <TableLoading pending />
              </div>
            ) : selectedRequestError ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Leave request</p>
                    <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                      Request details
                    </h2>
                  </div>
                  <button ref={viewDrawerCloseButtonRef} type="button" onClick={closeRequestDrawer} className="btn-secondary !px-4 !py-2">
                    Close
                  </button>
                </div>
                <p className="feedback-error" role="alert">{selectedRequestError}</p>
              </div>
            ) : !selectedRequest ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Leave request</p>
                    <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                      Request details
                    </h2>
                  </div>
                  <button ref={viewDrawerCloseButtonRef} type="button" onClick={closeRequestDrawer} className="btn-secondary !px-4 !py-2">
                    Close
                  </button>
                </div>
                <p className="text-sm text-[color:var(--text-muted)]">Leave request not found.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Leave request</p>
                    <div className="mt-3 flex items-center gap-3">
                      <span
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-[color:var(--brand)]"
                        style={{ backgroundColor: `${selectedRequestLeaveTypeColor}22` }}
                        aria-hidden="true"
                      >
                        {selectedRequestInitials}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                          {selectedRequest.employee?.displayName ?? 'Employee'}
                        </h2>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {selectedRequest.leaveType} · Code {selectedRequest.employee?.employeeCode ?? '-'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    ref={viewDrawerCloseButtonRef}
                    type="button"
                    onClick={closeRequestDrawer}
                    className="btn-secondary !px-4 !py-2"
                  >
                    <span aria-hidden="true" className="text-lg leading-none">×</span>
                    <span className="sr-only">Close</span>
                  </button>
                </div>

                <section
                  className="rounded-xl border p-3"
                  style={{
                    borderColor: `${selectedRequestLeaveTypeColor}55`,
                    backgroundColor:
                      selectedRequest.status === 'approved' ? '#d1f0d0' : `${selectedRequestLeaveTypeColor}12`
                  }}
                >
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedRequest.status === 'approved'
                      ? `${selectedRequest.accounting.totalDays} day${selectedRequest.accounting.totalDays === 1 ? '' : 's'} approved, ${selectedRequest.accounting.label.replace(/ leave$/i, '').toLowerCase()}`
                      : `${selectedRequest.accounting.totalDays} day${selectedRequest.accounting.totalDays === 1 ? '' : 's'} ${selectedRequest.status}`}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-700">
                    {selectedRequest.isBackdated
                      ? 'Backdated entry, created by admin on behalf of employee'
                      : selectedRequest.reason ?? 'Leave request submitted for review'}
                  </p>
                </section>

                {selectedRequestActionError ? (
                  <p className="feedback-error" role="alert">
                    {selectedRequestActionError}
                  </p>
                ) : null}

                <section
                  className="rounded-lg border border-t-2 bg-white p-3"
                  style={{ borderTopColor: selectedRequestLeaveTypeColor }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Leave date
                    </p>
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--text-muted)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: selectedRequestLeaveTypeColor }}
                        aria-hidden="true"
                      />
                      {selectedRequest.leaveType}
                    </span>
                  </div>
                  <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
                    {selectedRequestDateKeys.map((dateKey) => (
                      <div
                        key={dateKey}
                        className="min-w-14 rounded-lg border px-2 py-1.5 text-center text-[10px]"
                        style={{
                          borderColor: selectedRequestLeaveTypeColor,
                          backgroundColor: selectedRequestLeaveTypeColor,
                          color: '#ffffff'
                        }}
                      >
                        <p className="font-medium">{getWeekdayLabel(dateKey)}</p>
                        <p className="mt-0.5 text-sm font-semibold">{dateKey.slice(8, 10)}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <div className="hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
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

                  <div className="hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Dates
                    </p>
                    <div className="mt-2 space-y-2 text-sm text-slate-700">
                      <p>Applied: {formatDisplayDate(selectedRequest.createdAt, '--', dateDisplaySettings)}</p>
                      <p>Start: {formatDisplayDate(selectedRequest.startDateKey, '--', dateDisplaySettings)}</p>
                      <p>End: {formatDisplayDate(selectedRequest.endDateKey, '--', dateDisplaySettings)}</p>
                    </div>
                  </div>

                  <div className="hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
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

                  <div className="hidden rounded-2xl border border-[color:var(--border)] bg-white p-4">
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

                  <div className="hidden rounded-2xl border border-[color:var(--border)] bg-white p-4">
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

                  <div className="hidden rounded-2xl border border-[color:var(--border)] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Request note
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[color:var(--text-muted)]">
                      {selectedRequest.reason ?? 'No reason provided.'}
                    </p>
                  </div>

                  <div className="rounded-none border-0 border-t border-[color:var(--border)] bg-transparent px-0 pt-3 md:col-span-2 xl:col-span-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
                      Approval history
                    </p>
                    <div className="mt-2 space-y-2.5">
                      {selectedApprovalHistory.map((event, index) => (
                        <div key={event.key} className="relative flex gap-2">
                          {index < selectedApprovalHistory.length - 1 ? (
                            <span
                              className={`absolute left-1 top-2.5 h-[calc(100%+0.65rem)] w-px ${
                                selectedApprovalHistory[index + 1]?.tone === 'success'
                                  ? 'bg-emerald-600'
                                  : 'bg-[color:var(--border)]'
                              }`}
                            />
                          ) : null}
                          <span
                            className={`relative mt-0.5 h-2 w-2 shrink-0 rounded-full ${
                              event.tone === 'success' ? 'bg-emerald-600' : 'bg-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900">{event.label}</p>
                            <p className="mt-0.5 text-[11px] text-[color:var(--text-muted)]">
                              {formatDisplayDate(event.date, '--', dateDisplaySettings)}
                              {event.note ? ` · note: “${event.note}”` : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-none border-0 border-t border-red-300 bg-transparent px-0 pt-3 md:col-span-2 xl:col-span-3">
                    <p className={selectedRequest.status === 'approved' ? 'text-xs font-semibold text-red-700' : 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]'}>
                      {selectedRequest.status === 'approved' ? '⚠ Cancel this leave' : 'Review request'}
                    </p>

                    {selectedRequest.status === 'pending' && selectedRequest.approvals.hr.status === 'pending' ? (
                      <div className="mt-3 space-y-2.5">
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
                            className="control-input min-h-20 text-xs"
                            placeholder="Add a note for this review"
                          />
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setLeaveConfirmation({ action: 'decline', request: selectedRequest });
                            }}
                            disabled={
                              isActionLoading(`approve:${selectedRequest.id}`) ||
                              isActionLoading(`decline:${selectedRequest.id}`)
                            }
                            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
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
                            className="inline-flex min-h-9 items-center justify-center rounded-lg bg-[color:var(--success)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isActionLoading(`approve:${selectedRequest.id}`) ? 'Approving...' : 'Approve'}
                          </button>
                        </div>
                      </div>
                    ) : selectedRequest.status === 'approved' || selectedRequest.status === 'pending' ? (
                      canCancelLeaveRequest(selectedRequest) ? (
                        <div className="mt-3 space-y-2.5">
                          {selectedRequest.status === 'approved' ? (
                            <p className="text-sm leading-5 text-[color:var(--text-muted)]">
                              This leave is already approved. Cancelling will reverse it and notify the employee.
                            </p>
                          ) : null}
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            Cancellation reason
                            <textarea
                              value={cancelReason}
                              onChange={(event) => {
                                setCancelReason(event.target.value);
                              }}
                              className="control-input min-h-20 text-xs"
                              placeholder="Explain why this leave should be cancelled"
                            />
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCancelReason('');
                                setSelectedRequestActionError(null);
                              }}
                              className="btn-secondary min-h-9 flex-1 rounded-lg px-3 py-2 text-xs"
                            >
                              Never mind
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                requestCancelLeaveConfirmation(selectedRequest);
                              }}
                              disabled={isActionLoading(`cancel:${selectedRequest.id}`)}
                              className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isActionLoading(`cancel:${selectedRequest.id}`)
                                ? 'Cancelling...'
                                : 'Confirm cancellation'}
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
          <aside
            className="app-drawer-panel max-w-md px-4 py-4 sm:px-5 sm:py-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-leave-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[color:var(--text-muted)]">
                  Tenant leave entry
                </p>
                <h2 id="create-leave-title" className="mt-2 text-lg font-bold tracking-tight text-slate-950">
                  Create leave for employee
                </h2>
                <p className="mt-1 text-[11px] leading-4 text-[color:var(--text-muted)]">
                  Saved as an approved request, same as employee self-service.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close create leave drawer"
                onClick={closeCreateDrawer}
                disabled={createPending}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[color:var(--border)] text-sm text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]"
              >
                ×
              </button>
            </div>

            <div className="relative">
              <TableLoading pending={createFormLoading} />
              <section className="mt-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[color:var(--text-muted)]">
                  Employee
                </p>
                <label className="mt-3 grid gap-1.5 text-[11px] font-medium text-[color:var(--text-muted)]">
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
                      className="control-input !h-9 !rounded-lg !pr-9 !text-xs"
                      placeholder="Search employees"
                      autoComplete="off"
                    />
                    <svg
                      viewBox="0 0 20 20"
                      className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--text-muted)]"
                      aria-hidden="true"
                    >
                      <circle cx="8.5" cy="8.5" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                      <path d="m12.2 12.2 4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                    {createEmployeeSearch.trim() &&
                    (!selectedCreateEmployee ||
                      createEmployeeSearch.trim().toLowerCase() !==
                        getEmployeeDisplayLabel(selectedCreateEmployee).toLowerCase()) ? (
                      <div className="absolute left-0 right-0 top-[calc(100%+0.25rem)] z-20 max-h-52 overflow-auto rounded-lg border border-[color:var(--border)] bg-white shadow-lg">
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
                              className="flex w-full flex-col items-start gap-0.5 border-b border-[color:var(--border)] px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[color:var(--surface-muted)]"
                            >
                              <span className="font-semibold text-slate-900">{employee.displayName}</span>
                              <span className="text-[10px] text-[color:var(--text-muted)]">
                                {employee.email}
                                {employee.employeeCode ? ` - ${employee.employeeCode}` : ''}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="px-3 py-2 text-xs text-[color:var(--text-muted)]">
                            No matching employees found.
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                </label>

                {selectedCreateEmployee ? (
                  <div className="mt-2 flex items-center gap-2.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-2.5 py-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-[10px] font-bold text-[color:var(--brand-deep)]">
                      {selectedCreateEmployee.displayName
                        .split(/\s+/)
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-slate-900">
                        {selectedCreateEmployee.displayName}
                        <span className="ml-1 font-normal text-[color:var(--text-muted)]">
                          · {selectedCreateEmployee.employeeCode ?? 'No code'}
                        </span>
                      </p>
                      <p className="truncate text-[10px] text-[color:var(--text-muted)]">
                        {selectedCreateEmployee.department?.name ?? 'No department'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 rounded-lg border border-dashed border-[color:var(--border)] px-3 py-2 text-[11px] text-[color:var(--text-muted)]">
                    Select an employee to continue.
                  </div>
                )}
              </section>

              <section className="mt-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[color:var(--text-muted)]">
                  Leave details
                </p>
                <div className="mt-3 grid grid-cols-2 gap-x-2.5 gap-y-3">
                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--text-muted)]">
                    Type
                    <select
                      value={createState.leaveType}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          leaveType: event.target.value
                        }));
                      }}
                      className="control-input !h-9 !rounded-lg !px-2 !text-[10px]"
                    >
                      <option value="">Select leave type</option>
                      {createLeaveTypes.map((leaveType) => (
                        <option key={leaveType.id} value={leaveType.code}>
                          {leaveType.name} ({leaveType.code})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--text-muted)]">
                    Half day?
                    <select
                      value={createState.halfDayPlacement}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          halfDayPlacement: event.target.value as TenantLeaveCreateState['halfDayPlacement']
                        }));
                      }}
                      className="control-input !h-9 !rounded-lg !px-2 !text-[10px]"
                    >
                      <option value="none">All full days</option>
                      <option value="start">First day half-day</option>
                      <option value="end">Last day half-day</option>
                    </select>
                  </label>

                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--text-muted)]">
                    Start date
                    <FormattedDateInput
                      value={createState.startDate}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          startDate: event.target.value
                        }));
                      }}
                      className="control-input !h-9 !rounded-lg !px-2 !text-[10px]"
                    />
                  </label>

                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--text-muted)]">
                    End date
                    <FormattedDateInput
                      value={createState.endDate}
                      onChange={(event) => {
                        setCreateState((current) => ({
                          ...current,
                          endDate: event.target.value
                        }));
                      }}
                      className="control-input !h-9 !rounded-lg !px-2 !text-[10px]"
                    />
                  </label>

                </div>
              </section>

            <div className={`mt-4 rounded-lg border p-2.5 ${createState.isBackdated ? 'border-[color:color-mix(in_srgb,var(--brand)_55%,white)] bg-[color:var(--brand-soft)]' : 'border-[color:var(--border)] bg-[color:var(--surface-muted)]'}`}>
              <div className="flex items-start justify-between gap-3">
                <span className="text-[10px] leading-3.5 text-slate-700">
                  <strong className="block text-[11px] text-slate-900">Backdated entry</strong>
                  This leave already happened — logging it now.
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={createState.isBackdated}
                  aria-label="Backdated entry"
                  onClick={() => {
                    setCreateState((current) => ({
                      ...current,
                      isBackdated: !current.isBackdated
                    }));
                  }}
                  className={`relative h-5 w-10 shrink-0 rounded-full transition-colors ${createState.isBackdated ? 'bg-[color:var(--brand)]' : 'bg-[color:var(--border-strong)]'}`}
                >
                  <span className={`absolute left-0.5 top-1 h-3 w-3 rounded-full bg-white shadow transition-transform ${createState.isBackdated ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              {createState.isBackdated ? (
                <div className="mt-2">
                  <p className="ml-5 text-[10px] leading-3.5 text-slate-700">
                    Applied date — when the employee actually asked for leave.
                  </p>
                  <FormattedDateInput
                    value={createState.createdAt}
                    onChange={(event) => {
                      setCreateState((current) => ({
                        ...current,
                        createdAt: event.target.value
                      }));
                    }}
                    className="control-input mt-1.5 !h-8 !rounded-md !bg-white !px-2 !text-[10px]"
                    placeholder="Select date"
                  />
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[color:var(--border)] px-2.5 py-2">
              <div>
                <p className="text-[11px] font-semibold text-slate-900">Approve immediately</p>
                <p className="text-[10px] leading-3.5 text-[color:var(--text-muted)]">
                  Skip manager/HR approval — saved as already approved.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={createState.approveNow}
                aria-label="Approve immediately"
                onClick={() => {
                  setCreateState((current) => ({
                    ...current,
                    approveNow: !current.approveNow
                  }));
                }}
                className={`relative h-4 w-8 shrink-0 rounded-full transition-colors ${createState.approveNow ? 'bg-[color:var(--brand)]' : 'bg-[color:var(--border-strong)]'}`}
              >
                <span className={`absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform ${createState.approveNow ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>

            <label className="mt-4 grid gap-1.5 text-[11px] font-medium text-[color:var(--text-muted)]">
              Reason
              <textarea
                value={createState.reason}
                onChange={(event) => {
                  setCreateState((current) => ({
                    ...current,
                    reason: event.target.value
                  }));
                }}
                className="control-input min-h-14 resize-y !rounded-md !px-2 !py-1.5 !text-[10px]"
                placeholder="Why this leave is being added"
                rows={2}
              />
            </label>

            {createPreview ? (
              <div className="mt-3 rounded-lg border border-[color:var(--border)] bg-white p-2.5">
                <p className="text-[11px] font-semibold text-slate-900">Preview</p>
                <p className="mt-1 text-[10px] text-[color:var(--text-muted)]">
                  {createPreview.countedLeaveDays} leave day(s) will be counted.
                </p>
                <p className="mt-1 text-[10px] text-[color:var(--text-muted)]">
                  Paid {createPreview.accountingSummary.paidDays} | LOP {createPreview.accountingSummary.lopDays}
                </p>
                <p className="mt-1 text-[10px] text-[color:var(--text-muted)]">
                  {createPreview.accountingSummary.label}
                </p>
                {createPreview.warnings.length ? (
                  <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-900">
                    <p className="font-semibold">Warnings</p>
                    <ul className="mt-1 space-y-1">
                      {createPreview.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {createPreview.blocks.length ? (
                  <div className="mt-2 rounded-md border border-rose-200 bg-rose-50 p-2 text-[10px] text-rose-900">
                    <p className="font-semibold">Blocked by policy</p>
                    <ul className="mt-1 space-y-1">
                      {createPreview.blocks.map((block) => (
                        <li key={block}>{block}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {createPreviewPending ? (
              <div className="mt-3 inline-flex items-center rounded-full bg-[color:var(--surface-muted)] px-3 py-1.5 text-[10px] text-[color:var(--text-muted)]">
                Previewing...
              </div>
            ) : null}

            {createError ? (
              <p className="feedback-error mt-3 text-[10px]" role="alert">
                {createError}
              </p>
            ) : null}

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[color:var(--border)] pt-3">
              <button
                type="button"
                onClick={runCreatePreview}
                disabled={createFormLoading || createPreviewPending || !canPreviewCreateRequest}
                className="px-0 text-[10px] font-semibold text-[color:var(--brand)] hover:text-[color:var(--brand-deep)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {createPreviewPending ? 'Previewing...' : 'Preview'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeCreateDrawer}
                  disabled={createPending}
                  className="inline-flex min-h-8 items-center justify-center rounded-md border border-[color:var(--border)] px-3 text-[10px] font-semibold text-slate-700 hover:bg-[color:var(--surface-muted)] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitCreateLeaveRequest}
                  disabled={
                    createFormLoading ||
                    createPending ||
                    !createPreview ||
                    Boolean(createPreview.blocks.length)
                  }
                  className="inline-flex min-h-8 items-center justify-center rounded-md bg-[color:var(--brand)] px-3 text-[10px] font-semibold text-white hover:bg-[color:var(--brand-deep)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {createPending ? 'Creating...' : 'Create leave'}
                </button>
              </div>
            </div>
            </div>
          </aside>
        </>
      ) : null}
      </>}
      <ConfirmModal
        open={Boolean(leaveConfirmation)}
        title={leaveConfirmation?.action === 'decline' ? 'Decline leave request?' : 'Cancel leave request?'}
        message={
          leaveConfirmation?.action === 'decline'
            ? 'This will decline the selected leave request and keep it in the request history.'
            : 'This will cancel the selected leave request. The cancellation reason will be recorded.'
        }
        confirmLabel={leaveConfirmation?.action === 'decline' ? 'Decline request' : 'Cancel leave'}
        confirmButtonClassName="inline-flex min-h-10 items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
        pending={Boolean(
          leaveConfirmation &&
            isActionLoading(`${leaveConfirmation.action}:${leaveConfirmation.request.id}`)
        )}
        onConfirm={() => {
          if (!leaveConfirmation) {
            return;
          }

          const confirmation = leaveConfirmation;
          if (confirmation.action === 'decline') {
            reviewLeaveRequest(confirmation.request, 'decline');
          } else {
            submitCancelLeaveRequest(confirmation.request);
          }
        }}
        onCancel={() => setLeaveConfirmation(null)}
      />
    </div>
  );
}
