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
  workspaceProjects: Array<{ id: string; projectCode: string; name: string; workCategories: Array<{ id: string; name: string }> }>;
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
  const [activeView, setActiveView] = useState<'all' | 'category'>('all');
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
          </div>
        </div>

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
