'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FormLabel,
  PageHeader
} from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { TenantDateFilterInput } from '@/components/shared/tenant-date-filter-input';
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
  dueDate: string | null;
  completedAt: string | null;
  workspaceProjectId: string | null;
  category: {
    id: string;
    name: string;
  };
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
  reviewerOptions: AssignableEmployee[];
  reviews: Array<{
    id: string;
    cycleNumber: number;
    status: string;
    submissionNote: string | null;
    decisionNote: string | null;
    submittedAt: string;
    resolvedAt: string | null;
    reviewer: { membershipId: string; employeeId: string | null; displayName: string; email: string };
    submittedBy: { membershipId: string; employeeId: string | null; displayName: string; email: string };
    comments: Array<{ id: string; body: string; createdAt: string; updatedAt: string; author: { membershipId: string; employeeId: string | null; displayName: string; email: string } }>;
  }>;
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

type WorkspacePayload = {
  currentEmployee: {
    id: string;
    displayName: string;
    email: string;
    isManager: boolean;
    directReportsCount: number;
  };
  categories: CategorySummary[];
  myTasks: TaskSummary[];
  teamTasks: TaskSummary[];
  pendingReviews: Array<{
    id: string;
    taskId: string;
    title: string;
    priority: string;
    categoryName: string;
    assigneeName: string;
    submittedAt: string;
    submissionNote: string | null;
    hasUnreadConversation: boolean;
  }>;
  reviewInbox: Array<{
    id: string;
    taskId: string;
    title: string;
    priority: string;
    categoryName: string;
    assigneeName: string;
    submittedAt: string;
    resolvedAt: string | null;
    status: string;
    submissionNote: string | null;
    hasUnreadConversation: boolean;
  }>;
  assignableEmployees: AssignableEmployee[];
  workspaceProjects: Array<{ id: string; projectCode: string; name: string; workCategories: Array<{ id: string; name: string }> }>;
};

type WorkManagementWorkspaceProps = {
  initialData: WorkspacePayload;
};

type FeedbackState = {
  tone: 'success' | 'error';
  message: string;
} | null;

type FeedbackSurface = 'category' | 'task' | 'status' | 'timeLog' | 'reassign';

const PRIORITY_QUEUE_LIMIT = 5;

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

const formatDate = (
  value: string | null,
) => {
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

export function WorkManagementWorkspace({ initialData }: WorkManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initialData);
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const [activeView, setActiveView] = useState<'my' | 'review' | 'category'>('my');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [workDate, setWorkDate] = useState('');
  const [workDateInput, setWorkDateInput] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [dueFromInput, setDueFromInput] = useState('');
  const [dueToInput, setDueToInput] = useState('');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);

  const [editingCategory, setEditingCategory] = useState<CategorySummary | null>(null);
  const [editingTask, setEditingTask] = useState<TaskSummary | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);

  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    shareWithDirectReports: false
  });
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
  const [reviewerEmployeeId, setReviewerEmployeeId] = useState('');
  const [reviewSubmissionNote, setReviewSubmissionNote] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [surfaceFeedback, setSurfaceFeedback] = useState<Record<FeedbackSurface, FeedbackState>>({
    category: null,
    task: null,
    status: null,
    timeLog: null,
    reassign: null
  });
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskDetailRequestIdRef = useRef(0);
  const priorityQueue = workspace.pendingReviews.slice(0, PRIORITY_QUEUE_LIMIT);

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

  const loadWorkspace = async () => {
    setPending(true);
    try {
      const payload = await requestJson<WorkspacePayload>('/api/ess/work-management/workspace');
      setWorkspace(payload);
      setPageError(null);
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load workspace');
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

  const isCategoryView = activeView === 'category';
  const isReviewView = activeView === 'review';
  const activeTasks = workspace.myTasks;

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeTasks.filter((task) => {
      if (query) {
        const haystack = [
          task.title,
          task.category.name,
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

      if (categoryFilter && task.category.id !== categoryFilter) {
        return false;
      }

      if (projectFilter && task.workspaceProjectId !== projectFilter) {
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

      return true;
    });
  }, [activeTasks, categoryFilter, dueFrom, dueTo, projectFilter, search, statusFilter, workDate]);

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
      if (projectFilter && category.workspaceProjectId !== projectFilter) return false;
      if (!query) {
        return true;
      }

      return [category.name, category.description ?? '', category.createdBy.displayName]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [projectFilter, search, workspace.categories]);

  const selectedProjectCategories = useMemo(() => {
    if (!taskForm.workspaceProjectId) return [];
    const project = workspace.workspaceProjects.find((item) => item.id === taskForm.workspaceProjectId);
    if (!project) return [];
    const linked = project.workCategories
      .map((option) => workspace.categories.find((category) => category.id === option.id))
      .filter((category): category is CategorySummary => Boolean(category));
    return linked;
  }, [taskForm.workspaceProjectId, workspace.categories, workspace.workspaceProjects]);

  const taskStats = useMemo(() => {
    const filteredTaskCategories = new Set(filteredTasks.map((task) => task.category.id));

    return {
      myOpen: filteredTasks.filter((task) => task.status !== 'completed').length,
      myCompleted: filteredTasks.filter((task) => task.status === 'completed').length,
      filteredCategoryCount: filteredTaskCategories.size,
      filteredTimeLoggedMinutes: filteredTasks.reduce(
        (total, task) => total + task.totalTimeLoggedMinutes,
        0
      ),
      totalCategories: filteredCategories.length
    };
  }, [filteredCategories.length, filteredTasks]);

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: '',
      description: '',
      shareWithDirectReports: workspace.currentEmployee.directReportsCount > 0
    });
  };

  const resetTaskForm = () => {
    setEditingTask(null);
    setTaskForm({
      workspaceProjectId: workspace.workspaceProjects[0]?.id ?? '',
      categoryId: workspace.workspaceProjects[0]?.workCategories[0]?.id ?? '',
      title: '',
      description: '',
      assigneeEmployeeId: workspace.assignableEmployees[0]?.id ?? '',
      dueDate: '',
      priority: 'medium'
    });
  };

  const openCategoryModal = (category?: CategorySummary) => {
    clearSurfaceFeedback('category');
    if (category) {
      setEditingCategory(category);
      setCategoryForm({
        name: category.name,
        description: category.description ?? '',
        shareWithDirectReports: category.shareWithDirectReports
      });
    } else {
      resetCategoryForm();
    }
    setCategoryModalOpen(true);
  };

  const openTaskModal = (task?: TaskSummary) => {
    clearSurfaceFeedback('task');
    if (task) {
      setEditingTask(task);
      setTaskForm({
        workspaceProjectId: task.workspaceProjectId ?? '',
        categoryId: task.category.id,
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

  const submitCategory = async () => {
    setPending(true);
    clearSurfaceFeedback('category');
    try {
      if (editingCategory) {
        await requestJson(`/api/ess/work-management/categories/${editingCategory.id}`, {
          method: 'PATCH',
          body: JSON.stringify(categoryForm)
        });
        await loadWorkspace();
        setSurfaceSuccess('category', 'Category updated.', () => {
          setCategoryModalOpen(false);
          resetCategoryForm();
        });
      } else {
        await requestJson('/api/ess/work-management/categories', {
          method: 'POST',
          body: JSON.stringify(categoryForm)
        });
        await loadWorkspace();
        setSurfaceSuccess('category', 'Category created.', () => {
          setCategoryModalOpen(false);
          resetCategoryForm();
        });
      }
    } catch (submitError) {
      setSurfaceError(
        'category',
        submitError instanceof Error ? submitError.message : 'Unable to save category'
      );
    } finally {
      setPending(false);
    }
  };

  const submitTask = async () => {
    setPending(true);
    clearSurfaceFeedback('task');
    try {
      if (editingTask) {
        await requestJson(`/api/ess/work-management/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify(taskForm)
        });
        await loadWorkspace();
        setSurfaceSuccess('task', 'Task updated.', () => {
          setTaskModalOpen(false);
          resetTaskForm();
        });
      } else {
        await requestJson('/api/ess/work-management/tasks', {
          method: 'POST',
          body: JSON.stringify(taskForm)
        });
        await loadWorkspace();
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

  const archiveCategory = async (category: CategorySummary) => {
    setPending(true);
    setPageError(null);
    try {
      await requestJson(`/api/ess/work-management/categories/${category.id}`, {
        method: 'DELETE',
        body: JSON.stringify({})
      });
      await loadWorkspace();
    } catch (submitError) {
      setPageError(submitError instanceof Error ? submitError.message : 'Unable to archive category');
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
      await loadWorkspace();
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
      await requestJson(`/api/ess/work-management/tasks/${editingTask.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: statusDraft
        })
      });
      await loadWorkspace();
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
      await loadWorkspace();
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
      await loadWorkspace();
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
      await loadWorkspace();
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

  const submitForReview = async () => {
    if (!taskDetail || !reviewerEmployeeId) return;
    setPending(true);
    try {
      await requestJson(`/api/ess/work-management/tasks/${taskDetail.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ reviewerEmployeeId, submissionNote: reviewSubmissionNote })
      });
      setReviewerEmployeeId('');
      setReviewSubmissionNote('');
      await Promise.all([loadTaskDetail(taskDetail.id), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to send task for review');
    } finally {
      setPending(false);
    }
  };

  const postReviewComment = async (reviewId: string) => {
    if (!taskDetail || !reviewComment.trim()) return;
    setPending(true);
    try {
      await requestJson(`/api/ess/work-management/tasks/${taskDetail.id}/${reviewId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: reviewComment })
      });
      setReviewComment('');
      await Promise.all([loadTaskDetail(taskDetail.id), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to post review comment');
    } finally {
      setPending(false);
    }
  };

  const decideReview = async (reviewId: string, action: 'approve' | 'request-changes') => {
    if (!taskDetail) return;
    setPending(true);
    try {
      await requestJson(`/api/ess/work-management/tasks/${taskDetail.id}/${reviewId}/${action}`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      await Promise.all([loadTaskDetail(taskDetail.id), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to update review');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Work Management"
        title=""
        subtitle=""
        actions={null}
      />

      {pageError ? <div className="status-pill-warning">{pageError}</div> : null}

      {priorityQueue.length > 0 ? (
        <section className="surface-card border-2 border-amber-300 p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="section-label">Priority queue</p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">Needs your review ({priorityQueue.length})</h2>
            </div>
          </div>
          <div className="mt-4 grid gap-3">
            {priorityQueue.map((review) => (
              <button key={review.id} type="button" className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left" onClick={() => { void loadTaskDetail(review.taskId); }}>
                <span>
                  <span className="block font-semibold text-slate-900">Review: {review.title}</span>
                  <span className="mt-1 block text-xs text-slate-600">{review.categoryName} · {review.assigneeName} · submitted {formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</span>
                </span>
                <span className="flex items-center gap-2">
                  {review.hasUnreadConversation ? <span className="status-pill-brand">New comment</span> : null}
                  <span className={priorityTone(review.priority)}>{labelize(review.priority)}</span>
                </span>
              </button>
            ))}
          </div>
          {workspace.pendingReviews.length > PRIORITY_QUEUE_LIMIT ? <p className="mt-3 text-sm text-slate-600">Showing the first {String(PRIORITY_QUEUE_LIMIT)} reviews. Open the Reviews tab to see all {String(workspace.pendingReviews.length)} pending reviews.</p> : null}
        </section>
      ) : null}

      <section className="space-y-6">
        <div className="surface-card p-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={
                activeView === 'my'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('my');
                setSearch('');
                setCategoryFilter('');
                setStatusFilter('');
                setDueFrom('');
                setDueTo('');
              }}
            >
              My To-Do
            </button>
            <button
              type="button"
              className={
                activeView === 'review'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('review');
                setSearch('');
                setCategoryFilter('');
                setStatusFilter('');
                setDueFrom('');
                setDueTo('');
              }}
            >
              Reviews {workspace.pendingReviews.length ? `(${String(workspace.pendingReviews.length)})` : ''}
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
                setSearch('');
                setCategoryFilter('');
                setStatusFilter('');
                setDueFrom('');
                setDueTo('');
              }}
            >
              Category
            </button>
          </div>
        </div>

        <div className="surface-card p-5 md:p-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {isReviewView ? (
              <>
                <div className="rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Pending Reviews</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{workspace.pendingReviews.length}</p>
                </div>
              </>
            ) : isCategoryView ? (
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
                  <p className="text-sm font-semibold text-slate-700">Editable</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">
                    {workspace.categories.filter((category) => category.permissions.canEdit).length}
                  </p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Visible To Me</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{workspace.categories.length}</p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">My Open</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.myOpen}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">My Completed</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.myCompleted}</p>
                </div>
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                  <p className="text-sm font-semibold text-slate-700">Categories</p>
                  <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.filteredCategoryCount}</p>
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

          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            {isCategoryView ? 'Category name' : isReviewView ? 'Review queue' : 'Task name'}
              <input className="input-field min-h-14 w-full min-w-0" value={search} onChange={(event) => { setSearch(event.target.value); }} placeholder={isCategoryView ? 'Search by category name' : isReviewView ? 'Search reviews' : 'Search by task name'} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Project
              <select className="input-field min-h-14 w-full min-w-0" value={projectFilter} onChange={(event) => { setProjectFilter(event.target.value); setCategoryFilter(''); }}>
                <option value="">All projects</option>
                {workspace.workspaceProjects.map((project) => <option key={project.id} value={project.id}>{project.projectCode} · {project.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Category
              <select className="input-field min-h-14 w-full min-w-0" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); }} disabled={isCategoryView || isReviewView}>
                <option value="">All categories</option>
                {workspace.categories.filter((category) => !projectFilter || category.workspaceProjectId === projectFilter).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Status
              <select className="input-field min-h-14 w-full min-w-0" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); }} disabled={isCategoryView || isReviewView}>
                <option value="">{isCategoryView ? 'Category view' : 'All statuses'}</option>
                {['pending', 'in_progress', 'awaiting_review', 'completed', 'on_hold', 'cancelled'].map((status) => <option key={status} value={status}>{labelize(status)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Work date
              <TenantDateFilterInput label="Work date" displayValue={workDateInput} isoValue={workDate} settings={dateDisplaySettings} dateHint={dateHint} disabled={isCategoryView || isReviewView} onChange={(displayValue, isoValue) => { setWorkDateInput(displayValue); setWorkDate(isoValue); }} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Due from
              <TenantDateFilterInput label="Due from" displayValue={dueFromInput} isoValue={dueFrom} settings={dateDisplaySettings} dateHint={dateHint} disabled={isCategoryView || isReviewView} onChange={(displayValue, isoValue) => { setDueFromInput(displayValue); setDueFrom(isoValue); }} />
            </label>
            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Due to
              <TenantDateFilterInput label="Due to" displayValue={dueToInput} isoValue={dueTo} settings={dateDisplaySettings} dateHint={dateHint} disabled={isCategoryView || isReviewView} onChange={(displayValue, isoValue) => { setDueToInput(displayValue); setDueTo(isoValue); }} />
            </label>
            <div className="grid min-w-0 content-start gap-2 sm:col-span-2 xl:col-span-1">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Action</span>
              <button type="button" className="inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-red-500 px-6 text-base font-semibold text-white shadow-sm transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60" onClick={() => { openTaskModal(); }} disabled={pending || isReviewView || workspace.workspaceProjects.length === 0}>
                + Add Task
              </button>
            </div>
          </div>

          <div className="mt-4">
            {isReviewView ? (
              workspace.reviewInbox.filter((review) => [review.title, review.categoryName, review.assigneeName, review.status].join(' ').toLowerCase().includes(search.trim().toLowerCase())).length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-500">No reviews found.</p>
              ) : (
                <div className="table-shell"><table className="w-full min-w-[950px] text-left text-sm"><thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3">Task</th><th className="px-5 py-3">Assignee</th><th className="px-5 py-3">Submitted</th><th className="px-5 py-3">Review status</th><th className="px-5 py-3">Priority</th><th className="px-5 py-3 text-right">Action</th></tr></thead><tbody>{workspace.reviewInbox.filter((review) => [review.title, review.categoryName, review.assigneeName, review.status].join(' ').toLowerCase().includes(search.trim().toLowerCase())).map((review) => <tr key={review.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><p className="font-semibold text-slate-900">{review.title}</p><p className="mt-1 text-xs text-slate-500">{review.categoryName}</p></td><td className="px-5 py-4">{review.assigneeName}</td><td className="px-5 py-4">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</td><td className="px-5 py-4"><span className={review.status === 'approved' ? 'status-pill-success' : review.status === 'changes_requested' ? 'status-pill-warning' : 'status-pill-brand'}>{labelize(review.status)}</span></td><td className="px-5 py-4"><span className={priorityTone(review.priority)}>{labelize(review.priority)}</span></td><td className="px-5 py-4 text-right"><button type="button" className="btn-primary" onClick={() => { void loadTaskDetail(review.taskId); }}>{review.status === 'open' ? 'Review' : 'View'}</button></td></tr>)}</tbody></table></div>
              )
            ) : isCategoryView ? (
              filteredCategories.length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-500">
                  No categories matched this view.
                </p>
              ) : (
                <div className="table-shell">
                  <table className="w-full min-w-[1000px] text-left text-sm">
                    <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Category name</th>
                        <th className="px-5 py-3 font-semibold">Description</th>
                        <th className="px-5 py-3 font-semibold">Created by</th>
                        <th className="px-5 py-3 font-semibold">Visibility</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCategories.map((category) => (
                        <tr key={category.id} className="border-t border-[color:var(--border)]">
                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-900">{category.name}</p>
                          </td>
                          <td className="max-w-96 px-5 py-4 leading-6 text-[color:var(--text-muted)]">
                            {category.description || 'No description'}
                          </td>
                          <td className="px-5 py-4">{category.createdBy.displayName}</td>
                          <td className="px-5 py-4">
                            {category.shareWithDirectReports ? (
                              <span className="status-pill-success">Shared to reports</span>
                            ) : (
                              <span className="status-pill-neutral">Private history only</span>
                            )}
                          </td>
                          <td className="px-5 py-4">
                            <span className="status-pill-neutral">{labelize(category.status)}</span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              {category.permissions.canEdit ? (
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() => {
                                    openCategoryModal(category);
                                  }}
                                >
                                  Edit
                                </button>
                              ) : null}
                              {category.permissions.canArchive ? (
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() => {
                                    void archiveCategory(category);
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
              )
            ) : filteredTasks.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">
                No tasks matched this view.
              </p>
            ) : (
              <div className="table-shell">
                <table className="w-full min-w-[1200px] text-left text-sm">
                  <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Task name</th>
                      <th className="px-5 py-3 font-semibold">Category</th>
                      <th className="px-5 py-3 font-semibold">Assigned by</th>
                      <th className="px-5 py-3 font-semibold">Due date</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Priority</th>
                      <th className="px-5 py-3 font-semibold">Time logged</th>
                      <th className="px-5 py-3 font-semibold">Worked on date</th>
                      <th className="px-5 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTasks.map((task) => (
                      <tr key={task.id} className="border-t border-[color:var(--border)]">
                        <td className="px-5 py-4">
                          <div>
                            <p className="font-semibold text-slate-900">{task.title}</p>
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              {task.assignee.displayName}
                            </p>
                          </div>
                        </td>
                        <td className="px-5 py-4">{task.category.name}</td>
                        <td className="px-5 py-4">{task.assignedBy.displayName}</td>
                        <td className="whitespace-nowrap px-5 py-4">{formatDate(task.dueDate)}</td>
                        <td className="px-5 py-4">
                          <span className="status-pill-neutral">{labelize(task.status)}</span>
                        </td>
                        <td className="px-5 py-4">
                          <span className={priorityTone(task.priority)}>{labelize(task.priority)}</span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">{formatMinutes(task.totalTimeLoggedMinutes)}</td>
                        <td className="whitespace-nowrap px-5 py-4">
                          {workedOnDateLabel(task)}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              void loadTaskDetail(task.id);
                            }}
                          >
                            View
                          </button>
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
                          {task.permissions.canLogTime && task.status === 'completed' ? (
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

      {categoryModalOpen ? (
        <Modal
          title={editingCategory ? 'Edit category' : 'Add category'}
          description="Categories are shared team workspaces for non-Scrum work."
          onClose={() => {
            setCategoryModalOpen(false);
            resetCategoryForm();
          }}
        >
          <div className="space-y-4">
            {surfaceFeedback.category ? (
              <p
                className={
                  surfaceFeedback.category.tone === 'success'
                    ? 'feedback-success'
                    : 'feedback-error'
                }
                role="alert"
              >
                {surfaceFeedback.category.message}
              </p>
            ) : null}
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Name</FormLabel>
              <input
                className="input-field"
                value={categoryForm.name}
                onChange={(event) => {
                  setCategoryForm((current) => ({ ...current, name: event.target.value }));
                }}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              <FormLabel>Description</FormLabel>
              <textarea
                className="input-field min-h-28"
                value={categoryForm.description}
                onChange={(event) => {
                  setCategoryForm((current) => ({
                    ...current,
                    description: event.target.value
                  }));
                }}
              />
            </label>
            {workspace.currentEmployee.directReportsCount > 0 ? (
              <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <input
                  className="mt-1 h-4 w-4"
                  type="checkbox"
                  checked={categoryForm.shareWithDirectReports}
                  onChange={(event) => {
                    setCategoryForm((current) => ({
                      ...current,
                      shareWithDirectReports: event.target.checked
                    }));
                  }}
                />
                <span className="space-y-1">
                  <span className="block font-medium text-slate-900">
                    Show this category to my direct reports
                  </span>
                  <span className="block text-[color:var(--text-muted)]">
                    If turned off, employees will still see this category only when they already have task history in it.
                  </span>
                </span>
              </label>
            ) : null}
            <div className="flex justify-end">
              <button type="button" className="btn-primary" onClick={() => { void submitCategory(); }} disabled={pending}>
                {pending ? 'Saving...' : editingCategory ? 'Save Category' : 'Create Category'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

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
              <select className="input-field" value={taskForm.workspaceProjectId} onChange={(event) => {
                const project = workspace.workspaceProjects.find((item) => item.id === event.target.value);
                setTaskForm((current) => ({ ...current, workspaceProjectId: event.target.value, categoryId: project?.workCategories[0]?.id ?? '' }));
              }}>
                <option value="">Choose project</option>
                {workspace.workspaceProjects.map((project) => <option key={project.id} value={project.id}>{project.projectCode} · {project.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Category / Activity</FormLabel>
              <select
                className="input-field"
                value={taskForm.categoryId}
                onChange={(event) => {
                  setTaskForm((current) => ({ ...current, categoryId: event.target.value }));
                }}
              >
                <option value="">Choose category</option>
                {selectedProjectCategories
                  .filter((category) => category.permissions.canCreateTask || Boolean(category.workspaceProjectId) || editingTask?.category.id === category.id)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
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
              <FormLabel>Due date</FormLabel>
              <input
                className="input-field"
                type="date"
                value={taskForm.dueDate}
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
          description="Only the task assignee can update progress status."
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
                {['pending', 'in_progress', 'awaiting_review', 'completed', 'on_hold', 'cancelled'].map((status) => (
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
              <input
                className="input-field"
                type="date"
                value={timeLogForm.logDate}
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
          description={`${taskDetail.category.name} • ${taskDetail.assignee.displayName}`}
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

            {taskDetail.reviewerOptions.length > 0 && taskDetail.status !== 'awaiting_review' && taskDetail.status !== 'completed' && taskDetail.status !== 'cancelled' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="section-label">Send for review</p>
                <p className="mt-2 text-sm text-slate-600">Choose one active project member to review this task.</p>
                <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
                  <select className="input-field" value={reviewerEmployeeId} onChange={(event) => { setReviewerEmployeeId(event.target.value); }}>
                    <option value="">Choose reviewer</option>
                    {taskDetail.reviewerOptions.map((employee) => <option key={employee.id} value={employee.id}>{employee.displayName}</option>)}
                  </select>
                  <button type="button" className="btn-primary" disabled={pending || !reviewerEmployeeId} onClick={() => { void submitForReview(); }}>Send for review</button>
                </div>
                <textarea className="input-field mt-3 min-h-20" value={reviewSubmissionNote} onChange={(event) => { setReviewSubmissionNote(event.target.value); }} placeholder="Optional handover note" />
              </div>
            ) : null}

            {taskDetail.reviews.map((review) => {
              const isOpen = review.status === 'open';
              const isReviewer = review.reviewer.employeeId === workspace.currentEmployee.id;
              return (
                <section key={review.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="section-label">Review cycle {review.cycleNumber}</p>
                      <p className="mt-1 font-semibold text-slate-900">{labelize(review.status)} · {review.reviewer.displayName}</p>
                    </div>
                    <p className="text-xs text-slate-500">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</p>
                  </div>
                  {review.submissionNote ? <p className="mt-3 text-sm text-slate-600">{review.submissionNote}</p> : null}
                  {review.decisionNote ? <p className="mt-3 text-sm text-slate-600">Decision: {review.decisionNote}</p> : null}
                  <div className="mt-4 space-y-2">
                    {review.comments.map((comment) => <div key={comment.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold text-slate-800">{comment.author.displayName}</p><p className="mt-1 text-slate-600">{comment.body}</p></div>)}
                  </div>
                  {isOpen ? (
                    <div className="mt-4 space-y-3">
                      <textarea className="input-field min-h-20" value={reviewComment} onChange={(event) => { setReviewComment(event.target.value); }} placeholder="Write a review comment" />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn-secondary" disabled={pending || !reviewComment.trim()} onClick={() => { void postReviewComment(review.id); }}>Post comment</button>
                        {isReviewer ? <><button type="button" className="btn-primary" disabled={pending} onClick={() => { void decideReview(review.id, 'approve'); }}>Approve</button><button type="button" className="btn-secondary" disabled={pending} onClick={() => { void decideReview(review.id, 'request-changes'); }}>Request changes</button></> : null}
                      </div>
                    </div>
                  ) : null}
                </section>
              );
            })}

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
                            {formatDateTimeValue(entry.logDate, dateDisplaySettings)}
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
                        {entry.notes || 'No notes'}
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
