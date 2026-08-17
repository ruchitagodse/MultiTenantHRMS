'use client';

import { useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { EmployeeBandReportFilters } from './employee-band-reports/employee-band-report-filters';
import { EmployeeBandSummaryCards } from './employee-band-reports/employee-band-summary-cards';
import type { EmployeeBandKpi } from './employee-band-reports/employee-band-summary-cards';
import { EmployeeBandReportTabs } from './employee-band-reports/employee-band-report-tabs';
import { HeadcountReportTable } from './employee-band-reports/headcount-report-table';
import { EmployeesReportTable } from './employee-band-reports/employees-report-table';
import { MovementHistoryTable } from './employee-band-reports/movement-history-table';
import type {
  ActiveTab,
  DepartmentOption,
  EmployeeBandOption,
  EmployeeRow,
  Filters,
  HeadcountRow,
  MovementRow,
  OfficeOption,
  PaginationState,
  ReportSummary
} from './employee-band-reports/employee-band-report-types';

const DEFAULT_FILTERS: Filters = {
  bandId: '',
  status: 'active',
  assignment: '',
  departmentId: '',
  officeId: '',
  employeeStatus: 'active',
  fromDate: '',
  toDate: '',
  search: '',
  includeArchived: false
};

const toQueryString = (filters: Filters, tab: ActiveTab, pagination: PaginationState) => {
  const params = new URLSearchParams();
  if (filters.bandId) params.set('bandId', filters.bandId);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.assignment) params.set('assignment', filters.assignment);

  if (tab !== 'headcount') {
    if (filters.departmentId) params.set('departmentId', filters.departmentId);
    if (filters.officeId) params.set('officeId', filters.officeId);
    if (filters.employeeStatus) params.set('employeeStatus', filters.employeeStatus);
    if (filters.search.trim()) params.set('search', filters.search.trim());
  }

  if (filters.includeArchived) params.set('includeArchived', 'true');

  if (tab === 'movements') {
    if (filters.fromDate) params.set('fromDate', filters.fromDate);
    if (filters.toDate) params.set('toDate', filters.toDate);
  }

  params.set('page', String(pagination.page));
  params.set('pageSize', String(pagination.pageSize));

  const query = params.toString();
  return query ? `?${query}` : '';
};

const requestJson = async <T,>(input: RequestInfo): Promise<T> => {
  const response = await fetch(input, { credentials: 'include' });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') throw new Error(maybeError.error.message);
    }
    throw new Error('Request failed');
  }
  return data as T;
};

export function EmployeeBandReportsWorkspace({
  initialSummary,
  initialHeadcount,
  initialEmployees,
  initialMovements,
  initialHeadcountPagination,
  initialEmployeePagination,
  initialMovementPagination,
  bandOptions,
  departmentOptions,
  officeOptions
}: {
  initialSummary: ReportSummary;
  initialHeadcount: HeadcountRow[];
  initialEmployees: EmployeeRow[];
  initialMovements: MovementRow[];
  initialHeadcountPagination: PaginationState;
  initialEmployeePagination: PaginationState;
  initialMovementPagination: PaginationState;
  bandOptions: EmployeeBandOption[];
  departmentOptions: DepartmentOption[];
  officeOptions: OfficeOption[];
}) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [activeTab, setActiveTab] = useState<ActiveTab>('headcount');
  const [selectedKpi, setSelectedKpi] = useState<EmployeeBandKpi | null>('activeBands');
  const [summary, setSummary] = useState(initialSummary);
  const [headcountRows, setHeadcountRows] = useState(initialHeadcount);
  const [employeeRows, setEmployeeRows] = useState(initialEmployees);
  const [movementRows, setMovementRows] = useState(initialMovements);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [pagination, setPagination] = useState<Record<ActiveTab, PaginationState>>({
    headcount: initialHeadcountPagination,
    employees: initialEmployeePagination,
    movements: initialMovementPagination
  });

  const loadReportData = (tab: ActiveTab, nextFilters: Filters, nextPagination = pagination[tab]) => {
    const query = toQueryString(nextFilters, tab, nextPagination);
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        const summaryPromise = requestJson<{ summary: ReportSummary }>(`/api/tenant/reports/employee-bands/summary${query}`);
        if (tab === 'headcount') {
          const [summaryResponse, response] = await Promise.all([
            summaryPromise,
            requestJson<{ rows: HeadcountRow[]; pagination: PaginationState }>(`/api/tenant/reports/employee-bands/headcount${query}`)
          ]);
          setSummary(summaryResponse.summary);
          setHeadcountRows(response.rows);
          setPagination((current) => ({ ...current, headcount: response.pagination }));
        } else if (tab === 'employees') {
          const [summaryResponse, response] = await Promise.all([
            summaryPromise,
            requestJson<{ rows: EmployeeRow[]; pagination: PaginationState }>(`/api/tenant/reports/employee-bands/employees${query}`)
          ]);
          setSummary(summaryResponse.summary);
          setEmployeeRows(response.rows);
          setPagination((current) => ({ ...current, employees: response.pagination }));
        } else {
          const [summaryResponse, response] = await Promise.all([
            summaryPromise,
            requestJson<{ rows: MovementRow[]; pagination: PaginationState }>(`/api/tenant/reports/employee-bands/movements${query}`)
          ]);
          setSummary(summaryResponse.summary);
          setMovementRows(response.rows);
          setPagination((current) => ({ ...current, movements: response.pagination }));
        }
        setStatusMessage('Report refreshed.');
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load report');
      }
    });
  };

  const switchTab = (tab: ActiveTab) => {
    setSelectedKpi(null);
    setActiveTab(tab);
    const nextPagination = { ...pagination[tab], page: 1 };
    setPagination((current) => ({ ...current, [tab]: nextPagination }));
    loadReportData(tab, filters, nextPagination);
  };

  const applyFilters = () => {
    setSelectedKpi(null);
    const nextPagination = { ...pagination[activeTab], page: 1 };
    setPagination((current) => ({ ...current, [activeTab]: nextPagination }));
    loadReportData(activeTab, filters, nextPagination);
  };

  const resetFilters = () => {
    setSelectedKpi(null);
    setFilters(DEFAULT_FILTERS);
    const nextPagination = { ...pagination[activeTab], page: 1 };
    setPagination((current) => ({ ...current, [activeTab]: nextPagination }));
    loadReportData(activeTab, DEFAULT_FILTERS, nextPagination);
  };

  const updatePage = (tab: ActiveTab, page: number) => {
    const nextPagination = { ...pagination[tab], page };
    setPagination((current) => ({ ...current, [tab]: nextPagination }));
    loadReportData(tab, filters, nextPagination);
  };

  const updatePageSize = (tab: ActiveTab, pageSize: number) => {
    const nextPagination = { ...pagination[tab], page: 1, pageSize };
    setPagination((current) => ({ ...current, [tab]: nextPagination }));
    loadReportData(tab, filters, nextPagination);
  };

  const selectKpi = (kpi: EmployeeBandKpi) => {
    const tab: ActiveTab = kpi === 'totalBands' || kpi === 'activeBands'
      ? 'headcount'
      : kpi === 'movementEvents'
        ? 'movements'
        : 'employees';
    const nextFilters: Filters = {
      ...DEFAULT_FILTERS,
      status: kpi === 'activeBands' ? 'active' : 'all',
      assignment: kpi === 'assignedEmployees'
        ? 'assigned'
        : kpi === 'unassignedEmployees'
          ? 'unassigned'
          : ''
    };
    const nextPagination = { ...pagination[tab], page: 1 };
    setSelectedKpi(kpi);
    setActiveTab(tab);
    setFilters(nextFilters);
    setPagination((current) => ({ ...current, [tab]: nextPagination }));
    loadReportData(tab, nextFilters, nextPagination);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[color:var(--border)] bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--danger)]">Reports</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Employee Band Reports</h1>
        <p className="mt-2 max-w-2xl text-sm text-[color:var(--text-muted)]">Track headcount, current assignments, and movement across employee bands.</p>
      </section>

      <EmployeeBandReportTabs activeTab={activeTab} pending={pending} onChange={switchTab} />
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      <EmployeeBandSummaryCards summary={summary} selected={selectedKpi} onSelect={selectKpi} />
      <SectionCard
        title="Employee Band Reports"
        description={activeTab === 'headcount'
          ? 'Review current employee counts across each band.'
          : activeTab === 'employees'
            ? 'Find current employees and their band assignments.'
            : 'Review historical employee-band assignment changes.'}
        actions={
          <button type="button" className="btn-secondary" onClick={() => loadReportData(activeTab, filters)} disabled={pending}>
            {pending ? 'Refreshing...' : 'Refresh'}
          </button>
        }
      >
        <EmployeeBandReportFilters activeTab={activeTab} filters={filters} bandOptions={bandOptions} departmentOptions={departmentOptions} officeOptions={officeOptions} pending={pending} onChange={setFilters} onApply={applyFilters} onReset={resetFilters} />
        {activeTab === 'headcount' ? <HeadcountReportTable rows={headcountRows} pagination={pagination.headcount} pending={pending} onPageChange={(page) => updatePage('headcount', page)} onPageSizeChange={(pageSize) => updatePageSize('headcount', pageSize)} /> : null}
        {activeTab === 'employees' ? <EmployeesReportTable rows={employeeRows} pagination={pagination.employees} pending={pending} onPageChange={(page) => updatePage('employees', page)} onPageSizeChange={(pageSize) => updatePageSize('employees', pageSize)} /> : null}
        {activeTab === 'movements' ? <MovementHistoryTable rows={movementRows} pagination={pagination.movements} pending={pending} onPageChange={(page) => updatePage('movements', page)} onPageSizeChange={(pageSize) => updatePageSize('movements', pageSize)} /> : null}
      </SectionCard>
    </div>
  );
}
