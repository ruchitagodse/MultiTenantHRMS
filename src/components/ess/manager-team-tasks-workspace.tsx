'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FormLabel,
  PageHeader
} from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { TenantDateFilterInput } from '@/components/shared/tenant-date-filter-input';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import {
  formatDisplayDateTime
} from '@/shared/config/date-display';

type CategorySummary = {
  id: string;
  name: string;
  workspaceProjectId: string | null;
  description: string | null;
  shareWithDirectReports: boolean;
  status: string;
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
  workspaceProjectId: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  taskType: 'normal' | 'bucket';
  bucketStatus: 'finalised' | null;
  originatedFromBucket: boolean;
  dueDate: string | null;
  completedAt: string | null;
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

type TeamWorkspacePayload = {
  currentEmployee: {
    id: string;
    displayName: string;
    email: string;
    isManager: boolean;
    directReportsCount: number;
  };
  categories: CategorySummary[];
  teamTasks: TaskSummary[];
  directReports: AssignableEmployee[];
  assignableEmployees: AssignableEmployee[];
  workspaceProjects: Array<{ id: string; projectCode: string; name: string }>;
};

type ManagerTeamTasksWorkspaceProps = {
  initialData: TeamWorkspacePayload;
};

type FeedbackState = {
  tone: 'success' | 'error';
  message: string;
} | null;

type FeedbackSurface = 'task' | 'status' | 'timeLog' | 'reassign';

const categoryOptionLabel = (
  category: CategorySummary,
  projects: TeamWorkspacePayload['workspaceProjects']
) => {
  const project = projects.find((item) => item.id === category.workspaceProjectId);
  return project ? `${category.name} (${project.name})` : category.name;
};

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

const linkify = (text: string) => {
  if (!text) return text;
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, index) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      let cleanUrl = part;
      let trailing = "";
      if (/[.,;:?]$/.test(part)) {
        cleanUrl = part.slice(0, -1);
        trailing = part.slice(-1);
      }
      return (
        <span key={index}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[color:var(--brand)] hover:underline break-all"
            onClick={(e) => e.stopPropagation()}
          >
            {cleanUrl}
          </a>
          {trailing}
        </span>
      );
    }
    return part;
  });
};

const renderFormattedContent = (text: string | null, fallback?: string, textClassName = 'text-sm') => {
  if (!text) {
    return fallback ? <p className={`${textClassName} text-slate-400 italic`}>{fallback}</p> : null;
  }

  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let currentListItems: React.ReactNode[] = [];

  const pushCurrentList = (keyPrefix: string | number) => {
    if (currentListItems.length > 0) {
      elements.push(
        <ul key={`list-${keyPrefix}`} className="list-disc pl-5 space-y-1 my-1.5">
          {currentListItems}
        </ul>
      );
      currentListItems = [];
    }
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('-') || trimmed.startsWith('*') || trimmed.startsWith('•')) {
      const bulletContent = trimmed.substring(1).trim();
      currentListItems.push(
        <li key={`li-${index}`} className={`${textClassName} leading-relaxed whitespace-pre-wrap`}>
          {linkify(bulletContent)}
        </li>
      );
    } else {
      pushCurrentList(index);
      elements.push(
        <p key={`p-${index}`} className={`${textClassName} leading-relaxed whitespace-pre-wrap min-h-[1em]`}>
          {linkify(line)}
        </p>
      );
    }
  });

  pushCurrentList('final');
  return <div className="space-y-0.5">{elements}</div>;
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

export function ManagerTeamTasksWorkspace({ initialData }: ManagerTeamTasksWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initialData);
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [workDate, setWorkDate] = useState('');
  const [workDateInput, setWorkDateInput] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [dueFromInput, setDueFromInput] = useState('');
  const [dueToInput, setDueToInput] = useState('');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);

  const [editingTask, setEditingTask] = useState<TaskSummary | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);

  const [taskForm, setTaskForm] = useState({
    workspaceProjectId: '',
    categoryId: '',
    title: '',
    description: '',
    assigneeEmployeeId: '',
    dueDate: '',
    priority: 'medium'
  });
  const [statusDraft, setStatusDraft] = useState('pending');
  const [timeLogForm, setTimeLogForm] = useState({
    logDate: new Date().toISOString().slice(0, 10),
    minutesSpent: '60',
    notes: ''
  });
  const [reassignEmployeeId, setReassignEmployeeId] = useState('');
  const [surfaceFeedback, setSurfaceFeedback] = useState<Record<FeedbackSurface, FeedbackState>>({
    task: null,
    status: null,
    timeLog: null,
    reassign: null
  });
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskDetailRequestIdRef = useRef(0);

  const clearSurfaceFeedback = (surface: FeedbackSurface) => {
    setSurfaceFeedback((current) => ({
      ...current,
      [surface]: null
    }));
  };

  const setSurfaceSuccess = (
    surface: FeedbackSurface,
    message: string,
    onComplete: () => void
  ) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }

    setSurfaceFeedback((current) => ({
      ...current,
      [surface]: {
        tone: 'success',
        message
      }
    }));

    closeTimerRef.current = setTimeout(() => {
      clearSurfaceFeedback(surface);
      onComplete();
      closeTimerRef.current = null;
    }, 1400);
  };

  const setSurfaceError = (surface: FeedbackSurface, message: string) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    setSurfaceFeedback((current) => ({
      ...current,
      [surface]: {
        tone: 'error',
        message
      }
    }));
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const loadTeamTasks = async () => {
    setPending(true);
    try {
      const payload = await requestJson<{ tasks: TaskSummary[] }>(
        '/api/ess/work-management/tasks?view=team'
      );
      const bucketPayload = await requestJson<{ tasks: TaskSummary[] }>(
        '/api/ess/work-management/tasks?view=team&taskType=bucket'
      );
      setWorkspace((current) => ({ ...current, teamTasks: [...payload.tasks, ...bucketPayload.tasks] }));
      setPageError(null);
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load team tasks');
    } finally {
      setPending(false);
    }
  };

  const loadTaskDetail = async (taskId: string) => {
    const requestId = taskDetailRequestIdRef.current + 1;
    taskDetailRequestIdRef.current = requestId;
    setSelectedTaskId(taskId);
    setTaskDetail(null);
    setTaskDetailOpen(true);
    setTaskDetailLoading(true);
    setPending(true);
    try {
      const payload = await requestJson<{ task: TaskDetail }>(
        `/api/ess/work-management/tasks/${taskId}`
      );
      if (taskDetailRequestIdRef.current !== requestId) {
        return;
      }
      setTaskDetail(payload.task);
      setPageError(null);
    } catch (loadError) {
      if (taskDetailRequestIdRef.current !== requestId) {
        return;
      }
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load task detail');
    } finally {
      if (taskDetailRequestIdRef.current === requestId) {
        setTaskDetailLoading(false);
        setPending(false);
      }
    }
  };

  useEffect(() => {
    const taskId = new URL(window.location.href).searchParams.get('taskId');
    if (taskId) {
      void loadTaskDetail(taskId);
    }
  }, []);

  const activeTasks = workspace.teamTasks;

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

      if (assigneeFilter && task.assignee.employeeId !== assigneeFilter) {
        return false;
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

      return true;
    });
  }, [activeTasks, assigneeFilter, categoryFilter, dueFrom, dueTo, projectFilter, search, statusFilter, workDate]);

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

  const taskStats = useMemo(() => {
    const filteredAssignees = new Set(filteredTasks.map((task) => task.assignee.employeeId));

    return {
      teamOpen: filteredTasks.filter((task) => task.status !== 'completed').length,
      teamCompleted: filteredTasks.filter((task) => task.status === 'completed').length,
      reports: filteredAssignees.size,
      filteredTimeLoggedMinutes: filteredTasks.reduce(
        (total, task) => total + task.totalTimeLoggedMinutes,
        0
      )
    };
  }, [filteredTasks]);

  const resetTaskForm = () => {
    setEditingTask(null);
    setTaskForm({
      workspaceProjectId: workspace.workspaceProjects[0]?.id ?? '',
      categoryId: workspace.categories.find((category) => category.permissions.canCreateTask)?.id ?? '',
      title: '',
      description: '',
      assigneeEmployeeId: workspace.directReports[0]?.id ?? '',
      dueDate: '',
      priority: 'medium'
    });
  };

  const openTaskModal = (task?: TaskSummary) => {
    clearSurfaceFeedback('task');
    if (task) {
      setEditingTask(task);
      setTaskForm({
        workspaceProjectId: task.workspaceProjectId ?? '',
        categoryId: task.category?.id ?? '',
        title: task.title,
        description: task.description ?? '',
        assigneeEmployeeId: task.assignee.employeeId,
        dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '',
        priority: task.priority
      });
    } else {
      resetTaskForm();
    }
    setTaskModalOpen(true);
  };

  const submitTask = async () => {
    setPending(true);
    clearSurfaceFeedback('task');
    try {
      if (!taskForm.dueDate) {
        throw new Error('Due date is required.');
      }
      if (!editingTask && (!taskForm.workspaceProjectId || !taskForm.categoryId || !taskForm.assigneeEmployeeId || !taskForm.title.trim())) {
        throw new Error('Project, category, assignee, task title, and due date are required.');
      }

      if (editingTask) {
        await requestJson(`/api/ess/work-management/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify(taskForm)
        });
        await loadTeamTasks();
        if (selectedTaskId === editingTask.id) {
          await loadTaskDetail(editingTask.id);
        }
        setSurfaceSuccess('task', 'Task updated.', () => {
          setTaskModalOpen(false);
          resetTaskForm();
        });
      } else {
        await requestJson('/api/ess/work-management/tasks', {
          method: 'POST',
          body: JSON.stringify(taskForm)
        });
        await loadTeamTasks();
        setSurfaceSuccess('task', 'Task created.', () => {
          setTaskModalOpen(false);
          resetTaskForm();
        });
      }
    } catch (submitError) {
      setSurfaceError('task', submitError instanceof Error ? submitError.message : 'Unable to save task');
    } finally {
      setPending(false);
    }
  };

  const archiveTask = async (task: TaskSummary) => {
    setPending(true);
    setPageError(null);
    try {
      await requestJson(`/api/ess/work-management/tasks/${task.id}`, {
        method: 'DELETE',
        body: JSON.stringify({})
      });
      if (selectedTaskId === task.id) {
        setTaskDetailOpen(false);
        setTaskDetail(null);
        setSelectedTaskId(null);
      }
      await loadTeamTasks();
    } catch (submitError) {
      setPageError(submitError instanceof Error ? submitError.message : 'Unable to archive task');
    } finally {
      setPending(false);
    }
  };

  const openStatusModal = (task: TaskSummary) => {
    setEditingTask(task);
    setStatusDraft(task.status);
    clearSurfaceFeedback('status');
    setStatusModalOpen(true);
  };

  const submitStatus = async () => {
    if (!editingTask) {
      return;
    }

    setPending(true);
    clearSurfaceFeedback('status');
    try {
      await requestJson(
        `/api/ess/work-management/tasks/${editingTask.id}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ status: statusDraft })
        }
      );
      await loadTeamTasks();
      if (selectedTaskId === editingTask.id) {
        await loadTaskDetail(editingTask.id);
      }
      setSurfaceSuccess('status', 'Task status updated.', () => {
        setStatusModalOpen(false);
        setEditingTask(null);
      });
    } catch (submitError) {
      setSurfaceError(
        'status',
        submitError instanceof Error ? submitError.message : 'Unable to update status'
      );
    } finally {
      setPending(false);
    }
  };

  const openTimeLogModal = (
    task: TaskSummary,
    timeLog?: TaskDetail['timeLogs'][number]
  ) => {
    setEditingTask(task);
    setTimeLogForm({
      logDate: timeLog?.logDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
      minutesSpent: String(timeLog?.minutesSpent ?? 60),
      notes: timeLog?.notes ?? ''
    });
    setEditingTimeLogId(timeLog?.id ?? null);
    clearSurfaceFeedback('timeLog');
    setTimeLogModalOpen(true);
  };

  const submitTimeLog = async () => {
    if (!editingTask) {
      return;
    }

    setPending(true);
    clearSurfaceFeedback('timeLog');
    try {
      await requestJson(
        editingTimeLogId
          ? `/api/ess/work-management/tasks/${editingTask.id}/time-logs/${editingTimeLogId}`
          : `/api/ess/work-management/tasks/${editingTask.id}/time-logs`,
        {
        method: editingTimeLogId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          logDate: timeLogForm.logDate,
          minutesSpent: Number(timeLogForm.minutesSpent),
          notes: timeLogForm.notes
        })
      });
      await loadTeamTasks();
      await loadTaskDetail(editingTask.id);
      setSurfaceSuccess('timeLog', editingTimeLogId ? 'Time log updated.' : 'Time logged.', () => {
        setTimeLogModalOpen(false);
        setEditingTask(null);
        setEditingTimeLogId(null);
      });
    } catch (submitError) {
      setSurfaceError(
        'timeLog',
        submitError instanceof Error
          ? submitError.message
          : editingTimeLogId
            ? 'Unable to update time log'
            : 'Unable to log time'
      );
    } finally {
      setPending(false);
    }
  };

  const deleteTimeLog = async (taskId: string, timeLogId: string) => {
    if (!window.confirm('Delete this work log entry?')) {
      return;
    }

    setPending(true);
    clearSurfaceFeedback('timeLog');
    try {
      await requestJson(`/api/ess/work-management/tasks/${taskId}/time-logs/${timeLogId}`, {
        method: 'DELETE'
      });
      await loadTeamTasks();
      await loadTaskDetail(taskId);
      setSurfaceSuccess('timeLog', 'Time log removed.', () => {
        setEditingTimeLogId(null);
      });
    } catch (submitError) {
      setSurfaceError(
        'timeLog',
        submitError instanceof Error ? submitError.message : 'Unable to delete time log'
      );
    } finally {
      setPending(false);
    }
  };

  const openReassignModal = (task: TaskSummary) => {
    setEditingTask(task);
    setReassignEmployeeId(task.assignee.employeeId);
    clearSurfaceFeedback('reassign');
    setReassignModalOpen(true);
  };

  const submitReassign = async () => {
    if (!editingTask) {
      return;
    }

    setPending(true);
    clearSurfaceFeedback('reassign');
    try {
      await requestJson(`/api/ess/work-management/tasks/${editingTask.id}/reassign`, {
        method: 'POST',
        body: JSON.stringify({
          assigneeEmployeeId: reassignEmployeeId
        })
      });
      await loadTeamTasks();
      if (selectedTaskId === editingTask.id) {
        await loadTaskDetail(editingTask.id);
      }
      setSurfaceSuccess('reassign', 'Task reassigned.', () => {
        setReassignModalOpen(false);
        setEditingTask(null);
      });
    } catch (submitError) {
      setSurfaceError(
        'reassign',
        submitError instanceof Error ? submitError.message : 'Unable to reassign task'
      );
    } finally {
      setPending(false);
    }
  };

  const canCreateTask = workspace.categories.some((category) => category.permissions.canCreateTask);

  return (
    <div className="space-y-6">
      <PageHeader
        label="Reporting Manager"
        title="Team Tasks"
        subtitle="Monitor, reassign, and manage work assigned to your direct reports."
        actions={null}
      />

      {pageError ? <div className="status-pill-warning">{pageError}</div> : null}

      <section className="space-y-6">
        <div className="surface-card p-5 md:p-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
              <p className="text-sm font-semibold text-slate-700">Team Open</p>
              <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.teamOpen}</p>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
              <p className="text-sm font-semibold text-slate-700">Team Completed</p>
              <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.teamCompleted}</p>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
              <p className="text-sm font-semibold text-slate-700">Reports</p>
              <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.reports}</p>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
              <p className="text-sm font-semibold text-slate-700">Time Logged</p>
              <p className="mt-4 text-3xl font-bold text-slate-950">
                {formatMinutes(taskStats.filteredTimeLoggedMinutes)}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Task name
              <input className="input-field min-h-14 w-full min-w-0" value={search} onChange={(event) => { setSearch(event.target.value); }} placeholder="Search by task name" />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Report
              <select className="input-field min-h-14 w-full min-w-0" value={assigneeFilter} onChange={(event) => { setAssigneeFilter(event.target.value); }}>
                <option value="">All reports</option>
                {workspace.directReports.map((employee) => <option key={employee.id} value={employee.id}>{employee.displayName}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Project
              <CheckboxDropdown label="Project" placeholder="Select projects" selectedValues={projectFilter} onChange={setProjectFilter} options={workspace.workspaceProjects.map((project) => ({ value: project.id, label: project.name }))} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Category
              <CheckboxDropdown label="Category" placeholder="Select categories" selectedValues={categoryFilter} onChange={setCategoryFilter} options={workspace.categories.filter((category) => projectFilter.length === 0 || (category.workspaceProjectId ? projectFilter.includes(category.workspaceProjectId) : false)).map((category) => ({ value: category.id, label: categoryOptionLabel(category, workspace.workspaceProjects) }))} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Status
              <select className="input-field min-h-14 w-full min-w-0" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); }}>
                <option value="">All statuses</option>
                {['pending', 'in_progress', 'completed', 'on_hold', 'cancelled'].map((status) => <option key={status} value={status}>{labelize(status)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Work date
              <TenantDateFilterInput label="Work date" displayValue={workDateInput} isoValue={workDate} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setWorkDateInput(displayValue); setWorkDate(isoValue); }} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Due from
              <TenantDateFilterInput label="Due from" displayValue={dueFromInput} isoValue={dueFrom} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setDueFromInput(displayValue); setDueFrom(isoValue); }} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Due to
              <TenantDateFilterInput label="Due to" displayValue={dueToInput} isoValue={dueTo} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setDueToInput(displayValue); setDueTo(isoValue); }} />
            </label>
            <div className="grid min-w-0 content-start gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Action</span>
              <button type="button" className="inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-red-500 px-6 text-base font-semibold text-white shadow-sm transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60" onClick={() => { openTaskModal(); }} disabled={pending || !canCreateTask}>
                + Add Task
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4 md:p-5">
            {filteredTasks.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">
                No team tasks matched this view.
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
                          <span className={task.taskType === 'bucket' ? 'status-pill-warning' : 'status-pill-neutral'}>
                            {task.taskType === 'bucket' ? 'Bucket · Finalised' : labelize(task.status)}
                          </span>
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
                            {task.permissions.canReassign || task.taskType === 'bucket' ? (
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
                            {task.permissions.canEdit ? (
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  openTaskModal(task);
                                }}
                              >
                                Edit
                              </button>
                            ) : null}
                            {task.permissions.canUpdateStatus ? (
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  openStatusModal(task);
                                }}
                              >
                                Status
                              </button>
                            ) : null}
                            {task.permissions.canLogTime ? (
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  openTimeLogModal(task);
                                }}
                              >
                                Log Time
                              </button>
                            ) : null}
                            {task.permissions.canArchive ? (
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  void archiveTask(task);
                                }}
                              >
                                Archive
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

      {taskModalOpen ? (
        <Modal
          title={editingTask ? 'Edit task' : 'Add task'}
          description=""
          onClose={() => {
            setTaskModalOpen(false);
            resetTaskForm();
          }}
        >
          <div className="space-y-4">
            {surfaceFeedback.task ? (
              <p
                className={
                  surfaceFeedback.task.tone === 'success' ? 'feedback-success' : 'feedback-error'
                }
                role="alert"
              >
                {surfaceFeedback.task.message}
              </p>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm font-medium">
                <FormLabel required>Project</FormLabel>
                <select
                  className="input-field"
                  value={taskForm.workspaceProjectId}
                  onChange={(event) => {
                    setTaskForm((current) => ({ ...current, workspaceProjectId: event.target.value, categoryId: '' }));
                  }}
                >
                  <option value="">Choose project</option>
                  {workspace.workspaceProjects.map((project) => (
                    <option key={project.id} value={project.id}>{project.projectCode} · {project.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel required>Category</FormLabel>
                <select
                  className="input-field"
                  value={taskForm.categoryId}
                  onChange={(event) => {
                    setTaskForm((current) => ({ ...current, categoryId: event.target.value }));
                  }}
                >
                  <option value="">Choose category</option>
                  {workspace.categories
                    .filter((category) => !taskForm.workspaceProjectId || category.workspaceProjectId === taskForm.workspaceProjectId)
                    .filter((category) => category.permissions.canCreateTask || editingTask?.category?.id === category.id)
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {categoryOptionLabel(category, workspace.workspaceProjects)}
                      </option>
                    ))}
                </select>
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel required>Assignee</FormLabel>
                <select
                  className="input-field"
                  value={taskForm.assigneeEmployeeId}
                  onChange={(event) => {
                    setTaskForm((current) => ({
                      ...current,
                      assigneeEmployeeId: event.target.value
                    }));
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
              <label className="space-y-2 text-sm font-medium md:col-span-2">
                <FormLabel required>Task title</FormLabel>
                <input
                  className="input-field"
                  value={taskForm.title}
                  onChange={(event) => {
                    setTaskForm((current) => ({ ...current, title: event.target.value }));
                  }}
                />
              </label>
              <label className="space-y-2 text-sm font-medium md:col-span-2">
                <FormLabel>Description</FormLabel>
                <textarea
                  className="input-field min-h-28"
                  value={taskForm.description}
                  onChange={(event) => {
                    setTaskForm((current) => ({
                      ...current,
                      description: event.target.value
                    }));
                  }}
                />
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel required>Due date</FormLabel>
                <FormattedDateInput
                  className="input-field"value={taskForm.dueDate}
                  onChange={(event) => {
                    setTaskForm((current) => ({ ...current, dueDate: event.target.value }));
                  }}
                />
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel>Priority</FormLabel>
                <select
                  className="input-field"
                  value={taskForm.priority}
                  onChange={(event) => {
                    setTaskForm((current) => ({ ...current, priority: event.target.value }));
                  }}
                >
                  {['low', 'medium', 'high', 'urgent'].map((priority) => (
                    <option key={priority} value={priority}>
                      {labelize(priority)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end">
              <button type="button" className="btn-primary" onClick={() => { void submitTask(); }} disabled={pending}>
                {pending ? 'Saving...' : editingTask ? 'Save Task' : 'Create Task'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {statusModalOpen ? (
        <Modal
          title="Update status"
          description="Only the task assignee or an authorized manager can update progress status."
          variant="popup"
          showHeaderClose={false}
          onClose={() => {
            setStatusModalOpen(false);
            setEditingTask(null);
          }}
        >
          <div className="space-y-4">
            {surfaceFeedback.status ? (
              <p
                className={
                  surfaceFeedback.status.tone === 'success'
                    ? 'feedback-success'
                    : 'feedback-error'
                }
                role="alert"
              >
                {surfaceFeedback.status.message}
              </p>
            ) : null}
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Status</FormLabel>
              <select
                className="input-field"
                value={statusDraft}
                onChange={(event) => {
                  setStatusDraft(event.target.value);
                }}
              >
                {['pending', 'in_progress', 'completed', 'on_hold', 'cancelled'].map((status) => (
                  <option key={status} value={status}>
                    {labelize(status)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setStatusModalOpen(false);
                  setEditingTask(null);
                }}
                disabled={pending}
              >
                Close
              </button>
              <button type="button" className="btn-primary" onClick={() => { void submitStatus(); }} disabled={pending}>
                {pending ? 'Saving...' : 'Update Status'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {timeLogModalOpen ? (
        <Modal
          title="Log time"
          description="Time can be logged only by the assignee after the task is completed."
          variant="popup"
          showHeaderClose={false}
          onClose={() => {
            setTimeLogModalOpen(false);
            setEditingTask(null);
            setEditingTimeLogId(null);
          }}
        >
          <div className="space-y-4">
            {surfaceFeedback.timeLog ? (
              <p
                className={
                  surfaceFeedback.timeLog.tone === 'success'
                    ? 'feedback-success'
                    : 'feedback-error'
                }
                role="alert"
              >
                {surfaceFeedback.timeLog.message}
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
                onClick={() => {
                  setTimeLogModalOpen(false);
                  setEditingTask(null);
                  setEditingTimeLogId(null);
                }}
                disabled={pending}
              >
                Close
              </button>
              <button type="button" className="btn-primary" onClick={() => { void submitTimeLog(); }} disabled={pending}>
                {pending ? 'Saving...' : editingTimeLogId ? 'Save Changes' : 'Log Time'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {reassignModalOpen ? (
        <Modal
          title="Reassign task"
          description="Only the line manager of the current assignee can reassign to themselves or a current direct report."
          onClose={() => {
            setReassignModalOpen(false);
            setEditingTask(null);
          }}
        >
          <div className="space-y-4">
            {surfaceFeedback.reassign ? (
              <p
                className={
                  surfaceFeedback.reassign.tone === 'success'
                    ? 'feedback-success'
                    : 'feedback-error'
                }
                role="alert"
              >
                {surfaceFeedback.reassign.message}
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

      {taskDetailOpen && taskDetail ? (
        <Modal
          title={taskDetail.title}
          description={taskDetail.category?.name ?? 'No activity'}
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <div className="space-y-6">
            {taskDetail.taskType === 'bucket' ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div>
                  <p className="section-label">Bucket action</p>
                  <p className="mt-1 text-sm text-slate-700">Assign this item or start it as active work.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary" onClick={() => openReassignModal(taskDetail)} disabled={pending}>
                    Assign
                  </button>
                </div>
              </div>
            ) : null}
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
              {taskDetail.taskType !== 'bucket' ? (
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="section-label">Due Date</p>
                  <p className="mt-2 text-base font-semibold text-slate-900">
                    {formatDate(taskDetail.dueDate)}
                  </p>
                </div>
              ) : null}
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
              <div className="mt-3">
                {renderFormattedContent(taskDetail.description, 'No description')}
              </div>
            </div>

            <div>
              <p className="section-label">Time Log History</p>
              <div className="mt-4 space-y-3">
                {taskDetail.timeLogs.length === 0 ? (
                  <p className="text-sm text-[color:var(--text-muted)]">No time logs yet.</p>
                ) : (
                  taskDetail.timeLogs.map((entry) => (
                    <article key={entry.id} className="rounded-2xl border bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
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
                      <div className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {renderFormattedContent(entry.notes, 'No notes')}
                      </div>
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
        </Modal>
      ) : taskDetailOpen && taskDetailLoading ? (
        <Modal
          title="Loading task"
          description="Getting the latest task details."
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <div className="flex min-h-40 items-center justify-center" role="status">
            <p className="text-sm text-slate-600">Loading task details...</p>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
