'use client';

import { useCallback, useEffect, useState } from 'react';

export type AllTaskDateFilterType = 'work_log' | 'work_date';

type UseAllTaskFiltersOptions = {
  scope: 'tenant' | 'team';
  initialPageSize: number;
  reload: () => Promise<boolean>;
};

const readCsv = (params: URLSearchParams, key: string) =>
  (params.get(key) ?? '').split(',').map((value) => value.trim()).filter(Boolean);

export function useAllTaskFilters({ scope, initialPageSize, reload }: UseAllTaskFiltersOptions) {
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [assigneeFilter, setAssigneeFilter] = useState<string[]>([]);
  const [clientFilter, setClientFilter] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [taskSearch, setTaskSearch] = useState('');
  const [dateFilterType, setDateFilterType] = useState<AllTaskDateFilterType>('work_log');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [appliedWorkLogDate, setAppliedWorkLogDate] = useState('');
  const [appliedWorkLogEndDate, setAppliedWorkLogEndDate] = useState('');

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode: AllTaskDateFilterType = params.get('filterMode') === 'work_date' || params.has('startDate')
      ? 'work_date'
      : 'work_log';
    setPageSize(Number(params.get('pageSize')) || initialPageSize);
    setDateFilterType(mode);
    setAssigneeFilter(readCsv(params, mode === 'work_log' ? 'timeLogEmployeeIds' : 'assigneeEmployeeIds'));
    setClientFilter(readCsv(params, 'clientIds'));
    setProjectFilter(readCsv(params, 'projectIds'));
    setCategoryFilter(readCsv(params, 'categoryIds'));
    setTaskSearch(params.get(scope === 'team' ? 'search' : 'titleSearch') ?? '');
    setDateFrom(params.get(mode === 'work_log' ? 'workLogStartDate' : 'startDate') ?? '');
    setDateTo(params.get(mode === 'work_log' ? 'workLogEndDate' : 'endDate') ?? '');
    setAppliedWorkLogDate(params.get('workLogStartDate') ?? '');
    setAppliedWorkLogEndDate(params.get('workLogEndDate') ?? '');
  }, [initialPageSize, scope]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const resetView = useCallback(() => {
    setTaskSearch('');
    setAssigneeFilter([]);
    setClientFilter([]);
    setProjectFilter([]);
    setCategoryFilter([]);
    setDateFilterType('work_log');
    setDateFrom('');
    setDateTo('');
    setAppliedWorkLogDate('');
    setAppliedWorkLogEndDate('');
  }, []);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    const currentParams = new URLSearchParams(window.location.search);
    if (currentParams.get('tab') === 'activity') params.set('tab', 'activity');
    params.set('filterMode', dateFilterType);
    if (taskSearch.trim()) params.set(scope === 'team' ? 'search' : 'titleSearch', taskSearch.trim());
    if (assigneeFilter.length) {
      params.set(dateFilterType === 'work_log' ? 'timeLogEmployeeIds' : 'assigneeEmployeeIds', assigneeFilter.join(','));
    }
    if (clientFilter.length) params.set('clientIds', clientFilter.join(','));
    if (projectFilter.length) params.set('projectIds', projectFilter.join(','));
    if (categoryFilter.length) params.set('categoryIds', categoryFilter.join(','));
    if (dateFilterType === 'work_log') {
      if (dateFrom) params.set('workLogStartDate', dateFrom);
      if (dateFrom && dateTo) params.set('workLogEndDate', dateTo);
    } else {
      if (dateFrom) params.set('startDate', dateFrom);
      if (dateTo) params.set('endDate', dateTo);
    }
    if (pageSize !== 25) params.set('pageSize', String(pageSize));
    return params;
  }, [assigneeFilter, categoryFilter, clientFilter, dateFilterType, dateFrom, dateTo, pageSize, projectFilter, scope, taskSearch]);

  const applyFiltersAndReload = useCallback(async () => {
    const previousUrl = `${window.location.pathname}${window.location.search}`;
    const params = buildQuery();
    params.delete('page');
    const query = params.toString();
    window.history.replaceState(null, '', query ? `${window.location.pathname}?${query}` : window.location.pathname);
    if (await reload()) {
      setAppliedWorkLogDate(dateFilterType === 'work_log' ? dateFrom : '');
      setAppliedWorkLogEndDate(dateFilterType === 'work_log' ? dateTo : '');
      return;
    }
    window.history.replaceState(null, '', previousUrl);
  }, [buildQuery, dateFilterType, dateFrom, dateTo, reload]);

  const resetFiltersAndReload = useCallback(async () => {
    resetView();
    const currentTab = new URLSearchParams(window.location.search).get('tab');
    const nextUrl = currentTab === 'activity'
      ? `${window.location.pathname}?tab=activity`
      : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
    await reload();
  }, [reload, resetView]);

  const goToPage = useCallback(async (page: number) => {
    const params = new URLSearchParams(window.location.search);
    if (page > 1) params.set('page', String(page));
    else params.delete('page');
    window.history.replaceState(null, '', `${window.location.pathname}${params.toString() ? `?${params}` : ''}`);
    await reload();
  }, [reload]);

  return {
    pageSize,
    setPageSize,
    assigneeFilter,
    setAssigneeFilter,
    clientFilter,
    setClientFilter,
    projectFilter,
    setProjectFilter,
    categoryFilter,
    setCategoryFilter,
    taskSearch,
    setTaskSearch,
    dateFilterType,
    setDateFilterType,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    appliedWorkLogDate,
    appliedWorkLogEndDate,
    resetView,
    applyFiltersAndReload,
    resetFiltersAndReload,
    goToPage
  };
}
