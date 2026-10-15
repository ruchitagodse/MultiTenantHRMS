'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import {
  FormLabel,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';

type DepartmentOption = {
  id: string;
  name: string;
  code: string | null;
  status: 'active' | 'archived';
};

type OfficeOption = {
  id: string;
  name: string;
  country: string;
  timezone: string;
  status: 'active' | 'archived';
};

type JobTitleOption = {
  id: string;
  title: string;
  description: string | null;
  status: 'active' | 'archived';
};

type ManagerOption = {
  id: string;
  displayName: string;
  email: string;
};

type EmployeeSummary = {
  id: string;
  membershipId: string | null;
  departmentId: string | null;
  firstName: string | null;
  lastName: string | null;
  employeeCode: string | null;
  displayName: string;
  profilePhotoUrl: string | null;
  email: string;
  designation: string | null;
  office: string | null;
  lineManagerName: string | null;
  employeeStatus:
    | 'active'
    | 'onboarding'
    | 'probation'
    | 'on_leave'
    | 'inactive'
    | 'resigned'
    | 'terminated'
    | 'absconding';
  employeeStatusLabel: string;
  accountState: 'activated' | 'need_invitation' | 'disabled';
  accountStateLabel: string;
  joinDate: string | null;
  department: {
    id: string;
    name: string;
    code: string | null;
    status: 'active' | 'archived';
  } | null;
  membership: {
    id: string;
    role: 'tenant_admin' | 'employee' | 'platform_admin';
    roleLabel: string | null;
    status: 'active' | 'invited' | 'disabled' | 'archived';
    user: {
      id: string;
      email: string;
      displayName: string;
    };
  } | null;
  isArchived?: boolean;
  archivedAt?: string | null;
};

type RejoinFormState = {
  employeeId: string;
  employeeName: string;
  firstName: string;
  lastName: string;
  email: string;
  employeeCode: string;
  joinDate: string;
  departmentId: string;
  designation: string;
  office: string;
  managerEmployeeId: string;
  lineManagerName: string;
  rejoinReason: string;
};

type EmployeeFiltersResponse = {
  offices: string[];
  jobTitles: string[];
  employeeStatuses: Array<{
    value:
      | 'active'
      | 'onboarding'
      | 'probation'
      | 'on_leave'
      | 'inactive'
      | 'resigned'
      | 'terminated'
      | 'absconding';
    label: string;
  }>;
};

type EmployeesResponse = {
  employees: EmployeeSummary[];
  summary: {
    total: number;
    activeCount: number;
    onboardingCount: number;
    accessEnabledCount: number;
  };
  filters: EmployeeFiltersResponse;
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
  options: {
    departments: DepartmentOption[];
    offices: OfficeOption[];
    jobTitles: JobTitleOption[];
    managers: ManagerOption[];
  };
};

type EmployeeListManagerProps = {
  initialData?: EmployeesResponse | null;
};

type EmployeeFormState = {
  firstName: string;
  lastName: string;
  email: string;
  joinDate: string;
  departmentId: string;
  designation: string;
  office: string;
  managerEmployeeId: string;
  lineManagerName: string;
  employeeStatus:
    | 'active'
    | 'onboarding'
    | 'probation'
    | 'on_leave'
    | 'inactive'
    | 'resigned'
    | 'terminated'
    | 'absconding';
  loginAccessEnabled: boolean;
  loginEmail: string;
  loginRole: 'tenant_admin' | 'employee';
  allowPasswordLogin: boolean;
  allowGoogleLogin: boolean;
  allowMicrosoftLogin: boolean;
  loginPassword: string;
};

const DEFAULT_FILTERS = {
  search: '',
  office: '',
  jobTitle: '',
  employeeStatus: '',
  accountState: '' as '' | 'activated' | 'need_invitation' | 'disabled'
};
const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

const CORE_EMPLOYEE_STATUS_VALUES = ['present', 'active', 'onboarding', 'probation'] as const;

const DEFAULT_FORM_STATE: EmployeeFormState = {
  firstName: '',
  lastName: '',
  email: '',
  joinDate: '',
  departmentId: '',
  designation: '',
  office: '',
  managerEmployeeId: '',
  lineManagerName: '',
  employeeStatus: 'active',
  loginAccessEnabled: false,
  loginEmail: '',
  loginRole: 'employee',
  allowPasswordLogin: true,
  allowGoogleLogin: false,
  allowMicrosoftLogin: false,
  loginPassword: ''
};

const DEFAULT_REJOIN_FORM_STATE: RejoinFormState = {
  employeeId: '',
  employeeName: '',
  firstName: '',
  lastName: '',
  email: '',
  employeeCode: '',
  joinDate: '',
  departmentId: '',
  designation: '',
  office: '',
  managerEmployeeId: '',
  lineManagerName: '',
  rejoinReason: ''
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

const formatEmployeeAccessError = (message: string) => {
  if (message === 'Temporary password is required when creating login access for a new Firebase user') {
    return 'A temporary password is required the first time you create password access for an employee from this screen.';
  }

  if (message === 'Temporary password is required when password login is enabled') {
    return 'Enter a temporary password whenever Email and Password login is enabled.';
  }

  if (message === 'Select at least one login method when access is enabled') {
    return 'Choose at least one login method before saving access.';
  }

  return message;
};

const getPrimaryStatusLabel = (employee: EmployeeSummary) => {
  return employee.employeeStatusLabel;
};

const getPrimaryStatusPillClass = (employee: EmployeeSummary) => {
  if (employee.employeeStatus === 'active') {
    return 'status-pill-success';
  }

  if (employee.employeeStatus === 'onboarding' || employee.employeeStatus === 'probation') {
    return 'status-pill-brand';
  }

  return 'status-pill-danger';
};

const buildQueryString = (filters: {
  search: string;
  office: string;
  jobTitle: string;
  employeeStatus: string;
  accountState: string;
  includeOtherStatuses: boolean;
  page: number;
  pageSize: number;
}) => {
  const params = new URLSearchParams();

  if (filters.search.trim()) {
    params.set('search', filters.search.trim());
  }

  if (filters.office) {
    params.set('office', filters.office);
  }

  if (filters.jobTitle) {
    params.set('jobTitle', filters.jobTitle);
  }

  if (filters.employeeStatus) {
    params.set('employeeStatus', filters.employeeStatus);
  }

  if (filters.accountState) {
    params.set('accountState', filters.accountState);
  }

  if (filters.includeOtherStatuses) {
    params.set('includeOtherStatuses', 'true');
  }

  params.set('page', String(filters.page));
  params.set('pageSize', String(filters.pageSize));

  const value = params.toString();
  return value ? `?${value}` : '';
};

const toCsvValue = (value: string | null | undefined) =>
  `"${(value ?? '').replaceAll('"', '""')}"`;

export function EmployeeListManager({ initialData }: EmployeeListManagerProps) {
  const router = useRouter();
  const [employees, setEmployees] = useState<EmployeeSummary[]>(initialData?.employees ?? []);
  const [stats, setStats] = useState(initialData?.summary ?? {
    total: 0,
    activeCount: 0,
    onboardingCount: 0,
    accessEnabledCount: 0
  });
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [filterOptions, setFilterOptions] = useState<EmployeeFiltersResponse>(
    initialData?.filters ?? {
      offices: [],
      jobTitles: [],
      employeeStatuses: []
    }
  );
  const [departments, setDepartments] = useState<DepartmentOption[]>(
    initialData?.options.departments ?? []
  );
  const [offices, setOffices] = useState<OfficeOption[]>(initialData?.options.offices ?? []);
  const [jobTitles, setJobTitles] = useState<JobTitleOption[]>(initialData?.options.jobTitles ?? []);
  const [managers, setManagers] = useState<ManagerOption[]>(initialData?.options.managers ?? []);
  const [formState, setFormState] = useState<EmployeeFormState>(DEFAULT_FORM_STATE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [viewLoadingEmployeeId, setViewLoadingEmployeeId] = useState<string | null>(null);
  const [headerLoading, setHeaderLoading] = useState<'import' | 'export' | 'add' | null>(null);
  const [filterLoading, setFilterLoading] = useState<'apply' | 'reset' | null>(null);
  const [drawerButtonLoading, setDrawerButtonLoading] = useState<'close' | 'cancel' | 'create' | null>(null);
  const [rejoinFormState, setRejoinFormState] = useState<RejoinFormState>(
    DEFAULT_REJOIN_FORM_STATE
  );
  const [rejoinDrawerOpen, setRejoinDrawerOpen] = useState(false);
  const [rejoinButtonLoading, setRejoinButtonLoading] = useState<
    'close' | 'cancel' | 'confirm' | null
  >(null);
  const [rejoinLoadingEmployeeId, setRejoinLoadingEmployeeId] = useState<string | null>(null);
  const [tableLoading, setTableLoading] = useState(false);
  const [includeArchivedOffices, setIncludeArchivedOffices] = useState(false);
  const [includeOtherStatuses, setIncludeOtherStatuses] = useState(false);
  const [pagination, setPagination] = useState(
    initialData?.pagination ?? {
      page: 1,
      pageSize: 10 as const,
      totalCount: 0,
      totalPages: 1
    }
  );

  const loadEmployees = (
    nextFilters = filters,
    source?: 'apply' | 'reset',
    nextIncludeOtherStatuses = includeOtherStatuses,
    nextPage = pagination.page,
    nextPageSize = pagination.pageSize
  ) => {
    if (source) {
      setFilterLoading(source);
    }
    setTableLoading(true);
    startTransition(async () => {
      setError(null);
      try {
        const employeeResponse = await requestJson<EmployeesResponse>(
          `/api/tenant/employees${buildQueryString({
            ...nextFilters,
            includeOtherStatuses: nextIncludeOtherStatuses,
            page: nextPage,
            pageSize: nextPageSize
          })}`
        );

        setEmployees(employeeResponse.employees);
        setStats(employeeResponse.summary);
        setPagination(employeeResponse.pagination);
        setFilterOptions(employeeResponse.filters);
        setDepartments(employeeResponse.options.departments);
        setOffices(employeeResponse.options.offices);
        setJobTitles(employeeResponse.options.jobTitles);
        setManagers(employeeResponse.options.managers);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? formatEmployeeAccessError(loadError.message)
            : 'Unable to load employees'
        );
      } finally {
        setTableLoading(false);
        if (source) {
          setFilterLoading(null);
        }
      }
    });
  };

  useEffect(() => {
    if (initialData) {
      return;
    }

    setTableLoading(true);
    startTransition(async () => {
      setError(null);
      try {
        const employeeResponse = await requestJson<EmployeesResponse>(
          `/api/tenant/employees${buildQueryString({
            ...DEFAULT_FILTERS,
            includeOtherStatuses,
            page: 1,
            pageSize: 10
          })}`
        );

        setEmployees(employeeResponse.employees);
        setStats(employeeResponse.summary);
        setPagination(employeeResponse.pagination);
        setFilterOptions(employeeResponse.filters);
        setDepartments(employeeResponse.options.departments);
        setOffices(employeeResponse.options.offices);
        setJobTitles(employeeResponse.options.jobTitles);
        setManagers(employeeResponse.options.managers);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? formatEmployeeAccessError(loadError.message)
            : 'Unable to load employees'
        );
      } finally {
        setTableLoading(false);
      }
    });
  }, [includeOtherStatuses, initialData]);

  useEffect(() => {
    if (includeOtherStatuses) {
      return;
    }

    if (
      filters.employeeStatus &&
      !CORE_EMPLOYEE_STATUS_VALUES.includes(
        filters.employeeStatus as (typeof CORE_EMPLOYEE_STATUS_VALUES)[number]
      )
    ) {
      setFilters((current) => ({
        ...current,
        employeeStatus: ''
      }));
    }
  }, [filters.employeeStatus, includeOtherStatuses]);

  const selectEmployeeKpi = (
    employeeStatus: string,
    accountState: typeof DEFAULT_FILTERS.accountState,
    nextIncludeOtherStatuses: boolean
  ) => {
    const nextFilters = {
      ...DEFAULT_FILTERS,
      employeeStatus,
      accountState
    };
    setFilters(nextFilters);
    setIncludeArchivedOffices(false);
    setIncludeOtherStatuses(nextIncludeOtherStatuses);
    loadEmployees(nextFilters, 'apply', nextIncludeOtherStatuses, 1, pagination.pageSize);
  };

  const hasOnlyKpiFilters = !filters.search && !filters.office && !filters.jobTitle;

  const officeFilterOptions = useMemo(() => {
    const activeOfficeNames = new Set(
      offices
        .filter((office) => office.status === 'active')
        .map((office) => office.name.toLowerCase())
    );

    return filterOptions.offices
      .filter((officeName) => {
        const isActive = activeOfficeNames.has(officeName.toLowerCase());
        if (isActive) {
          return true;
        }
        if (includeArchivedOffices) {
          return true;
        }
        return filters.office.toLowerCase() === officeName.toLowerCase();
      })
      .map((officeName) => {
        const isActive = activeOfficeNames.has(officeName.toLowerCase());
        return {
          value: officeName,
          label: isActive ? officeName : `${officeName} (Archived)`
        };
      });
  }, [filterOptions.offices, filters.office, includeArchivedOffices, offices]);

  const employeeStatusFilterOptions = useMemo(() => {
    return filterOptions.employeeStatuses.filter((status) => {
      if (includeOtherStatuses) {
        return true;
      }

      return CORE_EMPLOYEE_STATUS_VALUES.includes(
        status.value as (typeof CORE_EMPLOYEE_STATUS_VALUES)[number]
      );
    });
  }, [filterOptions.employeeStatuses, includeOtherStatuses]);

  const activeOfficeNameSet = useMemo(
    () =>
      new Set(
        offices
          .filter((office) => office.status === 'active')
          .map((office) => office.name.toLowerCase())
      ),
    [offices]
  );

  const visibleEmployees = useMemo(() => {
    const hasSearch = filters.search.trim().length > 0;

    return employees.filter((employee) => {
      const officeName = (employee.office ?? '').trim();
      if (!officeName) {
        return true;
      }

      const isActiveOffice = activeOfficeNameSet.has(officeName.toLowerCase());
      if (isActiveOffice) {
        return true;
      }

      if (includeArchivedOffices) {
        return true;
      }

      // With toggle off, hide archived-office employees except explicit search results.
      return hasSearch;
    });
  }, [activeOfficeNameSet, employees, filters.search, includeArchivedOffices]);

  const updateForm = <K extends keyof EmployeeFormState>(
    key: K,
    value: EmployeeFormState[K]
  ) => {
    setFormState((current) => ({
      ...current,
      [key]: value
    }));
  };

  const updateRejoinForm = <K extends keyof RejoinFormState>(
    key: K,
    value: RejoinFormState[K]
  ) => {
    setRejoinFormState((current) => ({
      ...current,
      [key]: value
    }));
  };

  const resetForm = () => {
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
    setDrawerButtonLoading(null);
  };

  const resetRejoinForm = () => {
    setRejoinFormState(DEFAULT_REJOIN_FORM_STATE);
    setRejoinDrawerOpen(false);
    setRejoinButtonLoading(null);
    setRejoinLoadingEmployeeId(null);
  };

  const applyFilters = () => {
    setStatusMessage(null);
    loadEmployees(filters, 'apply', includeOtherStatuses, 1, pagination.pageSize);
  };

  const downloadCsv = () => {
    setHeaderLoading('export');
    const rows = [
      [
        'Employee Name',
        'Email',
        'Job Title',
        'Line Manager',
        'Department',
        'Office',
        'Employee Status',
        'Login Access'
      ].join(','),
      ...employees.map((employee) =>
        [
          toCsvValue(employee.displayName),
          toCsvValue(employee.email),
          toCsvValue(employee.designation),
          toCsvValue(employee.lineManagerName),
          toCsvValue(employee.department?.name),
          toCsvValue(employee.office),
          toCsvValue(getPrimaryStatusLabel(employee)),
          toCsvValue(employee.accountStateLabel)
        ].join(',')
      )
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'employees.csv';
    link.click();
    URL.revokeObjectURL(url);
    setTimeout(() => {
      setHeaderLoading(null);
    }, 250);
  };

  const submitEmployee = () => {
    setError(null);
    setStatusMessage(null);
    setDrawerButtonLoading('create');

    startTransition(async () => {
      try {
        await requestJson<{ employee: { id: string } }>('/api/tenant/employees', {
          method: 'POST',
          body: JSON.stringify({
            firstName: formState.firstName,
            lastName: formState.lastName,
            email: formState.email,
            joinDate: formState.joinDate || null,
            departmentId: formState.departmentId || null,
            designation: formState.designation || null,
            office: formState.office || null,
            managerEmployeeId: formState.managerEmployeeId || null,
            lineManagerName: formState.lineManagerName || null,
            employeeStatus: formState.employeeStatus,
            loginAccessEnabled: formState.loginAccessEnabled,
            loginEmail: formState.loginAccessEnabled ? formState.loginEmail || formState.email : null,
            loginRole: formState.loginRole,
            allowPasswordLogin: formState.loginAccessEnabled
              ? formState.allowPasswordLogin
              : false,
            allowGoogleLogin: formState.loginAccessEnabled
              ? formState.allowGoogleLogin
              : false,
            allowMicrosoftLogin: formState.loginAccessEnabled
              ? formState.allowMicrosoftLogin
              : false,
            loginPassword:
              formState.loginAccessEnabled && formState.loginPassword
                ? formState.loginPassword
                : undefined
          })
        });

        setStatusMessage('Employee created successfully.');
        setFormState(DEFAULT_FORM_STATE);
        setDrawerOpen(false);
        loadEmployees();
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? formatEmployeeAccessError(submitError.message)
            : 'Unable to create employee'
        );
      } finally {
        setDrawerButtonLoading(null);
      }
    });
  };

  const openEmployeeDetail = (employeeId: string) => {
    setViewLoadingEmployeeId(employeeId);
    startTransition(() => {
      router.push(`/app/employees/${employeeId}`);
    });
  };

  const canRejoinEmployee = (employee: EmployeeSummary) =>
    !employee.isArchived &&
    (employee.employeeStatus === 'resigned' ||
      employee.employeeStatus === 'terminated' ||
      employee.employeeStatus === 'inactive' ||
      employee.employeeStatus === 'absconding');

  const openRejoinDrawer = (employee: EmployeeSummary) => {
    setRejoinLoadingEmployeeId(employee.id);
    const selectedManager = managers.find(
      (manager) =>
        manager.displayName.toLowerCase() === (employee.lineManagerName ?? '').trim().toLowerCase()
    );

    setRejoinFormState({
      employeeId: employee.id,
      employeeName: employee.displayName,
      firstName: employee.firstName ?? '',
      lastName: employee.lastName ?? '',
      email: employee.email,
      employeeCode: employee.employeeCode ?? '',
      joinDate: '',
      departmentId: employee.departmentId ?? '',
      designation: employee.designation ?? '',
      office: employee.office ?? '',
      managerEmployeeId: selectedManager?.id ?? '',
      lineManagerName: selectedManager?.displayName ?? employee.lineManagerName ?? '',
      rejoinReason: ''
    });
    setRejoinDrawerOpen(true);
    setStatusMessage(null);
    setError(null);
    setRejoinLoadingEmployeeId(null);
  };

  const submitRejoin = () => {
    setError(null);
    setStatusMessage(null);
    setRejoinButtonLoading('confirm');

    startTransition(async () => {
      try {
        const response = await requestJson<{ employee: { id: string } }>(
          `/api/tenant/employees/${rejoinFormState.employeeId}/rejoin`,
          {
            method: 'POST',
            body: JSON.stringify({
              firstName: rejoinFormState.firstName,
              lastName: rejoinFormState.lastName,
              email: rejoinFormState.email,
              employeeCode: rejoinFormState.employeeCode || null,
              joinDate: rejoinFormState.joinDate || null,
              departmentId: rejoinFormState.departmentId || null,
              designation: rejoinFormState.designation || null,
              office: rejoinFormState.office || null,
              managerEmployeeId: rejoinFormState.managerEmployeeId || null,
              lineManagerName: rejoinFormState.lineManagerName || null,
              rejoinReason: rejoinFormState.rejoinReason || null
            })
          }
        );

        setStatusMessage('Employee rejoined successfully.');
        resetRejoinForm();
        loadEmployees();
        openEmployeeDetail(response.employee.id);
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? formatEmployeeAccessError(submitError.message)
            : 'Unable to rejoin employee'
        );
      } finally {
        setRejoinButtonLoading(null);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Total employees"
          value={stats.total}
          hint="Present workforce: active and probation employees."
          tone="brand"
          onClick={() => { selectEmployeeKpi('present', '', false); }}
          selected={hasOnlyKpiFilters && filters.employeeStatus === 'present' && !filters.accountState}
        />
        <StatCard
          label="Active"
          value={stats.activeCount}
          hint="Employees currently marked active."
          tone="success"
          onClick={() => { selectEmployeeKpi('active', '', false); }}
          selected={hasOnlyKpiFilters && filters.employeeStatus === 'active' && !filters.accountState}
        />
        <StatCard
          label="Onboarding"
          value={stats.onboardingCount}
          hint="Employees still moving through setup."
          tone="warning"
          onClick={() => { selectEmployeeKpi('onboarding', '', false); }}
          selected={hasOnlyKpiFilters && filters.employeeStatus === 'onboarding' && !filters.accountState}
        />
        <StatCard
          label="Access granted"
          value={stats.accessEnabledCount}
          hint="Employees with active tenant login access."
          tone="neutral"
          onClick={() => { selectEmployeeKpi('', 'activated', true); }}
          selected={hasOnlyKpiFilters && !filters.employeeStatus && filters.accountState === 'activated'}
        />
      </div>

      <div id="employee-results" className="scroll-mt-6">
      <SectionCard
        title="Employees"
        actions={
          <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  downloadCsv();
                }}
                className="btn-secondary"
                disabled={headerLoading !== null}
              >
              {headerLoading === 'export' ? 'Exporting...' : 'Export'}
            </button>
              <button
                type="button"
                onClick={() => {
                  setHeaderLoading('add');
                  setDrawerOpen(true);
                setTimeout(() => {
                  setHeaderLoading(null);
                }, 150);
              }}
              className="btn-primary"
              disabled={headerLoading !== null}
            >
              {headerLoading === 'add' ? 'Opening...' : 'Add New'}
            </button>
              <button
                type="button"
                onClick={() => {
                  setShowHelp((current) => !current);
                }}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-strong)] bg-white text-lg font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
                aria-label="Toggle employee help"
                title="Employees vs users"
              disabled={headerLoading !== null}
            >
              i
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {showHelp ? (
            <div className="surface-muted p-4 text-sm leading-7 text-[color:var(--text-muted)]">
              <strong className="text-slate-900">Employees vs users:</strong> Employees are HR records. Login access controls whether that employee can sign in to the tenant app. Create a basic record here, then use the employee detail page for full updates.
            </div>
          ) : null}

          <div className="employee-filter-grid grid gap-3 md:grid-cols-4">
            <input
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              className="control-input"
              placeholder="Search employees"
            />
            <select
              value={filters.office}
              onChange={(event) => {
                setFilters((current) => ({ ...current, office: event.target.value }));
              }}
              className="control-input"
            >
              <option value="">All offices</option>
              {officeFilterOptions.map((office) => (
                <option key={office.value} value={office.value}>
                  {office.label}
                </option>
              ))}
            </select>
            <select
              value={filters.accountState}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  accountState: event.target.value as typeof DEFAULT_FILTERS.accountState
                }));
              }}
              className="control-input"
            >
              <option value="">All access states</option>
              <option value="activated">Access granted</option>
              <option value="need_invitation">No login access</option>
              <option value="disabled">Access disabled</option>
            </select>
            <select
              value={filters.jobTitle}
              onChange={(event) => {
                setFilters((current) => ({ ...current, jobTitle: event.target.value }));
              }}
              className="control-input"
            >
              <option value="">All job titles</option>
              {filterOptions.jobTitles.map((jobTitle) => (
                <option key={jobTitle} value={jobTitle}>
                  {jobTitle}
                </option>
              ))}
            </select>
            <select
              value={filters.employeeStatus}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  employeeStatus: event.target.value
                }));
              }}
              className="control-input"
            >
              <option value="">All statuses</option>
              <option value="present">Present (active + probation)</option>
              {employeeStatusFilterOptions.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
            <label className="flex min-h-12 items-center gap-2 rounded-xl border border-[color:var(--border)] px-3">
              <input
                type="checkbox"
                checked={includeArchivedOffices}
                onChange={(event) => {
                  setIncludeArchivedOffices(event.target.checked);
                }}
              />
              <span className="text-sm text-slate-700">Include archived offices</span>
            </label>
            <label className="flex min-h-12 items-center gap-2 rounded-xl border border-[color:var(--border)] px-3 md:col-span-2">
              <input
                type="checkbox"
                checked={includeOtherStatuses}
                onChange={(event) => {
                  setIncludeOtherStatuses(event.target.checked);
                }}
              />
              <span className="text-sm text-slate-700">
                Include resigned, terminated, inactive, absconding, and on leave
              </span>
            </label>
            <div className="flex gap-3 items-center justify-between md:col-span-1">
              <button
                type="button"
                onClick={() => {
                  applyFilters();
                }}
                className="btn-primary"
                disabled={filterLoading !== null}
              >
                {filterLoading === 'apply' ? 'Applying...' : 'Apply filters'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleared = {
                    ...DEFAULT_FILTERS
                  };
                  setFilters(cleared);
                  setIncludeOtherStatuses(false);
                  loadEmployees(cleared, 'reset', false, 1, pagination.pageSize);
                }}
                className="btn-secondary"
                disabled={filterLoading !== null}
              >
                {filterLoading === 'reset' ? 'Resetting...' : 'Reset'}
              </button>
            </div>
          </div>

          <div className="table-shell">
            <table className="w-full min-w-[1100px] table-fixed border-collapse">
              <colgroup>
                <col className="w-[4%]" />
                <col className="w-[16%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[10%]" />
                <col className="w-[10%]" />
                <col className="w-[8%]" />
              </colgroup>
              <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                <tr className="">
                  <th className="px-5 py-3 text-center font-semibold">Sr.</th>
                  <th className=" px-5 py-3 font-semibold">Employee</th>
                  <th className=" px-5 py-3 font-semibold">Job title</th>
                  <th className=" px-5 py-3 font-semibold">Manager</th>
                  <th className=" px-5 py-3 font-semibold">Department</th>
                  <th className=" px-5 py-3 font-semibold">Office</th>
                  <th className=" px-5 py-3 font-semibold">Status</th>
                  <th className=" px-5 py-3 font-semibold">Login access</th>
                  <th className="px-5 py-3 text-left font-semibold">View</th>
                </tr>
              </thead>
              <tbody>
                {tableLoading ? (
                  Array.from({ length: 6 }).map((_, rowIndex) => (
                    <tr
                      key={'employee-skeleton-' + String(rowIndex)}
                      className="border-t border-[color:var(--border)]"
                    >
                      <td colSpan={9} className="px-4 py-3">
                        <div className="grid grid-cols-9 gap-4 items-center">
                          <div className="h-4 w-6 animate-pulse rounded bg-slate-200" />
                          <div className="col-span-2 space-y-2">
                            <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
                          </div>
                          <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                          <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                          <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                          <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                          <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
                          <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
                          <div className="h-9 w-10 animate-pulse rounded-full bg-slate-100" />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : visibleEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                      No employees match your current filters.
                    </td>
                  </tr>
                ) : (
                  visibleEmployees.map((employee, index) => (
                    <tr
                      key={employee.id}
                      className="border-t border-[color:var(--border)]"
                    >
                      <td className="text-center text-sm font-medium text-[color:var(--text-muted)]">
                        {(pagination.page - 1) * pagination.pageSize + index + 1}
                      </td>
                      <td className="min-w-0">
                        <div className="flex items-center gap-3">
                          <EmployeeAvatar
                            displayName={employee.displayName}
                            profilePhotoUrl={employee.profilePhotoUrl}
                            className="h-10 w-10 shrink-0 text-xs"
                          />
                          <a
                            href={`/app/employees/${employee.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-900 hover:underline"
                          >
                            <span className="truncate">{employee.displayName}</span>
                            <ExternalLink size={14} aria-hidden="true" className="shrink-0" />
                          </a>
                        </div>
                      </td>
                      <td className="text-sm text-slate-700">{employee.designation ?? 'Not set'}</td>
                      <td className="text-sm text-slate-700">{employee.lineManagerName ?? 'Not set'}</td>
                      <td className="text-sm text-slate-700">{employee.department?.name ?? 'Not linked'}</td>
                      <td>
                        <p className="text-sm text-slate-700">{employee.office ?? 'Not set'}</p>
                        {employee.office &&
                        !activeOfficeNameSet.has(employee.office.toLowerCase()) ? (
                          <p className="text-xs text-amber-700">Belongs to archived office</p>
                        ) : null}
                      </td>
                      <td>
                        <span className={getPrimaryStatusPillClass(employee)}>{getPrimaryStatusLabel(employee)}</span>
                      </td>
                      <td className="text-sm font-medium text-slate-700">{employee.accountStateLabel}</td>
                      <td className="text-right">
                        <div className="flex flex-wrap items-center gap-2 justify-end">
                          {canRejoinEmployee(employee) ? (
                            <button
                              type="button"
                              onClick={() => {
                                openRejoinDrawer(employee);
                              }}
                              disabled={rejoinLoadingEmployeeId !== null || pending}
                              className="btn-secondary !px-4 !py-2"
                            >
                              {rejoinLoadingEmployeeId === employee.id ? 'Opening...' : 'Rejoin'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              openEmployeeDetail(employee.id);
                            }}
                            disabled={viewLoadingEmployeeId !== null}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            {viewLoadingEmployeeId === employee.id ? 'Opening...' : 'View'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[color:var(--text-muted)]">
              Showing {pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1}
              {' '}to {Math.min(pagination.page * pagination.pageSize, pagination.totalCount)} of {pagination.totalCount} employees
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
                Per page
                <select
                  value={pagination.pageSize}
                  onChange={(event) => {
                    const nextPageSize = Number(event.target.value) as (typeof PAGE_SIZE_OPTIONS)[number];
                    loadEmployees(filters, undefined, includeOtherStatuses, 1, nextPageSize);
                  }}
                  className="control-input !w-auto !rounded-xl !px-3 !py-2"
                >
                  {PAGE_SIZE_OPTIONS.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn-secondary !px-3 !py-2"
                disabled={pagination.page <= 1 || tableLoading}
                onClick={() => {
                  loadEmployees(filters, undefined, includeOtherStatuses, pagination.page - 1, pagination.pageSize);
                }}
              >
                Previous
              </button>
              <span className="text-sm font-medium text-slate-700">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="btn-secondary !px-3 !py-2"
                disabled={pagination.page >= pagination.totalPages || tableLoading}
                onClick={() => {
                  loadEmployees(filters, undefined, includeOtherStatuses, pagination.page + 1, pagination.pageSize);
                }}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </SectionCard>
      </div>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close add employee drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Quick add</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  Add employee
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Create a basic employee record here, then complete the rest from the employee detail page.
                </p>
              </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerButtonLoading('close');
                    resetForm();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                {drawerButtonLoading === 'close' ? 'Closing...' : 'Close'}
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>First name</FormLabel>
                  <input
                    value={formState.firstName}
                    onChange={(event) => {
                      updateForm('firstName', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Last name</FormLabel>
                  <input
                    value={formState.lastName}
                    onChange={(event) => {
                      updateForm('lastName', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Work email</FormLabel>
                  <input
                    value={formState.email}
                    onChange={(event) => {
                      updateForm('email', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Join date
                  <FormattedDateInput
                                        value={formState.joinDate}
                    onChange={(event) => {
                      updateForm('joinDate', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Department
                  <select
                    value={formState.departmentId}
                    onChange={(event) => {
                      updateForm('departmentId', event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No department linked</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Job title
                  <select
                    value={formState.designation}
                    onChange={(event) => {
                      updateForm('designation', event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No job title linked</option>
                    {jobTitles.map((jobTitle) => (
                      <option key={jobTitle.id} value={jobTitle.title}>
                        {jobTitle.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Office
                  <select
                    value={formState.office}
                    onChange={(event) => {
                      updateForm('office', event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No office linked</option>
                    {offices.map((office) => (
                      <option key={office.id} value={office.name}>
                        {office.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Line manager
                    <select
                      value={formState.managerEmployeeId}
                      onChange={(event) => {
                        const selectedManager = managers.find(
                          (manager) => manager.id === event.target.value
                      );
                      updateForm('managerEmployeeId', event.target.value);
                      updateForm('lineManagerName', selectedManager?.displayName ?? '');
                    }}
                    className="control-input"
                  >
                    <option value="">No manager linked</option>
                    {managers.map((manager) => (
                      <option key={manager.id} value={manager.id}>
                        {manager.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Employee status
                  <select
                    value={formState.employeeStatus}
                    onChange={(event) => {
                      updateForm(
                        'employeeStatus',
                        event.target.value as EmployeeFormState['employeeStatus']
                      );
                    }}
                    className="control-input"
                  >
                  {filterOptions.employeeStatuses.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="surface-muted p-5">
                <label className="flex items-center gap-3 text-sm font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    checked={formState.loginAccessEnabled}
                    onChange={(event) => {
                      updateForm('loginAccessEnabled', event.target.checked);
                    }}
                    className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                  />
                  Enable login access
                </label>
                <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                  Use this when you want to approve tenant login access now. Email and Password creates the account immediately. Google and Microsoft let the employee claim access the first time they sign in with that provider.
                </p>
              </div>

              {formState.loginAccessEnabled ? (
                <div className="surface-muted grid gap-4 p-5">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Login email
                    <input
                      value={formState.loginEmail}
                      onChange={(event) => {
                        updateForm('loginEmail', event.target.value);
                      }}
                      className="control-input"
                      placeholder="employee@company.com"
                    />
                  </label>
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={formState.allowPasswordLogin}
                        onChange={(event) => {
                          updateForm('allowPasswordLogin', event.target.checked);
                        }}
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Email and Password
                    </label>
                    <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={formState.allowGoogleLogin}
                        onChange={(event) => {
                          updateForm('allowGoogleLogin', event.target.checked);
                        }}
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Google
                    </label>
                    <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={formState.allowMicrosoftLogin}
                        onChange={(event) => {
                          updateForm('allowMicrosoftLogin', event.target.checked);
                        }}
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Microsoft
                    </label>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      App role
                      <select
                        value={formState.loginRole}
                        onChange={(event) => {
                          updateForm(
                            'loginRole',
                            event.target.value as EmployeeFormState['loginRole']
                          );
                        }}
                        className="control-input"
                      >
                        <option value="employee">Employee</option>
                        <option value="tenant_admin">Tenant admin</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Temporary password
                      <input
                        type="password"
                        value={formState.loginPassword}
                        onChange={(event) => {
                          updateForm('loginPassword', event.target.value);
                        }}
                        className="control-input"
                        placeholder={
                          formState.allowPasswordLogin
                            ? 'Minimum 8 characters'
                            : 'Password not required unless Email and Password is enabled'
                        }
                        disabled={!formState.allowPasswordLogin}
                      />
                    </label>
                  </div>
                  <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                    Email and Password creates login immediately. Google and Microsoft simply approve those providers for this email, and the employee will claim access the first time they sign in with the matching account.
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    submitEmployee();
                  }}
                  disabled={pending || drawerButtonLoading === 'create'}
                  className="btn-primary"
                >
                  {drawerButtonLoading === 'create' ? 'Creating...' : 'Create employee'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerButtonLoading('cancel');
                    resetForm();
                  }}
                  className="btn-secondary"
                >
                  {drawerButtonLoading === 'cancel' ? 'Cancelling...' : 'Cancel'}
                </button>
              </div>

              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : null}

      {rejoinDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close rejoin employee drawer"
            className="app-drawer-backdrop"
            onClick={resetRejoinForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Rejoin employee</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  Create a new employee cycle
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  {rejoinFormState.employeeName} will keep the old resigned cycle as history while
                  this action creates a fresh active employee and membership record.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRejoinButtonLoading('close');
                  resetRejoinForm();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                {rejoinButtonLoading === 'close' ? 'Closing...' : 'Close'}
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>First name</FormLabel>
                  <input
                    value={rejoinFormState.firstName}
                    onChange={(event) => {
                      updateRejoinForm('firstName', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Last name</FormLabel>
                  <input
                    value={rejoinFormState.lastName}
                    onChange={(event) => {
                      updateRejoinForm('lastName', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Work email</FormLabel>
                  <input
                    value={rejoinFormState.email}
                    onChange={(event) => {
                      updateRejoinForm('email', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Join date</FormLabel>
                  <FormattedDateInput
                    value={rejoinFormState.joinDate}
                    onChange={(event) => {
                      updateRejoinForm('joinDate', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Employee code
                  <input
                    value={rejoinFormState.employeeCode}
                    onChange={(event) => {
                      updateRejoinForm('employeeCode', event.target.value);
                    }}
                    className="control-input"
                    placeholder="Keep existing or enter a new code"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Department
                  <select
                    value={rejoinFormState.departmentId}
                    onChange={(event) => {
                      updateRejoinForm('departmentId', event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No department linked</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Job title
                  <select
                    value={rejoinFormState.designation}
                    onChange={(event) => {
                      updateRejoinForm('designation', event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No job title linked</option>
                    {jobTitles.map((jobTitle) => (
                      <option key={jobTitle.id} value={jobTitle.title}>
                        {jobTitle.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Office
                  <select
                    value={rejoinFormState.office}
                    onChange={(event) => {
                      updateRejoinForm('office', event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No office linked</option>
                    {offices.map((office) => (
                      <option key={office.id} value={office.name}>
                        {office.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Line manager
                  <select
                    value={rejoinFormState.managerEmployeeId}
                    onChange={(event) => {
                      const selectedManager = managers.find(
                        (manager) => manager.id === event.target.value
                      );
                      updateRejoinForm('managerEmployeeId', event.target.value);
                      updateRejoinForm('lineManagerName', selectedManager?.displayName ?? '');
                    }}
                    className="control-input"
                  >
                    <option value="">No manager linked</option>
                    {managers.map((manager) => (
                      <option key={manager.id} value={manager.id}>
                        {manager.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Rejoin reason
                  <input
                    value={rejoinFormState.rejoinReason}
                    onChange={(event) => {
                      updateRejoinForm('rejoinReason', event.target.value);
                    }}
                    className="control-input"
                    placeholder="Optional note for audit history"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    submitRejoin();
                  }}
                  disabled={pending || rejoinButtonLoading === 'confirm'}
                  className="btn-primary"
                >
                  {rejoinButtonLoading === 'confirm' ? 'Rejoining...' : 'Confirm rejoin'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejoinButtonLoading('cancel');
                    resetRejoinForm();
                  }}
                  className="btn-secondary"
                >
                  {rejoinButtonLoading === 'cancel' ? 'Cancelling...' : 'Cancel'}
                </button>
              </div>

              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
