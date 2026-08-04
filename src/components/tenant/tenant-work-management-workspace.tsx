'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FormLabel,
  PageHeader
} from '@/components/ui/workspace-primitives';
import { TenantDateFilterInput } from '@/components/shared/tenant-date-filter-input';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import { DateFilterHelp } from '@/components/shared/date-filter-help';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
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

type TaskSummary = {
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
    logDate: string;
    minutesSpent: number;
  }>;
  totalTimeLoggedMinutes: number;
  workedTodayMinutes: number;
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

type AssignableEmployee = {
  id: string;
  membershipId: string;
  displayName: string;
  email: string;
};

type TenantWorkspacePayload = {
  categories: CategorySummary[];
  tasks: TaskSummary[];
  employees: AssignableEmployee[];
  assignableEmployees: AssignableEmployee[];
  workspaceProjects: Array<{
    id: string;
    projectCode: string;
    name: string;
    members?: Array<{ employeeId: string | null }>;
    workCategories: Array<{ id: string; name: string }>;
  }>;
};

type TenantWorkManagementWorkspaceProps = {
  initialData: TenantWorkspacePayload;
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
};

function Modal({
  title,
  description,
  children,
  onClose,
  panelClassName,
  variant = 'drawer',
  showHeaderClose = true
}: ModalProps) {
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  if (variant === 'popup') {
    return (
      <>
        <button
          type="button"
          className="app-drawer-backdrop"
          aria-label={`Close ${title}`}
          onClick={onClose}
        />
        <div className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6">
          <div
            className={
              panelClassName ??
              'relative z-[81] w-full max-w-lg rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-2xl'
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
                <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose}>
                  Close
                </button>
              ) : null}
            </div>
            <div className="mt-6">{children}</div>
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
        onClick={onClose}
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
            <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose}>
              Close
            </button>
          ) : null}
        </div>
        <div className="mt-6">{children}</div>
      </aside>
    </>
  );
}

export function TenantWorkManagementWorkspace({ initialData }: TenantWorkManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initialData);
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const [activeView, setActiveView] = useState<'all' | 'category' | 'compliance'>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [workDate, setWorkDate] = useState('');
  const [workDateInput, setWorkDateInput] = useState('');
  const [startFrom, setStartFrom] = useState('');
  const [startTo, setStartTo] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');

  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);
  const [reassignTask, setReassignTask] = useState<TaskSummary | null>(null);
  const [timeLogTask, setTimeLogTask] = useState<TaskSummary | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);
  const [reassignEmployeeId, setReassignEmployeeId] = useState('');
  const [timeLogForm, setTimeLogForm] = useState({
    logDate: new Date().toISOString().slice(0, 10),
    minutesSpent: '60',
    notes: ''
  });
  const [reassignFeedback, setReassignFeedback] = useState<FeedbackState>(null);
  const [timeLogFeedback, setTimeLogFeedback] = useState<FeedbackState>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      const payload = await requestJson<TenantWorkspacePayload>(
        '/api/tenant/work-management/workspace'
      );
      setWorkspace(payload);
      setPageError(null);
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load workspace');
    } finally {
      setPending(false);
    }
  };

  const loadTaskDetail = async (taskId: string) => {
    setPending(true);
    try {
      const payload = await requestJson<{ task: TaskDetail }>(
        `/api/tenant/work-management/tasks/${taskId}`
      );
      setTaskDetail(payload.task);
      setSelectedTaskId(taskId);
      setTaskDetailOpen(true);
      setPageError(null);
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load task detail');
    } finally {
      setPending(false);
    }
  };

  useEffect(() => {
    const taskId = new URL(window.location.href).searchParams.get('taskId');
    if (taskId) {
      void loadTaskDetail(taskId);
    }
  }, []);

  const isCategoryView = activeView === 'category';
  const activeTasks = workspace.tasks;

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeTasks.filter((task) => {
      if (query) {
        const haystack = [
          task.title,
          task.category?.name ?? '',
          task.assignedBy.displayName,
          task.assignee.displayName,
          task.priority,
          task.status
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }

      if (assigneeFilter && task.assignee.employeeId !== assigneeFilter) {
        return false;
      }

      if (categoryFilter.length > 0 && (!task.category?.id || !categoryFilter.includes(task.category.id))) {
        return false;
      }

      if (projectFilter.length > 0 && (!task.workspaceProjectId || !projectFilter.includes(task.workspaceProjectId))) {
        return false;
      }

      if (statusFilter && task.status !== statusFilter) {
        return false;
      }

      if (workDate) {
        const workedOnSelectedDate = task.workLogEntries.some(
          (entry) => entry.logDate.slice(0, 10) === workDate
        );
        if (!workedOnSelectedDate) {
          return false;
        }
      }

      if (dueFrom || dueTo) {
        const dueDateKey = task.dueDate ? task.dueDate.slice(0, 10) : null;
        if (!dueDateKey) {
          return false;
        }
        if (dueFrom && dueDateKey < dueFrom) {
          return false;
        }
        if (dueTo && dueDateKey > dueTo) {
          return false;
        }
      }

      if (startFrom || startTo) {
        const startDateKey = task.startDate ? task.startDate.slice(0, 10) : null;
        if (!startDateKey) {
          return false;
        }
        if (startFrom && startDateKey < startFrom) {
          return false;
        }
        if (startTo && startDateKey > startTo) {
          return false;
        }
      }

      return true;
    });
  }, [activeTasks, assigneeFilter, categoryFilter, dueFrom, dueTo, projectFilter, search, startFrom, startTo, statusFilter, workDate]);

  const workedMinutesForSelectedDate = (task: TaskSummary) =>
    task.workLogEntries.reduce(
      (total, entry) =>
        workDate && entry.logDate.slice(0, 10) === workDate ? total + entry.minutesSpent : total,
      0
    );

  const workedOnDateLabel = (task: TaskSummary) => {
    const matchingEntries = workDate
      ? task.workLogEntries.filter((entry) => entry.logDate.slice(0, 10) === workDate)
      : task.workLogEntries;
    const latestEntry = matchingEntries
      .slice()
      .sort((left, right) => right.logDate.localeCompare(left.logDate))[0];
    return latestEntry ? formatDate(latestEntry.logDate) : 'No work date';
  };

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();

    return workspace.categories.filter((category) => {
      if (projectFilter.length > 0 && (!category.workspaceProjectId || !projectFilter.includes(category.workspaceProjectId))) return false;
      if (!query) {
        return true;
      }

      return [category.name, category.description ?? '', category.createdBy.displayName]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [projectFilter, search, workspace.categories]);

  const taskStats = useMemo(() => {
    const filteredAssignees = new Set(filteredTasks.map((task) => task.assignee.employeeId));

    return {
      allOpen: filteredTasks.filter((task) => task.status !== 'completed').length,
      allCompleted: filteredTasks.filter((task) => task.status === 'completed').length,
      employees: filteredAssignees.size,
      filteredTimeLoggedMinutes: filteredTasks.reduce(
        (total, task) => total + task.totalTimeLoggedMinutes,
        0
      ),
      totalCategories: filteredCategories.length
    };
  }, [filteredCategories.length, filteredTasks]);

  const resetView = () => {
    setSearch('');
    setAssigneeFilter('');
    setCategoryFilter([]);
    setProjectFilter([]);
    setStatusFilter('');
    setStartFrom('');
    setStartTo('');
    setDueFrom('');
    setDueTo('');
  };

  const openReassignModal = (task: TaskSummary) => {
    setReassignTask(task);
    setReassignEmployeeId(task.assignee.employeeId);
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
      await requestJson(`/api/tenant/work-management/tasks/${reassignTask.id}/reassign`, {
        method: 'POST',
        body: JSON.stringify({
          assigneeEmployeeId: reassignEmployeeId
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

  const submitTimeLog = async () => {
    if (!timeLogTask) {
      return;
    }

    setPending(true);
    setTimeLogFeedback(null);
    try {
      await requestJson(
        editingTimeLogId
          ? `/api/tenant/work-management/tasks/${timeLogTask.id}/time-logs/${editingTimeLogId}`
          : `/api/tenant/work-management/tasks/${timeLogTask.id}/time-logs`,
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
    if (!window.confirm('Delete this work log entry?')) {
      return;
    }

    setPending(true);
    setTimeLogFeedback(null);
    try {
      await requestJson(`/api/tenant/work-management/tasks/${taskId}/time-logs/${timeLogId}`, {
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

  return (
    <div className="space-y-6">
      <PageHeader
        label="Work Management"
        title="All Employee Tasks"
        subtitle="Oversee every category and task across the organization and reassign work."
        actions={null}
      />

      {pageError ? <div className="status-pill-warning">{pageError}</div> : null}

      <section className="space-y-6">
        <div className="surface-card p-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={
                activeView === 'all'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('all');
                resetView();
              }}
            >
              All Tasks
            </button>
            <button
              type="button"
              className={
                activeView === 'category'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('category');
                resetView();
              }}
            >
              Categories
            </button>
            <button
              type="button"
              className={
                activeView === 'compliance'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('compliance');
                resetView();
              }}
            >
              Team Activity Rings
            </button>
          </div>
        </div>

        {activeView === 'compliance' ? (
          <TeamComplianceView
            workspace={workspace}
            onLoadWorkspace={loadWorkspace}
            isPending={pending}
            onLoadTaskDetail={loadTaskDetail}
          />
        ) : (
          <div className="surface-card p-5 md:p-6">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {isCategoryView ? (
              <>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Total Categories</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.totalCategories}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Shared To Reports</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">
                    {workspace.categories.filter((category) => category.shareWithDirectReports).length}
                  </p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Active</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">
                    {workspace.categories.filter((category) => category.status === 'active').length}
                  </p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Total Employees</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{workspace.employees.length}</p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Open</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.allOpen}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Completed</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.allCompleted}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Employees</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.employees}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Time Logged</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">
                    {formatMinutes(taskStats.filteredTimeLoggedMinutes)}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="mt-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <input
                className="input-field min-h-14 xl:col-span-2"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                placeholder={isCategoryView ? 'Search categories' : 'Search tasks'}
              />
              <select
                className="input-field min-h-14"
                value={assigneeFilter}
                onChange={(event) => {
                  setAssigneeFilter(event.target.value);
                }}
                disabled={isCategoryView}
              >
                <option value="">All employees</option>
                {workspace.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.displayName}
                  </option>
                ))}
              </select>
              <CheckboxDropdown label="Project" placeholder="Select projects" selectedValues={projectFilter} onChange={setProjectFilter} options={workspace.workspaceProjects.map((project) => ({ value: project.id, label: `${project.projectCode} · ${project.name}` }))} />
              {/* Project options are rendered by the checkbox dropdown. */}
              <select
                className="hidden"
                value={projectFilter[0] ?? ''}
                onChange={() => {}}
              >
                <option value="">All projects</option>
                {workspace.workspaceProjects.map((project) => (
                  <option key={project.id} value={project.id}>{project.projectCode} · {project.name}</option>
                ))}
              </select>
              <CheckboxDropdown label="Category" placeholder="Select categories" selectedValues={categoryFilter} onChange={setCategoryFilter} options={workspace.categories.filter((category) => projectFilter.length === 0 || (category.workspaceProjectId ? projectFilter.includes(category.workspaceProjectId) : false)).map((category) => ({ value: category.id, label: category.name }))} />
              <select
                className="hidden"
                value={categoryFilter[0] ?? ''}
                onChange={() => {}}
              >
                <option value="">All categories</option>
                {workspace.categories.filter((category) => projectFilter.length === 0 || (category.workspaceProjectId ? projectFilter.includes(category.workspaceProjectId) : false)).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <select
                className="input-field min-h-14"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                }}
                disabled={isCategoryView}
              >
                <option value="">{isCategoryView ? 'Category view' : 'All statuses'}</option>
                {['pending', 'in_progress', 'completed', 'on_hold', 'cancelled'].map((status) => (
                  <option key={status} value={status}>
                    {labelize(status)}
                  </option>
                ))}
              </select>
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <span className="flex items-center gap-2">Start date (from) <DateFilterHelp kind="startFrom" /></span>
                <FormattedDateInput
                  className="input-field min-h-14"value={startFrom}
                  max={startTo || undefined}
                  onChange={(event) => {
                    setStartFrom(event.target.value);
                  }}
                  disabled={isCategoryView}
                  aria-label="Start date from"
                  title="Start date from"
                />
              </label>
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <span className="flex items-center gap-2">Start date (to) <DateFilterHelp kind="startTo" /></span>
                <FormattedDateInput
                  className="input-field min-h-14"value={startTo}
                  min={startFrom || undefined}
                  onChange={(event) => {
                    setStartTo(event.target.value);
                  }}
                  disabled={isCategoryView}
                  aria-label="Start date to"
                  title="Start date to"
                />
              </label>
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <span className="flex items-center gap-2">End date (from) <DateFilterHelp kind="endFrom" /></span>
                <FormattedDateInput
                  className="input-field min-h-14"value={dueFrom}
                  max={dueTo || undefined}
                  onChange={(event) => {
                    setDueFrom(event.target.value);
                  }}
                  disabled={isCategoryView}
                  aria-label="End date from"
                  title="End date from"
                />
              </label>
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <span className="flex items-center gap-2">End date (to) <DateFilterHelp kind="endTo" /></span>
                <FormattedDateInput
                  className="input-field min-h-14"value={dueTo}
                  min={dueFrom || undefined}
                  onChange={(event) => {
                    setDueTo(event.target.value);
                  }}
                  disabled={isCategoryView}
                  aria-label="End date to"
                  title="End date to"
                />
              </label>
            </div>
          </div>

          <div className="mt-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4 md:p-5">
            {isCategoryView ? (
              filteredCategories.length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-500">
                  No categories matched this view.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        <th className="px-3 py-3">Category Name</th>
                        <th className="px-3 py-3">Description</th>
                        <th className="px-3 py-3">Created By</th>
                        <th className="px-3 py-3">Visibility</th>
                        <th className="px-3 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCategories.map((category) => (
                        <tr key={category.id}>
                          <td className="px-3 py-4">
                            <p className="font-semibold text-slate-900">{category.name}</p>
                          </td>
                          <td className="px-3 py-4 text-[color:var(--text-muted)]">
                            {category.description || 'No description'}
                          </td>
                          <td className="px-3 py-4">{category.createdBy.displayName}</td>
                          <td className="px-3 py-4">
                            {category.shareWithDirectReports ? (
                              <span className="status-pill-success">Shared to reports</span>
                            ) : (
                              <span className="status-pill-neutral">Private history only</span>
                            )}
                          </td>
                          <td className="px-3 py-4">
                            <span className="status-pill-neutral">{labelize(category.status)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredTasks.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">
                No tasks matched this view.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      <th className="px-3 py-3">Task Name</th>
                      <th className="px-3 py-3">Category</th>
                      <th className="px-3 py-3">Assigned By</th>
                      <th className="px-3 py-3">Due Date</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Priority</th>
                      <th className="px-3 py-3">Time Logged</th>
                      <th className="px-3 py-3">Worked On Date</th>
                      <th className="px-3 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTasks.map((task) => (
                      <tr key={task.id}>
                        <td className="px-3 py-4">
                          <div>
                            <p className="font-semibold text-slate-900">{task.title}</p>
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              {task.assignee.displayName}
                            </p>
                          </div>
                        </td>
                        <td className="px-3 py-4">{task.category?.name ?? 'No activity'}</td>
                        <td className="px-3 py-4">{task.assignedBy.displayName}</td>
                        <td className="px-3 py-4">{formatDate(task.dueDate)}</td>
                        <td className="px-3 py-4">
                          <span className="status-pill-neutral">{labelize(task.status)}</span>
                        </td>
                        <td className="px-3 py-4">
                          <span className={priorityTone(task.priority)}>{labelize(task.priority)}</span>
                        </td>
                        <td className="px-3 py-4">{formatMinutes(task.totalTimeLoggedMinutes)}</td>
                        <td className="px-3 py-4">
                          {workedOnDateLabel(task)}
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => {
                                void loadTaskDetail(task.id);
                              }}
                            >
                              View
                            </button>
                            {task.permissions.canReassign ? (
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  openReassignModal(task);
                                }}
                              >
                                Reassign
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        )}
      </section>

      {reassignModalOpen && reassignTask ? (
        <Modal
          title="Reassign task"
          description="Reassign this task to any active employee."
          onClose={closeReassignModal}
        >
          <div className="space-y-4">
            {reassignFeedback ? (
              <p
                className={
                  reassignFeedback.tone === 'success' ? 'feedback-success' : 'feedback-error'
                }
                role="alert"
              >
                {reassignFeedback.message}
              </p>
            ) : null}
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>New assignee</FormLabel>
              <select
                className="input-field"
                value={reassignEmployeeId}
                onChange={(event) => {
                  setReassignEmployeeId(event.target.value);
                }}
              >
                <option value="">Choose assignee</option>
                {workspace.assignableEmployees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.displayName}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex justify-end">
              <button type="button" className="btn-primary" onClick={() => { void submitReassign(); }} disabled={pending}>
                {pending ? 'Saving...' : 'Reassign Task'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {timeLogModalOpen && timeLogTask ? (
        <Modal
          title={editingTimeLogId ? 'Edit work log' : 'Log time'}
          description="Update the existing work log row instead of adding duplicate time."
          variant="popup"
          showHeaderClose={false}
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
                  className="input-field"value={timeLogForm.logDate}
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
                />
              </label>
            </div>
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
                onClick={() => { void submitTimeLog(); }}
                disabled={pending}
              >
                {pending ? 'Saving...' : editingTimeLogId ? 'Save Changes' : 'Log Time'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {taskDetailOpen && taskDetail ? (
        <Modal
          title={taskDetail.title}
          description={`${taskDetail.category?.name ?? 'No activity'} • ${taskDetail.assignee.displayName}`}
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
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
                <p className="section-label">Time Logged</p>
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
              <p className="section-label">Time Log History</p>
              <div className="mt-4 space-y-3">
                {taskDetail.timeLogs.length === 0 ? (
                  <p className="text-sm text-[color:var(--text-muted)]">No time logs yet.</p>
                ) : (
                  taskDetail.timeLogs.map((entry) => (
                    <article key={entry.id} className="rounded-2xl border bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{formatMinutes(entry.minutesSpent)}</p>
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            Logged on {formatDateTimeValue(entry.logDate, dateDisplaySettings)}
                          </p>
                        </div>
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
                                  void deleteTimeLog(taskDetail.id, entry.id);
                                }}
                                disabled={pending}
                              >
                                Delete
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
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
                        <p className="font-semibold text-slate-900">{labelize(entry.eventType.replace('work_', ''))}</p>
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
        </Modal>
      ) : null}
    </div>
  );
}

const getTaskRibbonStyles = (task: { priority: string; status: string }) => {
  if (task.status === 'completed') {
    return { borderClass: 'border-l-emerald-500', ribbonClass: 'bg-emerald-500 text-white' };
  }
  if (task.status === 'awaiting_review') {
    return { borderClass: 'border-l-indigo-500', ribbonClass: 'bg-indigo-50 text-white' };
  }
  if (task.priority === 'urgent' || task.priority === 'high') {
    return { borderClass: 'border-l-rose-500', ribbonClass: 'bg-rose-500 text-white' };
  }
  if (task.priority === 'medium') {
    return { borderClass: 'border-l-amber-500', ribbonClass: 'bg-amber-500 text-white' };
  }
  return { borderClass: 'border-l-slate-300', ribbonClass: 'bg-slate-300 text-slate-700' };
};

function TeamComplianceView({
  workspace,
  onLoadWorkspace,
  isPending,
  onLoadTaskDetail
}: {
  workspace: TenantWorkspacePayload;
  onLoadWorkspace: () => Promise<void>;
  isPending: boolean;
  onLoadTaskDetail: (taskId: string) => Promise<void>;
}) {
  // 1. Resolve latest log date
  const latestLogDate = useMemo(() => {
    let latest = '';
    for (const task of workspace.tasks) {
      for (const entry of task.workLogEntries) {
        const d = entry.logDate.slice(0, 10);
        if (d > latest) latest = d;
      }
    }
    return latest || new Date().toISOString().slice(0, 10);
  }, [workspace.tasks]);

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedProjects, setSelectedProjects] = useState<string[]>(
    () => workspace.workspaceProjects.map((p) => p.id)
  );
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);

  useEffect(() => {
    if (latestLogDate && !selectedDate) {
      setSelectedDate(latestLogDate);
    }
  }, [latestLogDate, selectedDate]);

  const shiftDate = (offsetDays: number) => {
    if (!selectedDate) return;
    const current = new Date(selectedDate);
    if (Number.isNaN(current.getTime())) return;
    current.setUTCDate(current.getUTCDate() + offsetDays);
    const newDateStr = current.toISOString().slice(0, 10);
    setSelectedDate(newDateStr);
    void onLoadWorkspace();
  };

  const selectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    void onLoadWorkspace();
  };

  const visibleDates = useMemo(() => {
    if (!selectedDate) return [];
    const base = new Date(selectedDate);
    if (Number.isNaN(base.getTime())) return [];
    
    const dates = [];
    for (let i = -2; i <= 2; i++) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() + i);
      dates.push(d.toISOString().slice(0, 10));
    }
    return dates;
  }, [selectedDate]);

  const formatDatePill = (dateStr: string) => {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC'
    }).format(d);
  };

  // Filter employees to only show members of the selected projects
  const filteredEmployees = useMemo(() => {
    const ids = new Set<string>();
    for (const proj of workspace.workspaceProjects) {
      if (selectedProjects.includes(proj.id)) {
        proj.members?.forEach((m) => {
          if (m.employeeId) ids.add(m.employeeId);
        });
      }
    }
    // Fallback to task assignee mapping if no database membership details match
    if (ids.size === 0) {
      for (const task of workspace.tasks) {
        if (task.workspaceProjectId && selectedProjects.includes(task.workspaceProjectId)) {
          ids.add(task.assignee.employeeId);
        }
      }
    }
    return workspace.employees
      .filter((emp) => ids.has(emp.id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [workspace.workspaceProjects, workspace.employees, workspace.tasks, selectedProjects]);

  return (
    <div className="space-y-6">
      {/* Date & Project Filters Card */}
      <div className="surface-card p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Compliance & Activity Rings</h3>
            <p className="text-sm text-slate-500 mt-1">Filter by project and shift date to inspect individual logs and queues.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="min-w-[240px]">
              <CheckboxDropdown
                label="Filter Projects"
                placeholder="Select Projects"
                selectedValues={selectedProjects}
                onChange={setSelectedProjects}
                options={workspace.workspaceProjects.map((project) => ({
                  value: project.id,
                  label: `${project.projectCode} · ${project.name}`
                }))}
              />
            </div>
            
            {/* Carousel Date Picker */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 flex items-center">
                Work Date Carousel {isPending && <span className="text-slate-400 animate-pulse ml-2">(Refreshing...)</span>}
              </span>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-2xl">
                {/* Left Arrow Button */}
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  disabled={isPending}
                  className="p-2 rounded-xl text-slate-600 hover:bg-slate-200 disabled:opacity-50 disabled:hover:bg-transparent transition"
                  aria-label="Previous day"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>

                {/* Date Pills */}
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {visibleDates.map((dateStr) => {
                    const isActive = dateStr === selectedDate;
                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => selectDate(dateStr)}
                        disabled={isPending}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition shrink-0 ${
                          isActive
                            ? 'bg-[color:var(--brand)] text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        }`}
                      >
                        {formatDatePill(dateStr)}
                      </button>
                    );
                  })}
                </div>

                {/* Right Arrow Button */}
                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  disabled={isPending}
                  className="p-2 rounded-xl text-slate-600 hover:bg-slate-200 disabled:opacity-50 disabled:hover:bg-transparent transition"
                  aria-label="Next day"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>

                {/* Fallback Native Date Picker Icon Button */}
                <div className="relative border-l border-slate-200 pl-1.5 ml-1.5 flex items-center justify-center">
                  <input
                    type="date"
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    value={selectedDate}
                    onChange={(e) => selectDate(e.target.value)}
                    disabled={isPending}
                  />
                  <button
                    type="button"
                    className="p-2 rounded-xl text-slate-600 hover:bg-slate-200 transition"
                    aria-label="Choose specific date"
                  >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid of Team Cards */}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {filteredEmployees.map((emp) => {
          // Get today's logs for this employee
          const todayLogs: Array<{ task: TaskSummary; minutes: number }> = [];
          let totalMinutes = 0;
          const projectMinutes: Record<string, number> = {};

          for (const task of workspace.tasks) {
            if (task.assignee.employeeId !== emp.id) continue;
            // Apply project selection filter
            if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) continue;

            const entries = task.workLogEntries.filter(
              (entry) => entry.logDate.slice(0, 10) === selectedDate
            );
            for (const entry of entries) {
              totalMinutes += entry.minutesSpent;
              if (task.workspaceProjectId) {
                projectMinutes[task.workspaceProjectId] = (projectMinutes[task.workspaceProjectId] || 0) + entry.minutesSpent;
              }
              todayLogs.push({ task, minutes: entry.minutesSpent });
            }
          }

          // Calculate Due & Overdue tasks on selectedDate
          let dueCount = 0;
          let overdueCount = 0;

          for (const task of workspace.tasks) {
            if (task.assignee.employeeId !== emp.id) continue;
            if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) continue;

            const isCompleted = task.completedAt && task.completedAt.slice(0, 10) <= selectedDate;

            if (task.dueDate) {
              const dueStr = task.dueDate.slice(0, 10);
              if (dueStr === selectedDate && !isCompleted) {
                dueCount++;
              } else if (dueStr < selectedDate && !isCompleted) {
                overdueCount++;
              }
            }
          }

          // Calculate Pending Reviews (where this employee is the designated reviewer)
          const pendingReviews = workspace.tasks.filter((t) => {
            if (t.workspaceProjectId && !selectedProjects.includes(t.workspaceProjectId)) return false;
            const hasOpenReviewForEmp = t.reviews?.some(
              (r) => r.status === 'open' && r.reviewerEmployeeId === emp.id
            );
            return t.status === 'awaiting_review' && hasOpenReviewForEmp;
          });

          const empTasks = workspace.tasks.filter((t) => {
            if (t.assignee.employeeId !== emp.id) return false;
            if (t.workspaceProjectId && !selectedProjects.includes(t.workspaceProjectId)) return false;

            const hasLogsToday = t.workLogEntries.some(
              (entry) => entry.logDate.slice(0, 10) === selectedDate
            );
            const isCompletedBeforeToday = t.completedAt && t.completedAt.slice(0, 10) < selectedDate;
            const isActiveToday = !isCompletedBeforeToday;

            return hasLogsToday || isActiveToday;
          });

          const totalTasksCount = empTasks.length;
          const completedTasksCount = empTasks.filter(
            (t) => t.completedAt && t.completedAt.slice(0, 10) === selectedDate
          ).length;
          const inProgressTasksCount = empTasks.filter(
            (t) => (!t.completedAt || t.completedAt.slice(0, 10) > selectedDate) && t.status === 'in_progress'
          ).length;
          const pendingTasksCount = empTasks.filter(
            (t) => (!t.completedAt || t.completedAt.slice(0, 10) > selectedDate) && t.status === 'pending'
          ).length;
          const otherTasksCount = totalTasksCount - completedTasksCount - inProgressTasksCount - pendingTasksCount;

          const hours = (totalMinutes / 60).toFixed(1);
          const isCompliant = totalMinutes >= 420; // 7 hours minimum

          // SVG segment calculations
          const radius = 32;
          const circumference = 2 * Math.PI * radius; // 201.06
          let currentOffset = 0;

          // Resolve project details from keys
          const projectsList = workspace.workspaceProjects;

          const segments = Object.entries(projectMinutes).map(([projId, minutes]) => {
            const project = projectsList.find((p) => p.id === projId);
            const percentage = totalMinutes > 0 ? minutes / totalMinutes : 0;
            const targetPercent = Math.min(1, totalMinutes / 420);
            // Length of this segment's stroke in the ring
            const length = percentage * targetPercent * circumference;
            const dashArray = `${length} ${circumference}`;
            const dashOffset = -currentOffset;
            currentOffset += length;

            // Map color palette:
            // Samsung -> Teal (#0b6e69)
            // Paytm -> Orange (#f97316)
            // fallback -> Indigo/Blue/Purple
            const isSamsung = project?.projectCode === 'SSDB';
            const isPaytm = project?.projectCode === 'PUPI';
            const strokeColor = isSamsung ? '#0b6e69' : isPaytm ? '#f97316' : '#4f46e5';

            return {
              projectId: projId,
              projectName: project?.name ?? 'Other Project',
              projectCode: project?.projectCode ?? 'PROJ',
              minutes,
              dashArray,
              dashOffset,
              strokeColor
            };
          });

          const isExpanded = expandedEmployeeId === emp.id;
          const columnCount = pendingReviews.length > 0 ? 3 : 2;

          return (
            <div
              key={emp.id}
              className={`surface-card p-5 transition duration-200 hover:shadow-md ${isExpanded ? 'ring-2 ring-[color:var(--brand)] xl:col-span-3 md:col-span-2' : ''}`}
            >
              <div
                className="flex items-center justify-between gap-4 cursor-pointer"
                onClick={() => setExpandedEmployeeId(isExpanded ? null : emp.id)}
              >
                <div className="flex items-center gap-4">
                  {/* Avatar */}
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] font-semibold text-[color:var(--brand)]">
                    {emp.displayName.split(' ').map((p) => p[0]).join('').slice(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-slate-900 truncate">{emp.displayName}</h4>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{emp.email}</p>
                    
                    {/* Due & Overdue task badges */}
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {todayLogs.length} Logged
                      </span>
                      {dueCount > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                          {dueCount} Due Today
                        </span>
                      )}
                      {overdueCount > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 animate-pulse">
                          {overdueCount} Overdue
                        </span>
                      )}
                      {pendingReviews.length > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 animate-pulse">
                          {pendingReviews.length} To Review
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] font-semibold text-slate-500 mt-3">
                      {isExpanded ? 'Click to collapse details' : 'Click to expand details'}
                    </p>
                  </div>
                </div>

                {/* SVG Activity Ring */}
                <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
                  <svg className="h-full w-full -rotate-90" viewBox="0 0 80 80">
                    {/* Background circle */}
                    <circle
                      cx="40"
                      cy="40"
                      r={radius}
                      fill="none"
                      stroke="#f1f5f9"
                      strokeWidth="6"
                    />
                    {/* Segments */}
                    {segments.map((seg) => (
                      <circle
                        key={seg.projectId}
                        cx="40"
                        cy="40"
                        r={radius}
                        fill="none"
                        stroke={seg.strokeColor}
                        strokeWidth="6"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        strokeLinecap="round"
                      />
                    ))}
                  </svg>
                  {/* Center Text */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[14px] font-bold text-slate-900 leading-none">{hours}h</span>
                    {isCompliant ? (
                      <span className="text-[9px] font-semibold text-emerald-600 mt-0.5 flex items-center gap-0.5">
                        ✓ OK
                      </span>
                    ) : (
                      <span className="text-[9px] font-semibold text-amber-600 mt-0.5">
                        Alert
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Expanded Detail Drawer */}
              {isExpanded && (
                <div className="mt-6 pt-6 border-t border-slate-100">
                  {/* Task Status Summary Line */}
                  {totalTasksCount > 0 && (
                    <div className="mb-6 bg-slate-50 border border-slate-200/50 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 block">Task Backlog Breakdown</span>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                          <span>Total: <strong className="text-slate-800">{totalTasksCount}</strong></span>
                          <span className="text-slate-300">•</span>
                          <span className="text-emerald-600 font-bold">{completedTasksCount} Completed</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-blue-600 font-bold">{inProgressTasksCount} In Progress</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-500 font-bold">{pendingTasksCount} Pending</span>
                          {otherTasksCount > 0 && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span className="text-indigo-600 font-bold">{otherTasksCount} Under Review/Hold</span>
                            </>
                          )}
                        </div>
                      </div>
                      {/* Visual Segmented Progress Bar */}
                      <div className="flex-1 max-w-[200px] sm:max-w-xs h-2 rounded-full overflow-hidden flex bg-slate-200">
                        {completedTasksCount > 0 && (
                          <div
                            style={{ width: `${(completedTasksCount / totalTasksCount) * 100}%` }}
                            className="bg-emerald-500 h-full"
                            title={`${completedTasksCount} Completed`}
                          />
                        )}
                        {inProgressTasksCount > 0 && (
                          <div
                            style={{ width: `${(inProgressTasksCount / totalTasksCount) * 100}%` }}
                            className="bg-blue-500 h-full"
                            title={`${inProgressTasksCount} In Progress`}
                          />
                        )}
                        {pendingTasksCount > 0 && (
                          <div
                            style={{ width: `${(pendingTasksCount / totalTasksCount) * 100}%` }}
                            className="bg-slate-400 h-full"
                            title={`${pendingTasksCount} Pending`}
                          />
                        )}
                        {otherTasksCount > 0 && (
                          <div
                            style={{ width: `${(otherTasksCount / totalTasksCount) * 100}%` }}
                            className="bg-indigo-500 h-full"
                            title={`${otherTasksCount} Other`}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Columns Grid */}
                  <div className={`grid gap-6 md:grid-cols-${columnCount}`}>
                    {/* Section 1: Active Now */}
                    <div className="border-r border-slate-100 pr-6 last:border-none last:pr-0">
                      <h5 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 mb-4 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        Active Now (Logs Today)
                      </h5>
                      {todayLogs.length === 0 ? (
                        <p className="text-sm text-slate-400 italic">No tasks logged on this date.</p>
                      ) : (
                        <div className="space-y-4 max-h-[540px] overflow-y-auto pr-2">
                          {todayLogs.map(({ task, minutes }) => {
                            const project = projectsList.find((p) => p.id === task.workspaceProjectId);
                            const isSamsung = project?.projectCode === 'SSDB';
                            const isPaytm = project?.projectCode === 'PUPI';
                            const projBadgeStyle = isSamsung
                              ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand)]'
                              : isPaytm
                                ? 'bg-orange-50 text-orange-700'
                                : 'bg-indigo-50 text-indigo-700';

                            const estimatedHours = task.estimatedMinutes ? (task.estimatedMinutes / 60).toFixed(1) : null;
                            const loggedHours = (minutes / 60).toFixed(1);
                            const ribbonStyles = getTaskRibbonStyles(task);

                            return (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() => void onLoadTaskDetail(task.id)}
                                className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col gap-2 shadow-sm relative overflow-hidden bg-white hover:bg-slate-50 border-[color:var(--border)] border-l-4 ${ribbonStyles.borderClass}`}
                              >
                                {/* Diagonal Ribbon for Priority */}
                                <div className="absolute top-0 right-0 h-16 w-16 overflow-hidden pointer-events-none">
                                  <div className={`absolute transform rotate-45 text-[7px] font-bold uppercase text-center py-0.5 w-[80px] -right-[24px] top-[10px] shadow-sm ${ribbonStyles.ribbonClass}`}>
                                    {task.priority}
                                  </div>
                                </div>

                                <div className="pr-12 w-full">
                                  <div className="flex flex-wrap gap-1.5 items-center">
                                    <span className={`inline-block max-w-[50%] truncate rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${projBadgeStyle}`} title={project ? `${project.projectCode} · ${project.name}` : 'PROJ'}>
                                      {project ? `${project.projectCode} · ${project.name}` : 'PROJ'}
                                    </span>
                                    {task.status === 'pending' && (
                                      <span className="inline-block rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                        Pending
                                      </span>
                                    )}
                                    {task.status === 'in_progress' && (
                                      <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                        In Progress
                                      </span>
                                    )}
                                    {task.status === 'on_hold' && (
                                      <span className="inline-block rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                        On Hold
                                      </span>
                                    )}
                                    {task.status === 'awaiting_review' && (
                                      <span className="inline-block rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                        Sent for review
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-semibold text-slate-800 text-sm mt-1 leading-snug line-clamp-2">{task.title}</p>
                                  <p className="text-xs text-slate-500 mt-2">
                                    ⏱ Logged Today: <strong className="text-slate-800">{loggedHours}h</strong>
                                    {estimatedHours && ` / Est: ${estimatedHours}h`}
                                  </p>
                                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2.5 text-[10px] font-medium text-slate-500 border-t border-slate-100 pt-2">
                                    <span>Start: {task.startDate ? formatDate(task.startDate) : '—'}</span>
                                    <span>End: {task.dueDate ? formatDate(task.dueDate) : '—'}</span>
                                    <span>Completed: {task.completedAt ? formatDate(task.completedAt) : '—'}</span>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Section 2: In Progress */}
                    <div className="border-r border-slate-100 pr-6 last:border-none last:pr-0">
                      <h5 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 mb-4 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-blue-500" />
                        Assigned Tasks (Uncompleted)
                      </h5>
                      {(() => {
                        const inProgressTasks = workspace.tasks.filter((t) => {
                          if (t.assignee.employeeId !== emp.id) return false;
                          if (t.workspaceProjectId && !selectedProjects.includes(t.workspaceProjectId)) return false;
                          const isCompleted = t.completedAt && t.completedAt.slice(0, 10) <= selectedDate;
                          const inTodayLogs = todayLogs.some((l) => l.task.id === t.id);
                          return !isCompleted && !inTodayLogs;
                        });

                        if (inProgressTasks.length === 0) {
                          return <p className="text-sm text-slate-400 italic">No assigned uncompleted tasks.</p>;
                        }

                        return (
                          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-2">
                            {inProgressTasks.map((task) => {
                              const project = projectsList.find((p) => p.id === task.workspaceProjectId);
                              const isSamsung = project?.projectCode === 'SSDB';
                              const isPaytm = project?.projectCode === 'PUPI';
                              const projBadgeStyle = isSamsung
                                ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand)]'
                                : isPaytm
                                  ? 'bg-orange-50 text-orange-700'
                                  : 'bg-indigo-50 text-indigo-700';

                              const isOverrun = task.estimatedMinutes && task.totalTimeLoggedMinutes > task.estimatedMinutes;
                              const loggedHours = (task.totalTimeLoggedMinutes / 60).toFixed(1);
                              const estHours = task.estimatedMinutes ? (task.estimatedMinutes / 60).toFixed(1) : null;
                              const ribbonStyles = getTaskRibbonStyles(task);

                              return (
                                <button
                                  key={task.id}
                                  type="button"
                                  onClick={() => void onLoadTaskDetail(task.id)}
                                  className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col gap-2 shadow-sm relative overflow-hidden bg-white hover:bg-slate-50 border-[color:var(--border)] border-l-4 ${ribbonStyles.borderClass}`}
                                >
                                  {/* Diagonal Ribbon for Priority */}
                                  <div className="absolute top-0 right-0 h-16 w-16 overflow-hidden pointer-events-none">
                                    <div className={`absolute transform rotate-45 text-[7px] font-bold uppercase text-center py-0.5 w-[80px] -right-[24px] top-[10px] shadow-sm ${ribbonStyles.ribbonClass}`}>
                                      {task.priority}
                                    </div>
                                  </div>

                                  <div className="pr-12 w-full">
                                    <div className="flex flex-wrap gap-1.5 items-center">
                                      <span className={`inline-block max-w-[50%] truncate rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${projBadgeStyle}`} title={project ? `${project.projectCode} · ${project.name}` : 'PROJ'}>
                                        {project ? `${project.projectCode} · ${project.name}` : 'PROJ'}
                                      </span>
                                      {task.status === 'pending' && (
                                        <span className="inline-block rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                          Pending
                                        </span>
                                      )}
                                      {task.status === 'in_progress' && (
                                        <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                          In Progress
                                        </span>
                                      )}
                                      {task.status === 'on_hold' && (
                                        <span className="inline-block rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                          On Hold
                                        </span>
                                      )}
                                      {task.status === 'awaiting_review' && (
                                        <span className="inline-block rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
                                          Sent for review
                                        </span>
                                      )}
                                    </div>
                                    <p className="font-semibold text-slate-800 text-sm mt-1 leading-snug line-clamp-2">{task.title}</p>
                                    <p className="text-xs text-slate-500 mt-2">
                                      ⏱ Total Spent: <strong className="text-slate-800">{loggedHours}h</strong>
                                      {estHours && ` / Est: ${estHours}h`}
                                    </p>
                                    {isOverrun && (
                                      <span className="inline-block mt-1 text-[9px] font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
                                        Budget Overrun
                                      </span>
                                    )}
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2.5 text-[10px] font-medium text-slate-500 border-t border-slate-100 pt-2">
                                      <span>Start: {task.startDate ? formatDate(task.startDate) : '—'}</span>
                                      <span>End: {task.dueDate ? formatDate(task.dueDate) : '—'}</span>
                                      <span>Completed: {task.completedAt ? formatDate(task.completedAt) : '—'}</span>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Section 3: Pending Reviews */}
                    {pendingReviews.length > 0 && (
                      <div className="border-r border-slate-100 pr-6 last:border-none last:pr-0">
                        <h5 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 mb-4 flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                          Reviews Pending (As Reviewer)
                        </h5>
                        <div className="space-y-3 max-h-[540px] overflow-y-auto pr-2">
                          {pendingReviews.map((task) => {
                            const project = projectsList.find((p) => p.id === task.workspaceProjectId);
                            const isSamsung = project?.projectCode === 'SSDB';
                            const isPaytm = project?.projectCode === 'PUPI';
                            const projBadgeStyle = isSamsung
                              ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand)]'
                              : isPaytm
                                ? 'bg-orange-50 text-orange-700'
                                : 'bg-indigo-50 text-indigo-700';

                            const estHours = task.estimatedMinutes ? (task.estimatedMinutes / 60).toFixed(1) : null;
                            const ribbonStyles = getTaskRibbonStyles(task);

                            return (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() => void onLoadTaskDetail(task.id)}
                                className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col gap-2 shadow-sm relative overflow-hidden bg-white hover:bg-slate-50 border-[color:var(--border)] border-l-4 ${ribbonStyles.borderClass}`}
                              >
                                {/* Diagonal Ribbon for Priority */}
                                <div className="absolute top-0 right-0 h-16 w-16 overflow-hidden pointer-events-none">
                                  <div className={`absolute transform rotate-45 text-[7px] font-bold uppercase text-center py-0.5 w-[80px] -right-[24px] top-[10px] shadow-sm ${ribbonStyles.ribbonClass}`}>
                                    {task.priority}
                                  </div>
                                </div>

                                <div className="pr-12 w-full">
                                  <span className={`inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${projBadgeStyle}`} title={project ? `${project.projectCode} · ${project.name}` : 'PROJ'}>
                                    {project ? `${project.projectCode} · ${project.name}` : 'PROJ'}
                                  </span>
                                  <p className="font-semibold text-slate-800 text-sm mt-1 leading-snug line-clamp-2">{task.title}</p>
                                  <p className="text-xs text-slate-500 mt-2">
                                    ⏱ Total Spent: <strong className="text-slate-800">{(task.totalTimeLoggedMinutes / 60).toFixed(1)}h</strong>
                                    {estHours && ` / Est: ${estHours}h`}
                                  </p>
                                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2.5 text-[10px] font-medium text-slate-500 border-t border-slate-100 pt-2">
                                    <span>Start: {task.startDate ? formatDate(task.startDate) : '—'}</span>
                                    <span>End: {task.dueDate ? formatDate(task.dueDate) : '—'}</span>
                                    <span>Completed: {task.completedAt ? formatDate(task.completedAt) : '—'}</span>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
