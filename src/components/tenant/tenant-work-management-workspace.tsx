'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { buildCsv, triggerCsvDownload } from '@/components/tenant/master-export-utils';
import { TeamActivityWorkspace } from '@/components/tenant/team-activity-workspace';
import { AllTasksFilters } from '@/components/tenant/all-tasks-filters';
import { AllTasksTable } from '@/components/tenant/all-tasks-table';
import { ReassignTaskModal } from '@/components/tenant/reassign-task-modal';
import {
  WorkManagementViewTabs,
  type WorkManagementView
} from '@/components/tenant/work-management-view-tabs';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FormLabel,
  PageHeader
} from '@/components/ui/workspace-primitives';
import { TableLoading } from '@/components/ui/table-loading';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { Drawer } from '@/components/workspaces/workspace-project-drawers';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { useAllTaskFilters } from '@/hooks/use-all-task-filters';
import { useTeamActivityFilters } from '@/hooks/use-team-activity-filters';
import {
  formatDisplayDateTime
} from '@/shared/config/date-display';

type CategorySummary = {
  id: string;
  name: string;
  description: string | null;
  shareWithDirectReports: boolean;
  status: string;
  workspaceProjectId: string | null;
  createdBy: {
    membershipId: string;
    employeeId: string | null;
    displayName: string;
    email: string;
  };
  permissions: {
    canEdit: boolean;
    canArchive: boolean;
    canCreateTask: boolean;
  };
};

export type TaskSummary = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  workspaceProjectId: string | null;
  estimatedMinutes: number | null;
  category: {
    id: string;
    name: string;
  } | null;
  assignee: {
    membershipId: string;
    employeeId: string;
    displayName: string;
    email: string;
  };
  assignedBy: {
    membershipId: string;
    employeeId: string | null;
    displayName: string;
    email: string;
  };
  createdBy: {
    membershipId: string;
    employeeId: string | null;
    displayName: string;
    email: string;
  };
  workLogEntries: Array<{
    employeeId: string;
    logDate: string;
    minutesSpent: number;
    notes?: string | null;
  }>;
  totalTimeLoggedMinutes: number;
  workedTodayMinutes: number;
  wasReassigned: boolean;
  reviews?: Array<{
    id: string;
    cycleNumber: number;
    status: string;
    reviewerEmployeeId: string;
    reviewerMembershipId: string;
  }>;
  permissions: {
    canEdit: boolean;
    canArchive: boolean;
    canUpdateStatus: boolean;
    canLogTime: boolean;
    canReassign: boolean;
    canViewHistory: boolean;
  };
};

type TaskDetail = TaskSummary & {
  timeLogs: Array<{
    id: string;
    logDate: string;
    minutesSpent: number;
    notes: string | null;
    employee: {
      id: string;
      displayName: string;
      email: string;
    };
    createdAt: string;
    updatedAt: string;
    permissions: {
      canEdit: boolean;
      canDelete: boolean;
    };
  }>;
  activity: Array<{
    id: string;
    eventType: string;
    metadata: Record<string, unknown>;
    createdAt: string;
    actor: {
      membershipId: string;
      employeeId: string | null;
      displayName: string;
      email: string;
    };
  }>;
};

export type AssignableEmployee = {
  id: string;
  membershipId: string;
  displayName: string;
  email: string;
};

export type TenantWorkspacePayload = {
  categories: CategorySummary[];
  tasks: TaskSummary[];
  employees: AssignableEmployee[];
  filterEmployees: AssignableEmployee[];
  assigneeFilterEmployees: AssignableEmployee[];
  timeLogFilterEmployees: AssignableEmployee[];
  assignableEmployees: AssignableEmployee[];
  taskMeta: { page: number; pageSize: number; total: number; totalPages: number };
  holdTaskCount: number;
  taskKpis: {
    open: number;
    completed: number;
    employees: number;
    timeLoggedMinutes: number;
  };
  workspaceProjects: Array<{
    id: string;
    projectCode: string;
    name: string;
    managerEmployeeId: string;
    client: {
      id: string;
      clientCode: string;
      displayName: string;
    };
    members?: Array<{ employeeId: string | null }>;
    workCategories: Array<{ id: string; name: string }>;
  }>;
};

export type TeamActivityPayload = Pick<TenantWorkspacePayload, 'employees' | 'workspaceProjects' | 'tasks'>;

export type TeamActivitySummaryPayload = Pick<TenantWorkspacePayload, 'employees' | 'workspaceProjects'> & {
  dailySummaries: Array<{
    employeeId: string;
    date: string;
    totalMinutes: number;
    logCount: number;
    projectMinutes: Record<string, number>;
  }>;
  employeeTotals: Array<{
    employeeId: string;
    totalMinutes: number;
    logCount: number;
    projectMinutes: Record<string, number>;
  }>;
};

type TenantWorkManagementWorkspaceProps = {
  initialData: TenantWorkspacePayload;
  initialView?: WorkManagementView;
  showChrome?: boolean;
  apiBasePath?: string;
  scope?: 'tenant' | 'team';
};

type FeedbackState = {
  tone: 'success' | 'error';
  message: string;
} | null;

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);
  const errorPayload = payload as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(
      errorPayload?.error?.message ?? `Request failed (${String(response.status)})`
    );
  }

  return payload as T;
};

const formatDate = (value: string | null) => {
  if (!value) {
    return 'No due date';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'No due date';
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
};

const formatDateTimeValue = (
  value: string | null,
  dateDisplaySettings?: Parameters<typeof formatDisplayDateTime>[2]
) => {
  if (!value) {
    return 'Not available';
  }

  return formatDisplayDateTime(value, 'Not available', dateDisplaySettings);
};

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours <= 0) {
    return `${String(remainder)}m`;
  }

  if (remainder === 0) {
    return `${String(hours)}h`;
  }

  return `${String(hours)}h ${String(remainder)}m`;
};

const labelize = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const priorityTone = (priority: string) => {
  switch (priority) {
    case 'urgent':
      return 'status-pill-warning';
    case 'high':
      return 'status-pill-brand';
    case 'medium':
      return 'status-pill-neutral';
    default:
      return 'status-pill-success';
  }
};

type ModalProps = {
  title: string;
  description: string;
  children: React.ReactNode;
  onClose: () => void;
  panelClassName?: string;
  variant?: 'drawer' | 'popup';
  showHeaderClose?: boolean;
  pending?: boolean;
};

function Modal({
  title,
  description,
  children,
  onClose,
  panelClassName,
  variant = 'drawer',
  showHeaderClose = true,
  pending = false
}: ModalProps) {
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, pending]);

  if (variant === 'popup') {
    return (
      <>
        <button
          type="button"
          className="app-drawer-backdrop"
          aria-label={`Close ${title}`}
          onClick={pending ? undefined : onClose}
        />
        <div className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6">
          <div
            className={
              panelClassName ??
              'relative z-[81] w-full max-w-lg max-h-[calc(100vh-3rem)] overflow-y-auto rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-2xl'
            }
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                {description ? <p className="section-label">{description}</p> : null}
                <h3 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h3>
              </div>
              {showHeaderClose ? (
                <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose} disabled={pending}>
                  Close
                </button>
              ) : null}
            </div>
            <div className="relative mt-6"><TableLoading pending={pending} />{children}</div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        className="app-drawer-backdrop"
        aria-label={`Close ${title}`}
        onClick={pending ? undefined : onClose}
      />
      <aside
        className={panelClassName ?? 'app-drawer-panel xl:max-w-4xl'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            {description ? <p className="section-label">{description}</p> : null}
            <h3 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h3>
          </div>
          {showHeaderClose ? (
            <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose} disabled={pending}>
              Close
            </button>
          ) : null}
        </div>
        <div className="relative mt-6"><TableLoading pending={pending} />{children}</div>
      </aside>
    </>
  );
}

export function TenantWorkManagementWorkspace({
  initialData,
  initialView = 'all',
  showChrome = true,
  apiBasePath = '/api/tenant/work-management',
  scope = 'tenant'
}: TenantWorkManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initialData);
  const api = useCallback((path: string) => `${apiBasePath}${path}`, [apiBasePath]);
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [activeView, setActiveView] = useState<WorkManagementView>(initialView);
  const teamActivityFilters = useTeamActivityFilters(initialData);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [exportPending, setExportPending] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);
  const [taskDetailPending, setTaskDetailPending] = useState(false);
  const [deleteTimeLogTarget, setDeleteTimeLogTarget] = useState<{ taskId: string; timeLogId: string } | null>(null);
  const [reassignTask, setReassignTask] = useState<TaskSummary | null>(null);
  const reassignableEmployees = useMemo(() => {
    if (!reassignTask?.workspaceProjectId) {
      return workspace.assignableEmployees;
    }

    const project = workspace.workspaceProjects.find(
      (item) => item.id === reassignTask.workspaceProjectId
    );
    if (!project) {
      return [];
    }

    const projectMemberIds = new Set(
      project.members?.map((member) => member.employeeId).filter(Boolean) ?? []
    );
    projectMemberIds.add(project.managerEmployeeId);
    return workspace.assignableEmployees.filter((employee) => projectMemberIds.has(employee.id));
  }, [reassignTask, workspace.assignableEmployees, workspace.workspaceProjects]);
  const [timeLogTask, setTimeLogTask] = useState<TaskSummary | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);
  const [viewingTimeLog, setViewingTimeLog] = useState<TaskDetail['timeLogs'][number] | null>(null);
  const [reassignEmployeeId, setReassignEmployeeId] = useState('');
  const [reassignStatus, setReassignStatus] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [reassignHoldLogDate, setReassignHoldLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [reassignHoldMinutes, setReassignHoldMinutes] = useState('60');
  const [reassignHoldNotes, setReassignHoldNotes] = useState('');
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [holdReason, setHoldReason] = useState('');
  const [holdLogDate, setHoldLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [holdMinutes, setHoldMinutes] = useState('60');
  const [holdNotes, setHoldNotes] = useState('');
  const [holdFeedback, setHoldFeedback] = useState<FeedbackState>(null);
  const [timeLogForm, setTimeLogForm] = useState({
    logDate: new Date().toISOString().slice(0, 10),
    minutesSpent: '60',
    notes: ''
  });
  const [reassignFeedback, setReassignFeedback] = useState<FeedbackState>(null);
  const [timeLogFeedback, setTimeLogFeedback] = useState<FeedbackState>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskRequestRef = useRef(0);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const loadWorkspace = async () => {
    setPending(true);
    try {
      const query = window.location.search;
      const scopedQuery = scope === 'team'
        ? `${query}${query ? '&' : '?'}scope=team`
        : query;
      const payload = await requestJson<TenantWorkspacePayload>(
        api(`/workspace${scopedQuery}`)
      );
      setWorkspace(payload);
      setPageSize(payload.taskMeta.pageSize);
      setPageError(null);
      return true;
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load workspace');
      return false;
    } finally {
      setPending(false);
    }
  };

  const {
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
    applyFiltersAndReload,
    resetFiltersAndReload,
    goToPage
  } = useAllTaskFilters({
    scope,
    initialPageSize: initialData.taskMeta.pageSize,
    reload: loadWorkspace
  });

  const loadComplianceWorkspace = useCallback(async (workLogStartDate: string, workLogEndDate: string, projectIds: string[], search = '') => {
    // The workspace endpoint loads one day's task details and expects workLogDate.
    // Range summaries use the separate team-activity-summary endpoint below.
    const requestParams = new URLSearchParams({ workLogDate: workLogStartDate });
    if (scope === 'team') requestParams.set('scope', 'team');
    if (search.trim()) requestParams.set('search', search.trim());
    if (projectIds.length > 0) requestParams.set('projectIds', projectIds.join(','));
    setPending(true);
    try {
      const payload = await requestJson<TeamActivityPayload>(
        api(`/team-activity?${requestParams.toString()}`)
      );
      setPageError(null);
      return payload;
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load team activity');
      throw loadError;
    } finally {
      setPending(false);
    }
  }, [api, scope]);

  const loadComplianceSummary = useCallback(async (
    workLogStartDate: string,
    workLogEndDate: string,
    projectIds: string[],
    includeDetails = true,
    employeeId?: string,
    employeeIds?: string[],
    search = ''
  ) => {
    const requestParams = new URLSearchParams({ workLogStartDate, workLogEndDate });
    if (scope === 'team') requestParams.set('scope', 'team');
    requestParams.set('includeDetails', String(includeDetails));
    if (employeeId) requestParams.set('employeeId', employeeId);
    if (employeeIds) requestParams.set('employeeIds', employeeIds.join(','));
    if (search.trim()) requestParams.set('search', search.trim());
    if (projectIds.length > 0) requestParams.set('projectIds', projectIds.join(','));
    setPending(true);
    try {
      const payload = await requestJson<TeamActivitySummaryPayload>(
        api(`/team-activity-summary?${requestParams.toString()}`)
      );
      setPageError(null);
      return payload;
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load team activity summary');
      throw loadError;
    } finally {
      setPending(false);
    }
  }, [api, scope]);

  const loadTaskDetail = async (taskId: string) => {
    const requestId = ++taskRequestRef.current;
    setTaskDetailPending(true);
    setTaskDetail(null);
    setSelectedTaskId(taskId);
    setTaskDetailOpen(true);
    try {
      const payload = await requestJson<{ task: TaskDetail }>(
        api(`/tasks/${taskId}`)
      );
      if (requestId !== taskRequestRef.current) return;
      setTaskDetail(payload.task);
      setPageError(null);
    } catch (loadError) {
      if (requestId !== taskRequestRef.current) return;
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load task detail');
    } finally {
      if (requestId === taskRequestRef.current) setTaskDetailPending(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const taskId = params.get('taskId');
    const workLogDate = params.get('workLogDate');
    const workLogStartDate = params.get('workLogStartDate') ?? workLogDate;
    const requestedWorkLogEndDate = params.get('workLogEndDate') ?? workLogDate;
    const workLogEndDate = workLogStartDate ? requestedWorkLogEndDate : null;
    const startDate = params.get('startDate');
    const endDate = params.get('endDate');
    const filterMode = params.get('filterMode');
    setDateFilterType(filterMode === 'work_date' || startDate ? 'work_date' : 'work_log');
    setDateFrom(workLogStartDate ?? startDate ?? '');
    setDateTo(workLogEndDate ?? endDate ?? '');
    if (taskId) {
      void loadTaskDetail(taskId);
    }
    if (window.location.search && !taskId) {
      void loadWorkspace();
    }
  }, []);

  const activeTasks = workspace.tasks;
  const hasAppliedWorkLogDate = Boolean(appliedWorkLogDate || appliedWorkLogEndDate);

  const isOnAppliedWorkLogDate = (date: string) => {
    const dateKey = date.slice(0, 10);
    return (
      (!appliedWorkLogDate || dateKey >= appliedWorkLogDate) &&
      (!appliedWorkLogEndDate || dateKey <= appliedWorkLogEndDate)
    );
  };

  const matchingWorkLogEntries = (task: TaskSummary) => {
    const entries = hasAppliedWorkLogDate
      ? task.workLogEntries.filter((entry) => isOnAppliedWorkLogDate(entry.logDate))
      : task.workLogEntries;

    if (assigneeFilter.length === 0) return entries;

    return dateFilterType === 'work_log'
      ? entries.filter((entry) => assigneeFilter.includes(entry.employeeId))
      : entries.filter((entry) => entry.employeeId === task.assignee.employeeId);
  };

  const displayedLoggedMinutes = (task: TaskSummary) =>
    hasAppliedWorkLogDate || assigneeFilter.length > 0
      ? matchingWorkLogEntries(task).reduce((total, entry) => total + entry.minutesSpent, 0)
      : task.totalTimeLoggedMinutes;

  const employeeNamesById = useMemo(() => {
    const names = new Map<string, string>();
    [
      ...workspace.employees,
      ...workspace.assigneeFilterEmployees,
      ...workspace.timeLogFilterEmployees,
      ...workspace.assignableEmployees
    ].forEach((employee) => names.set(employee.id, employee.displayName));
    return names;
  }, [
    workspace.assigneeFilterEmployees,
    workspace.assignableEmployees,
    workspace.employees,
    workspace.timeLogFilterEmployees
  ]);

  const workLogBreakdown = (task: TaskSummary) => {
    const minutesByEmployee = new Map<string, number>();
    matchingWorkLogEntries(task).forEach((entry) => {
      minutesByEmployee.set(
        entry.employeeId,
        (minutesByEmployee.get(entry.employeeId) ?? 0) + entry.minutesSpent
      );
    });
    return Array.from(minutesByEmployee, ([employeeId, minutes]) => ({
      employeeId,
      displayName: employeeNamesById.get(employeeId) ?? 'Unknown employee',
      minutes
    })).sort((left, right) => left.displayName.localeCompare(right.displayName));
  };

  const clientOptions = useMemo(() => {
    const clients = new Map<string, { value: string; label: string }>();
    workspace.workspaceProjects.forEach((project) => {
      clients.set(project.client.id, {
        value: project.client.id,
        label: `${project.client.clientCode} · ${project.client.displayName}`
      });
    });
    return Array.from(clients.values()).sort((left, right) => left.label.localeCompare(right.label));
  }, [workspace.workspaceProjects]);

  const filteredProjects = useMemo(() => {
    return workspace.workspaceProjects.filter(
      (project) => clientFilter.length === 0 || clientFilter.includes(project.client.id)
    );
  }, [clientFilter, workspace.workspaceProjects]);

  const projectOptions = useMemo(
    () =>
      filteredProjects.map((project) => ({
        value: project.id,
        label: `${project.projectCode} · ${project.name}`
      })),
    [filteredProjects]
  );

  const categoryOptions = useMemo(() => {
    const categories = new Map<string, { value: string; label: string; secondaryLabel?: string }>();
    workspace.categories.forEach((category) => {
      if (
        projectFilter.length > 0 &&
        (!category.workspaceProjectId || !projectFilter.includes(category.workspaceProjectId))
      ) {
        return;
      }

      if (
        clientFilter.length > 0 &&
        (!category.workspaceProjectId ||
          !filteredProjects.some((project) => project.id === category.workspaceProjectId))
      ) {
        return;
      }

      const project = category.workspaceProjectId
        ? workspace.workspaceProjects.find((item) => item.id === category.workspaceProjectId)
        : null;
      categories.set(category.id, {
        value: category.id,
        label: category.name,
        secondaryLabel: project?.projectCode
      });
    });
    return Array.from(categories.values()).sort((left, right) => left.label.localeCompare(right.label));
  }, [clientFilter, filteredProjects, projectFilter, workspace.categories]);

  const employeeOptions = useMemo(() => {
    const employees = dateFilterType === 'work_log'
      ? workspace.timeLogFilterEmployees
      : workspace.assigneeFilterEmployees;
    return employees
      .slice()
      .sort((left, right) => left.displayName.localeCompare(right.displayName))
      .map((employee) => ({ value: employee.id, label: employee.displayName }));
  }, [dateFilterType, workspace.assigneeFilterEmployees, workspace.timeLogFilterEmployees]);

  useEffect(() => {
    const projectIds = new Set(filteredProjects.map((project) => project.id));
    setProjectFilter((selected) => selected.filter((projectId) => projectIds.has(projectId)));
  }, [filteredProjects]);

  useEffect(() => {
    const categoryIds = new Set(categoryOptions.map((category) => category.value));
    setCategoryFilter((selected) => selected.filter((categoryId) => categoryIds.has(categoryId)));
  }, [categoryOptions]);

  useEffect(() => {
    const employeeIds = new Set(employeeOptions.map((employee) => employee.value));
    setAssigneeFilter((selected) => selected.filter((employeeId) => employeeIds.has(employeeId)));
  }, [employeeOptions]);

  const filteredTasks = useMemo(() => {
    return activeTasks.filter((task) => {
      if (assigneeFilter.length > 0) {
        if (dateFilterType === 'work_log') {
          const hasSelectedEmployeeLog = task.workLogEntries.some((entry) =>
            assigneeFilter.includes(entry.employeeId)
          );
          if (!hasSelectedEmployeeLog) return false;
        } else if (!assigneeFilter.includes(task.assignee.employeeId)) {
          return false;
        }
      }

      const project = task.workspaceProjectId
        ? workspace.workspaceProjects.find((item) => item.id === task.workspaceProjectId)
        : null;

      if (clientFilter.length > 0 && (!project || !clientFilter.includes(project.client.id))) {
        return false;
      }

      if (projectFilter.length > 0 && (!task.workspaceProjectId || !projectFilter.includes(task.workspaceProjectId))) {
        return false;
      }

      if (categoryFilter.length > 0 && (!task.category?.id || !categoryFilter.includes(task.category.id))) {
        return false;
      }

      if (taskSearch.trim() && !task.title.toLocaleLowerCase().includes(taskSearch.trim().toLocaleLowerCase())) {
        return false;
      }

      return true;
    });
  }, [
    activeTasks,
    assigneeFilter,
    categoryFilter,
    clientFilter,
    dateFilterType,
    projectFilter,
    taskSearch,
    workspace.workspaceProjects
  ]);

  const workedOnDateLabel = (task: TaskSummary) => {
    const matchingEntries = matchingWorkLogEntries(task);
    const latestEntry = matchingEntries
      .slice()
      .sort((left, right) => right.logDate.localeCompare(left.logDate))[0];
    return latestEntry ? formatDate(latestEntry.logDate) : 'No work date';
  };

  const taskStats = workspace.taskKpis;

  const goToTaskPage = (page: number) => {
    void goToPage(page);
  };

  const openReassignModal = (task: TaskSummary) => {
    setReassignTask(task);
    setReassignEmployeeId(task.assignee.employeeId);
    setReassignStatus(task.status);
    setReassignReason('');
    setReassignHoldLogDate(new Date().toISOString().slice(0, 10));
    setReassignHoldMinutes('60');
    setReassignHoldNotes('');
    setReassignFeedback(null);
    setReassignModalOpen(true);
  };

  const closeReassignModal = () => {
    setReassignModalOpen(false);
    setReassignTask(null);
  };

  const openTimeLogModal = (task: TaskSummary, timeLog?: TaskDetail['timeLogs'][number]) => {
    setTimeLogTask(task);
    setEditingTimeLogId(timeLog?.id ?? null);
    setTimeLogForm({
      logDate: timeLog?.logDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
      minutesSpent: String(timeLog?.minutesSpent ?? 60),
      notes: timeLog?.notes ?? ''
    });
    setTimeLogFeedback(null);
    setTimeLogModalOpen(true);
  };

  const closeTimeLogModal = () => {
    setTimeLogModalOpen(false);
    setTimeLogTask(null);
    setEditingTimeLogId(null);
  };

  const submitReassign = async () => {
    if (!reassignTask) {
      return;
    }

    setPending(true);
    setReassignFeedback(null);
    try {
      await requestJson(api(`/tasks/${reassignTask.id}/reassign`), {
        method: 'POST',
        body: JSON.stringify({
          assigneeEmployeeId: reassignEmployeeId,
          ...(scope === 'team' ? { scope: 'team' } : {}),
          status: reassignStatus || undefined,
          reason: reassignStatus === 'on_hold' ? reassignReason : undefined,
          ...(reassignStatus === 'on_hold'
            ? {
                logDate: reassignHoldLogDate,
                minutesSpent: Number(reassignHoldMinutes),
                notes: reassignHoldNotes.trim() || undefined
              }
            : {})
        })
      });
      await loadWorkspace();
      if (selectedTaskId === reassignTask.id) {
        await loadTaskDetail(reassignTask.id);
      }

      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      setReassignFeedback({ tone: 'success', message: 'Task reassigned.' });
      closeTimerRef.current = setTimeout(() => {
        setReassignFeedback(null);
        closeReassignModal();
        closeTimerRef.current = null;
      }, 1400);
    } catch (submitError) {
      setReassignFeedback({
        tone: 'error',
        message: submitError instanceof Error ? submitError.message : 'Unable to reassign task'
      });
    } finally {
      setPending(false);
    }
  };

  const applyQuickFilter = (quickFilter: 'hold' | null) => {
    const params = new URLSearchParams(window.location.search);
    if (quickFilter) params.set('quickFilter', quickFilter);
    else params.delete('quickFilter');
    params.delete('page');
    window.history.replaceState(null, '', params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname);
    void loadWorkspace();
  };

  const submitHoldStatus = async (status: 'on_hold' | 'in_progress') => {
    if (!taskDetail) return;
    if (status === 'on_hold' && (!holdReason.trim() || !holdLogDate || !holdMinutes || Number(holdMinutes) < 1)) {
      setHoldFeedback({ tone: 'error', message: 'Work date, time spent, and pause reason are required.' });
      return;
    }
    setPending(true);
    setHoldFeedback(null);
    try {
      await requestJson(api(`/tasks/${taskDetail.id}/status`), {
        method: 'POST',
        body: JSON.stringify({ status, reason: status === 'on_hold' ? holdReason.trim() : null, ...(status === 'on_hold' ? { logDate: holdLogDate, minutesSpent: Number(holdMinutes), notes: holdNotes.trim() || null } : {}) })
      });
      await loadWorkspace();
      await loadTaskDetail(taskDetail.id);
      setHoldModalOpen(false);
      setHoldReason('');
      setHoldLogDate(new Date().toISOString().slice(0, 10));
      setHoldMinutes('60');
      setHoldNotes('');
    } catch (caught) {
      setHoldFeedback({ tone: 'error', message: caught instanceof Error ? caught.message : 'Unable to update task status' });
    } finally {
      setPending(false);
    }
  };

  const submitTimeLog = async () => {
    if (!timeLogTask) {
      return;
    }

    setPending(true);
    setTimeLogFeedback(null);
    try {
      await requestJson(
        editingTimeLogId
          ? api(`/tasks/${timeLogTask.id}/time-logs/${editingTimeLogId}`)
          : api(`/tasks/${timeLogTask.id}/time-logs`),
        {
          method: editingTimeLogId ? 'PATCH' : 'POST',
          body: JSON.stringify({
            logDate: timeLogForm.logDate,
            minutesSpent: Number(timeLogForm.minutesSpent),
            notes: timeLogForm.notes
          })
        }
      );
      await loadWorkspace();
      if (selectedTaskId === timeLogTask.id) {
        await loadTaskDetail(timeLogTask.id);
      }

      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      setTimeLogFeedback({
        tone: 'success',
        message: editingTimeLogId ? 'Time log updated.' : 'Time logged.'
      });
      closeTimerRef.current = setTimeout(() => {
        setTimeLogFeedback(null);
        closeTimeLogModal();
        closeTimerRef.current = null;
      }, 1400);
    } catch (submitError) {
      setTimeLogFeedback({
        tone: 'error',
        message:
          submitError instanceof Error
            ? submitError.message
            : editingTimeLogId
              ? 'Unable to update time log'
              : 'Unable to log time'
      });
    } finally {
      setPending(false);
    }
  };

  const deleteTimeLog = async (taskId: string, timeLogId: string) => {
    setPending(true);
    setTimeLogFeedback(null);
    try {
      await requestJson(api(`/tasks/${taskId}/time-logs/${timeLogId}`), {
        method: 'DELETE'
      });
      await loadWorkspace();
      if (selectedTaskId === taskId) {
        await loadTaskDetail(taskId);
      }
      setTimeLogFeedback({
        tone: 'success',
        message: 'Time log removed.'
      });
    } catch (submitError) {
      setTimeLogFeedback({
        tone: 'error',
        message: submitError instanceof Error ? submitError.message : 'Unable to delete time log'
      });
    } finally {
      setPending(false);
    }
  };

  const handleExportCsv = async () => {
    setExportPending(true);
    try {
      const params = new URLSearchParams();
      params.set('filterMode', dateFilterType);
      if (assigneeFilter.length) {
        params.set(
          dateFilterType === 'work_log' ? 'timeLogEmployeeIds' : 'assigneeEmployeeIds',
          assigneeFilter.join(',')
        );
      }
      if (projectFilter.length) params.set('projectIds', projectFilter.join(','));
      if (categoryFilter.length) params.set('categoryIds', categoryFilter.join(','));
      if (dateFilterType === 'work_log') {
        if (dateFrom) params.set('workLogStartDate', dateFrom);
        if (dateFrom && dateTo) params.set('workLogEndDate', dateTo);
      }
      if (dateFilterType === 'work_date') {
        if (dateFrom) params.set('startDate', dateFrom);
        if (dateTo) params.set('endDate', dateTo);
      }
      params.set('pageSize', '10000');
      if (scope === 'team') params.set('scope', 'team');

      const fullData = await requestJson<TenantWorkspacePayload>(api(`/workspace?${params.toString()}`));
      const tasksToExport = fullData.tasks ?? [];

      const headers = [
        'Employee Name',
        'Task Title',
        'Task Description',
        'Start Date',
        'Due Date',
        'Work Log Date',
        'Work Log Hours',
        'Work Log Description',
        'Logged By',
        'Category',
        'Project',
        'Client',
        'Status',
        'Priority',
        'Assigned By'
      ];

      const rows: string[][] = [];

      tasksToExport.forEach((task) => {
        const project = task.workspaceProjectId
          ? workspace.workspaceProjects.find((item) => item.id === task.workspaceProjectId)
          : null;
        const projectLabel = project ? `${project.projectCode} - ${project.name}` : '-';
        const clientLabel = project ? `${project.client.clientCode} - ${project.client.displayName}` : '-';

        const matchingEntries = (dateFilterType === 'work_log' || hasAppliedWorkLogDate)
          ? task.workLogEntries.filter((entry) => {
              if (hasAppliedWorkLogDate && !isOnAppliedWorkLogDate(entry.logDate)) return false;
              if (assigneeFilter.length > 0 && dateFilterType === 'work_log' && !assigneeFilter.includes(entry.employeeId)) return false;
              return true;
            })
          : task.workLogEntries;

        if (matchingEntries.length > 0) {
          matchingEntries.forEach((entry) => {
            const loggerName = employeeNamesById.get(entry.employeeId) ?? task.assignee.displayName;
            rows.push([
              task.assignee.displayName,
              task.title,
              task.description ?? '',
              formatDate(task.startDate),
              formatDate(task.dueDate),
              formatDate(entry.logDate),
              formatMinutes(entry.minutesSpent),
              entry.notes ?? '',
              loggerName,
              task.category?.name ?? 'No category',
              projectLabel,
              clientLabel,
              labelize(task.status),
              labelize(task.priority),
              task.assignedBy.displayName
            ]);
          });
        } else {
          rows.push([
            task.assignee.displayName,
            task.title,
            task.description ?? '',
            formatDate(task.startDate),
            formatDate(task.dueDate),
            '-',
            '-',
            '-',
            '-',
            task.category?.name ?? 'No category',
            projectLabel,
            clientLabel,
            labelize(task.status),
            labelize(task.priority),
            task.assignedBy.displayName
          ]);
        }
      });

      const csvContent = buildCsv(headers, rows);
      const filename = `team-tasks-report-${dateFrom || 'all'}-to-${dateTo || 'all'}.csv`;
      triggerCsvDownload(filename, csvContent);
    } catch (exportErr) {
      setPageError(exportErr instanceof Error ? exportErr.message : 'Failed to export team tasks');
    } finally {
      setExportPending(false);
    }
  };

  return (
    <div className="space-y-6">
      {showChrome ? <PageHeader
        label="Work Management"
        title={scope === 'team' ? 'My Team Tasks' : 'All Employee Tasks'}
        subtitle={scope === 'team' ? 'Monitor work assigned to your direct reports and reassign team tasks.' : 'Oversee every category and task across the organization and reassign work.'}
        actions={scope === 'team' ? <button type="button" className="btn-secondary !h-11 !px-4 !py-2.5" onClick={handleExportCsv} disabled={pending || exportPending}>{exportPending ? 'Exporting…' : 'Export CSV'}</button> : null}
      /> : null}

      {pageError ? <div className="status-pill-warning">{pageError}</div> : null}

      <section className="space-y-6">
        {showChrome ? <WorkManagementViewTabs activeView={activeView} onChange={setActiveView} /> : null}

        {activeView === 'compliance' ? (
          <TeamActivityWorkspace
            workspace={workspace}
            filters={teamActivityFilters}
            onLoadComplianceWorkspace={loadComplianceWorkspace}
            onLoadComplianceSummary={loadComplianceSummary}
            isPending={pending}
            onLoadTaskDetail={loadTaskDetail}
          />
        ) : (
          <div className="surface-card p-5 md:p-6">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <>
                <button type="button" onClick={() => { applyQuickFilter('hold'); }} className="text-left rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-6 py-5">
                  <p className="text-sm font-semibold text-amber-800">Hold</p>
                  <p className="mt-4 text-3xl font-bold text-amber-950">{workspace.holdTaskCount}</p>
                </button>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Open</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.open}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Completed</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.completed}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Employees</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.employees}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Time Logged</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">
                    {formatMinutes(taskStats.timeLoggedMinutes)}
                  </p>
                </div>
              </>
            </div>

            <AllTasksFilters
              taskSearch={taskSearch}
              onTaskSearchChange={setTaskSearch}
              clientFilter={clientFilter}
              onClientFilterChange={setClientFilter}
              projectFilter={projectFilter}
              onProjectFilterChange={setProjectFilter}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              assigneeFilter={assigneeFilter}
              onAssigneeFilterChange={setAssigneeFilter}
              dateFilterType={dateFilterType}
              onDateFilterTypeChange={setDateFilterType}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              clientOptions={clientOptions}
              projectOptions={projectOptions}
              categoryOptions={categoryOptions}
              employeeOptions={employeeOptions}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              pending={pending}
              exportPending={exportPending}
              onExport={handleExportCsv}
              onApply={() => { void applyFiltersAndReload(); }}
              onReset={() => { void resetFiltersAndReload(); }}
            />

            <AllTasksTable
              tasks={filteredTasks}
              taskMeta={workspace.taskMeta}
              pending={pending}
              formatDate={formatDate}
              formatMinutes={formatMinutes}
              labelize={labelize}
              priorityTone={priorityTone}
              workedOnDateLabel={workedOnDateLabel}
              displayedLoggedMinutes={displayedLoggedMinutes}
              workLogBreakdown={workLogBreakdown}
              onViewTask={(taskId) => { void loadTaskDetail(taskId); }}
              onReassignTask={openReassignModal}
              onPreviousPage={() => { goToTaskPage(workspace.taskMeta.page - 1); }}
              onNextPage={() => { goToTaskPage(workspace.taskMeta.page + 1); }}
            />
          </div>
        )}
      </section>

      {reassignModalOpen && reassignTask ? <ReassignTaskModal
        task={reassignTask}
        employees={reassignableEmployees}
        employeeId={reassignEmployeeId}
        onEmployeeIdChange={setReassignEmployeeId}
        status={reassignStatus}
        onStatusChange={setReassignStatus}
        reason={reassignReason}
        onReasonChange={setReassignReason}
        holdLogDate={reassignHoldLogDate}
        onHoldLogDateChange={setReassignHoldLogDate}
        holdMinutes={reassignHoldMinutes}
        onHoldMinutesChange={setReassignHoldMinutes}
        holdNotes={reassignHoldNotes}
        onHoldNotesChange={setReassignHoldNotes}
        feedback={reassignFeedback}
        pending={pending}
        onClose={closeReassignModal}
        onSubmit={() => { void submitReassign(); }}
      /> : null}

      {holdModalOpen && taskDetail ? <Modal title="Pause task" description="Paused tasks remain available in the Hold filter." pending={pending} onClose={() => { setHoldModalOpen(false); setHoldFeedback(null); }}>
        <div className="space-y-4">
          {holdFeedback ? <p className={holdFeedback.tone === 'success' ? 'feedback-success' : 'feedback-error'} role="alert">{holdFeedback.message}</p> : null}
          <label className="space-y-2 text-sm font-medium"><FormLabel required>Work date</FormLabel><FormattedDateInput className="input-field" value={holdLogDate} onChange={(event) => setHoldLogDate(event.target.value)} /></label>
          <label className="space-y-2 text-sm font-medium"><FormLabel required>Time spent (minutes)</FormLabel><input type="number" min="1" max="1440" className="input-field" value={holdMinutes} onChange={(event) => setHoldMinutes(event.target.value)} /></label>
          <label className="space-y-2 text-sm font-medium"><FormLabel required>Reason for pausing</FormLabel><textarea className="input-field min-h-28" value={holdReason} onChange={(event) => setHoldReason(event.target.value)} required autoFocus maxLength={2000} /><p className="text-right text-xs text-slate-500">{2000 - holdReason.length} characters remaining</p></label>
          <label className="space-y-2 text-sm font-medium"><FormLabel>Work log notes</FormLabel><textarea className="input-field min-h-20" value={holdNotes} onChange={(event) => setHoldNotes(event.target.value)} maxLength={2000} /><p className="text-right text-xs text-slate-500">{2000 - holdNotes.length} characters remaining</p></label>
          <div className="flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={() => setHoldModalOpen(false)} disabled={pending}>Cancel</button><button type="button" className="btn-primary" onClick={() => { submitHoldStatus('on_hold'); }} disabled={pending || !holdLogDate || !holdMinutes || Number(holdMinutes) < 1 || !holdReason.trim()}>{pending ? 'Pausing...' : 'Pause Task'}</button></div>
        </div>
      </Modal> : null}

      {timeLogModalOpen && timeLogTask ? (
        <Modal
          title={editingTimeLogId ? 'Edit work log' : 'Log time'}
          description="Update the existing work log row instead of adding duplicate time."
          variant="popup"
          showHeaderClose={false}
          pending={pending}
          onClose={closeTimeLogModal}
        >
          <div className="space-y-4">
            {timeLogFeedback ? (
              <p
                className={
                  timeLogFeedback.tone === 'success' ? 'feedback-success' : 'feedback-error'
                }
                role="alert"
              >
                {timeLogFeedback.message}
              </p>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm font-medium">
                <FormLabel required>Log date</FormLabel>
                <FormattedDateInput
                  className="input-field" value={timeLogForm.logDate}
                  onChange={(event) => {
                    setTimeLogForm((current) => ({ ...current, logDate: event.target.value }));
                  }}
                />
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel required>Minutes spent</FormLabel>
                <input
                  className="input-field"
                  type="number"
                  min={1}
                  max={1440}
                  value={timeLogForm.minutesSpent}
                  onChange={(event) => {
                    setTimeLogForm((current) => ({
                      ...current,
                      minutesSpent: event.target.value
                    }));
                  }}
                />
              </label>
              <label className="space-y-2 text-sm font-medium md:col-span-2">
                <FormLabel>Notes</FormLabel>
                <textarea
                  className="input-field min-h-28"
                  value={timeLogForm.notes}
                  onChange={(event) => {
                    setTimeLogForm((current) => ({ ...current, notes: event.target.value }));
                  }}
                  maxLength={2000}
                />
                <p className="text-right text-xs text-slate-500">{2000 - timeLogForm.notes.length} characters remaining</p>
              </label>
            </div>
            {taskDetail?.permissions.canUpdateStatus ? <div className="flex flex-wrap gap-3"><button type="button" className="btn-secondary" onClick={() => { setHoldFeedback(null); setHoldReason(''); setHoldModalOpen(true); }} disabled={pending || taskDetail?.status === 'on_hold'}>Pause Task</button>{taskDetail?.status === 'on_hold' ? <button type="button" className="btn-primary" onClick={() => { submitHoldStatus('in_progress'); }} disabled={pending}>Resume Work</button> : null}</div> : null}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeTimeLogModal}
                disabled={pending}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => { submitTimeLog(); }}
                disabled={pending}
              >
                {pending ? 'Saving...' : editingTimeLogId ? 'Save Changes' : 'Log Time'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {taskDetailOpen && taskDetailPending && !taskDetail ? (
        <Drawer title="Loading task" description="Loading task details and work history." pending={false} onClose={() => { taskRequestRef.current += 1; setTaskDetailPending(false); setTaskDetailOpen(false); }}>
          <div className="flex items-center justify-center py-16" role="status"><span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" aria-hidden="true" /><span className="ml-3 text-sm text-slate-500">Loading task details…</span></div>
        </Drawer>
      ) : null}

      {taskDetailOpen && taskDetail ? (
        <Drawer
          title={taskDetail.title}
          description={`${taskDetail.category?.name ?? 'No activity'} • ${taskDetail.assignee.displayName}`}
          pending={pending}
          onClose={() => {
            taskRequestRef.current += 1;
            setTaskDetailPending(false);
            setTaskDetailOpen(false);
            setTaskDetail(null);
          }}
        >
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Current Assignee</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.assignee.displayName}
                </p>
                {taskDetail.wasReassigned && taskDetail.timeLogs.some(
                  (entry) => entry.employee.id !== taskDetail.assignee.employeeId
                ) ? (
                  <p className="mt-2 text-xs font-medium text-amber-700">
                    Reassigned task — historical time remains with the original logger.
                  </p>
                ) : null}
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Status</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {labelize(taskDetail.status)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Priority</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {labelize(taskDetail.priority)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Due Date</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {formatDate(taskDetail.dueDate)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Total Time Logged · All Employees</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {formatMinutes(taskDetail.totalTimeLoggedMinutes)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Worked On Date</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {workedOnDateLabel(taskDetail)}
                </p>
              </div>
            </div>

            <div>
              <p className="section-label">Description</p>
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                {taskDetail.description || 'No description'}
              </p>
            </div>

            <div>
              <div className="flex items-center gap-3">
                <p className="section-label">Time Log History</p>
                <span className="text-xs font-semibold text-slate-600">
                  Total: {formatMinutes(taskDetail.timeLogs.reduce((total, entry) => total + entry.minutesSpent, 0))}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {taskDetail.timeLogs.length === 0 ? (
                  <p className="text-sm text-[color:var(--text-muted)]">No time logs yet.</p>
                ) : (
                  taskDetail.timeLogs.map((entry) => (
                    <article key={entry.id} className="max-h-40 overflow-hidden rounded-2xl border bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{formatMinutes(entry.minutesSpent)}</p>
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            Logged on {formatDateTimeValue(entry.logDate, dateDisplaySettings)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className="btn-secondary !px-3 !py-2" onClick={() => setViewingTimeLog(entry)} disabled={pending}>View</button>
                          {entry.permissions?.canEdit || entry.permissions?.canDelete ? (
                          <div className="flex flex-wrap gap-2">
                            {entry.permissions?.canEdit ? (
                              <button
                                type="button"
                                className="btn-secondary !px-3 !py-2"
                                onClick={() => {
                                  openTimeLogModal(taskDetail, entry);
                                }}
                                disabled={pending}
                              >
                                Edit
                              </button>
                            ) : null}
                            {entry.permissions?.canDelete ? (
                              <button
                                type="button"
                                className="btn-secondary !px-3 !py-2"
                                onClick={() => {
                                  setDeleteTimeLogTarget({ taskId: taskDetail.id, timeLogId: entry.id });
                                }}
                                disabled={pending}
                              >
                                Delete
                              </button>
                            ) : null}
                          </div>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-2 max-h-16 overflow-hidden pr-1 text-sm text-[color:var(--text-muted)]">
                        {entry.employee.displayName} • {entry.notes || 'No notes'}
                      </p>
                    </article>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="section-label">Activity</p>
              <div className="mt-4 space-y-3">
                {taskDetail.activity.length === 0 ? (
                  <p className="text-sm text-[color:var(--text-muted)]">No activity yet.</p>
                ) : (
                  taskDetail.activity.map((entry) => (
                    <article key={entry.id} className="rounded-2xl border bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-semibold text-slate-900">{entry.metadata.taskTypeChanged === true && typeof entry.metadata.previousTaskType === 'string' && typeof entry.metadata.newTaskType === 'string' ? `Changed Task Type: ${labelize(entry.metadata.previousTaskType)} and Added to ${labelize(entry.metadata.newTaskType)}` : labelize(entry.eventType.replace('work_', ''))}</p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {formatDateTimeValue(entry.createdAt, dateDisplaySettings)}
                        </p>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {entry.actor.displayName}
                      </p>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        </Drawer>
      ) : null}
      {viewingTimeLog ? (
        <Modal
          title="Time log details"
          description="Full details for this work-log entry."
          pending={pending}
          onClose={() => setViewingTimeLog(null)}
        >
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><p className="section-label">Work date</p><p className="mt-1 font-semibold text-slate-900">{formatDateTimeValue(viewingTimeLog.logDate, dateDisplaySettings)}</p></div>
              <div><p className="section-label">Time spent</p><p className="mt-1 font-semibold text-slate-900">{formatMinutes(viewingTimeLog.minutesSpent)}</p></div>
              <div><p className="section-label">Employee</p><p className="mt-1 font-semibold text-slate-900">{viewingTimeLog.employee.displayName}</p></div>
              <div><p className="section-label">Created</p><p className="mt-1 font-semibold text-slate-900">{formatDateTimeValue(viewingTimeLog.createdAt, dateDisplaySettings)}</p></div>
            </div>
            <div>
              <p className="section-label">Description</p>
              <div className="mt-1 max-h-40 overflow-y-auto pr-2 whitespace-pre-wrap break-words text-slate-700 modal-scrollbar">
                {viewingTimeLog.notes || 'No description added.'}
              </div>
            </div>
            <div><p className="section-label">Last updated</p><p className="mt-1 text-slate-700">{formatDateTimeValue(viewingTimeLog.updatedAt, dateDisplaySettings)}</p></div>
            <div className="flex justify-end"><button type="button" className="btn-secondary" onClick={() => setViewingTimeLog(null)}>Close</button></div>
          </div>
        </Modal>
      ) : null}
      <ConfirmModal
        open={Boolean(deleteTimeLogTarget)}
        title="Delete work log entry?"
        message="This work log entry will be permanently removed."
        confirmLabel="Delete work log"
        confirmButtonClassName="btn-secondary text-rose-700"
        pending={pending}
        onCancel={() => {
          setDeleteTimeLogTarget(null);
        }}
        onConfirm={() => {
          const target = deleteTimeLogTarget;
          setDeleteTimeLogTarget(null);
          if (target) {
            void deleteTimeLog(target.taskId, target.timeLogId);
          }
        }}
      />
    </div>
  );
}

