'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FormLabel,
  PageHeader
} from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { TenantDateFilterInput } from '@/components/shared/tenant-date-filter-input';
import { DateFilterHelp } from '@/components/shared/date-filter-help';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import {
  formatDisplayDateTime
} from '@/shared/config/date-display';
import { formatDateKeyInTimeZone } from '@/shared/config/timezone-date-time';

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

type TaskReviewSummary = {
  id: string;
  status: string;
  comments: Array<{
    id: string;
    authorMembershipId: string;
  }>;
};

type TaskReviewDetail = {
  id: string;
  cycleNumber: number;
  status: string;
  submissionNote: string | null;
  decisionNote: string | null;
  submittedAt: string;
  resolvedAt: string | null;
  reviewer: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  submittedBy: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  comments: Array<{
    id: string;
    body: string;
    createdAt: string;
    updatedAt: string;
    author: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  }>;
};

type TaskBase = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  workspaceProjectId: string | null;
  taskType: 'normal' | 'backlog';
  backlogStatus: 'pending' | 'finalised' | null;
  originatedFromBacklog: boolean;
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

type TaskSummary = TaskBase & {
  reviews?: TaskReviewSummary[];
};

type TaskDetail = TaskBase & {
  reviewerOptions: AssignableEmployee[];
  reviews: TaskReviewDetail[];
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
  timeZone: string;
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
  backlogTasks: TaskSummary[];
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

const dateKeyInTimeZone = (value: string, timeZone: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  return formatDateKeyInTimeZone(new Date(value), timeZone);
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

const getFriendlyDueDate = (dueDateStr: string | null, timeZone: string) => {
  if (!dueDateStr) return 'No due date';
  const todayKey = formatDateKeyInTimeZone(new Date(), timeZone);
  const dueKey = formatDateKeyInTimeZone(new Date(dueDateStr), timeZone);
  const dayNumber = (key: string) => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  const diffTime = dayNumber(dueKey) - dayNumber(todayKey);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) {
    return `Overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) > 1 ? 's' : ''}`;
  } else if (diffDays === 0) {
    return 'Due today';
  } else if (diffDays === 1) {
    return 'Due tomorrow';
  } else if (diffDays <= 7) {
    return `Due in ${diffDays} days`;
  } else {
    return `Due ${formatDate(dueDateStr)}`;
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
  const dialogRef = useRef<HTMLElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    previouslyFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector = ['a[href]', 'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])'].join(',');
    const focusFirstElement = () => {
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(focusableSelector);
      (firstFocusable ?? dialogRef.current)?.focus();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusableElements = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusableElements.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const firstFocusable = focusableElements[0];
      const lastFocusable = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstFocusable) {
        event.preventDefault();
        lastFocusable.focus();
      } else if (!event.shiftKey && document.activeElement === lastFocusable) {
        event.preventDefault();
        firstFocusable.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    focusFirstElement();
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocusedRef.current?.focus();
    };
  }, []);

  if (variant === 'popup') {
    return (
      <>
        <button type="button" className="app-drawer-backdrop" aria-label={`Close ${title}`} onClick={onClose} />
        <div className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6">
          <div className={panelClassName ?? 'relative z-[81] w-full max-w-lg rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-2xl'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={(element) => { dialogRef.current = element; }}>
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="space-y-2">{description ? <p className="section-label">{description}</p> : null}<h3 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h3></div>{showHeaderClose ? <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose}>Close</button> : null}</div>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <button type="button" className="app-drawer-backdrop" aria-label={`Close ${title}`} onClick={onClose} />
      <aside className={panelClassName ?? 'app-drawer-panel xl:max-w-4xl'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={(element) => { dialogRef.current = element; }}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="space-y-2">{description ? <p className="section-label">{description}</p> : null}<h3 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h3></div>{showHeaderClose ? <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose}>Close</button> : null}</div>
        <div className="mt-6">{children}</div>
      </aside>
    </>
  );
}

export function WorkManagementWorkspace({ initialData }: WorkManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initialData);
  const todayStr = useMemo(
    () => formatDateKeyInTimeZone(new Date(), workspace.timeZone),
    [workspace.timeZone]
  );
  const todayFormatted = useMemo(() => formatDate(todayStr), [todayStr]);
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const [activeView, setActiveView] = useState<'my' | 'backlog' | 'review' | 'category'>('my');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [workDate, setWorkDate] = useState('');
  const [workDateInput, setWorkDateInput] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState(todayStr);
  const [dueFromInput, setDueFromInput] = useState('');
  const [dueToInput, setDueToInput] = useState(todayFormatted);
  const [startFrom, setStartFrom] = useState('');
  const [startTo, setStartTo] = useState('');
  const [startFromInput, setStartFromInput] = useState('');
  const [startToInput, setStartToInput] = useState('');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [completionLogDate, setCompletionLogDate] = useState(todayStr);
  const [completionTimeMinutes, setCompletionTimeMinutes] = useState('60');
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionTask, setCompletionTask] = useState<TaskBase | null>(null);
  const [backlogStartTask, setBacklogStartTask] = useState<TaskBase | null>(null);
  const [backlogFinalizeTask, setBacklogFinalizeTask] = useState<TaskBase | null>(null);

  const [editingCategory, setEditingCategory] = useState<CategorySummary | null>(null);
  const [editingTask, setEditingTask] = useState<TaskBase | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);
  const [activeKebabTaskId, setActiveKebabTaskId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [priorityFilterPill, setPriorityFilterPill] = useState<'all' | 'urgent' | 'high' | 'urgent_high' | 'due' | 'today' | 'overdue' | 'today_overdue'>('all');

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (activeKebabTaskId) {
        const target = event.target as HTMLElement;
        if (!target.closest('[data-kebab-menu]')) {
          setActiveKebabTaskId(null);
        }
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
    };
  }, [activeKebabTaskId]);

  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    shareWithDirectReports: false
  });
  const [taskForm, setTaskForm] = useState({
    taskType: 'normal' as 'normal' | 'backlog',
    backlogStatus: 'pending' as 'pending' | 'finalised',
    workspaceProjectId: '',
    categoryId: '',
    title: '',
    description: '',
    assigneeEmployeeId: '',
    startDate: '',
    dueDate: '',
    priority: 'medium'
  });
  const [statusDraft, setStatusDraft] = useState('pending');
  const [timeLogForm, setTimeLogForm] = useState({
    logDate: todayStr,
    minutesSpent: '60',
    notes: ''
  });
  const [reassignEmployeeId, setReassignEmployeeId] = useState('');
  const [reviewerEmployeeId, setReviewerEmployeeId] = useState('');
  const [reviewSubmissionNote, setReviewSubmissionNote] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [visibleTaskCount, setVisibleTaskCount] = useState(10);
  const [surfaceFeedback, setSurfaceFeedback] = useState<Record<FeedbackSurface, FeedbackState>>({
    category: null,
    task: null,
    status: null,
    timeLog: null,
    reassign: null
  });
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskDetailRequestIdRef = useRef(0);
  const taskListScrollRef = useRef<HTMLDivElement | null>(null);
  const workspaceRequestInFlightRef = useRef<Promise<void> | null>(null);
  const priorityQueue = workspace.pendingReviews.slice(0, PRIORITY_QUEUE_LIMIT);
  const summaryCardBaseClass =
    'text-left rounded-[var(--radius-lg)] border-x border-b px-6 py-5 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between relative overflow-hidden bg-white';
  const summaryCardOverlayClass =
    'absolute inset-0 origin-top scale-y-0 transition-transform duration-500 ease-out';
  const summaryCardActiveClass = 'shadow-md ring-1 ring-offset-0';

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

  const loadWorkspace = useCallback(async () => {
    if (workspaceRequestInFlightRef.current) {
      return workspaceRequestInFlightRef.current;
    }
    const request = (async () => {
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
    })();
    workspaceRequestInFlightRef.current = request;
    try {
      await request;
    } finally {
      if (workspaceRequestInFlightRef.current === request) {
        workspaceRequestInFlightRef.current = null;
      }
    }
  }, []);

  const loadTaskDetail = async (taskId: string, openModal = true) => {
    const requestId = taskDetailRequestIdRef.current + 1;
    taskDetailRequestIdRef.current = requestId;
    setSelectedTaskId(taskId);
    setTaskDetail(null);
    setReviewModalOpen(false);
    setReviewerEmployeeId('');
    if (openModal) {
      setTaskDetailOpen(true);
    }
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

  useEffect(() => {
    void loadWorkspace();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadWorkspace();
      }
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('focus', refreshWhenVisible);
    return () => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('focus', refreshWhenVisible);
    };
  }, [loadWorkspace]);

  useEffect(() => {
    if (taskDetail && taskDetail.reviewerOptions.length > 0 && !reviewerEmployeeId) {
      setReviewerEmployeeId(taskDetail.reviewerOptions[0].id);
    }
  }, [taskDetail, reviewerEmployeeId]);

  useEffect(() => {
    if (selectedTaskId && taskDetailOpen) {
      void loadTaskDetail(selectedTaskId, false);
    }
  }, [workspace, selectedTaskId, taskDetailOpen]);

  const isBacklogView = activeView === 'backlog';
  const isCategoryView = activeView === 'category';
  const isReviewView = activeView === 'review';
  const activeTasks = isBacklogView ? workspace.backlogTasks : workspace.myTasks;

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = activeTasks.filter((task) => {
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

      if (!isBacklogView && categoryFilter.length > 0 && (!task.category?.id || !categoryFilter.includes(task.category.id))) {
        return false;
      }

      if (!isBacklogView && projectFilter.length > 0 && (!task.workspaceProjectId || !projectFilter.includes(task.workspaceProjectId))) {
        return false;
      }

      if (!isBacklogView && statusFilter.length > 0) {
        if (!statusFilter.includes(task.status)) {
          return false;
        }
      }

      if (!isBacklogView && workDate) {
        const workedOnSelectedDate = task.workLogEntries.some(
          (entry) => dateKeyInTimeZone(entry.logDate, workspace.timeZone) === workDate
        );
        if (!workedOnSelectedDate) {
          return false;
        }
      }

      if (!isBacklogView && (dueFrom || dueTo)) {
        const dueDateKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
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

      if (!isBacklogView && (startFrom || startTo)) {
        const startDateKey = task.startDate ? dateKeyInTimeZone(task.startDate, workspace.timeZone) : null;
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

      // Quick Filter Pills logic
      if (!isBacklogView && priorityFilterPill === 'urgent') {
        if (task.priority !== 'urgent') return false;
      } else if (priorityFilterPill === 'high') {
        if (task.priority !== 'high') return false;
      } else if (priorityFilterPill === 'urgent_high') {
        if (task.priority !== 'urgent' && task.priority !== 'high') return false;
      } else if (priorityFilterPill === 'due') {
        if (!task.dueDate) return false;
      } else if (priorityFilterPill === 'today') {
        if (!task.dueDate || dateKeyInTimeZone(task.dueDate, workspace.timeZone) !== todayStr) return false;
      } else if (priorityFilterPill === 'overdue') {
        if (!task.dueDate || dateKeyInTimeZone(task.dueDate, workspace.timeZone) >= todayStr) return false;
        if (task.status === 'completed' || task.status === 'cancelled') return false;
      } else if (priorityFilterPill === 'today_overdue') {
        const dueDateKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        const startDateKey = task.startDate ? dateKeyInTimeZone(task.startDate, workspace.timeZone) : null;
        if ((!dueDateKey || dueDateKey > todayStr) && startDateKey !== todayStr) return false;
        if (task.status === 'completed' || task.status === 'cancelled') return false;
      }

      return true;
    });

    // Keep the full task list easy to scan by showing the newest tasks first.
    // This also makes the "Show All Tasks" view return to a predictable recent-first order.
    return result.sort((a, b) => {
      const createdAtDifference = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return Number.isFinite(createdAtDifference) ? createdAtDifference : 0;
    });
  }, [activeTasks, categoryFilter, dueFrom, dueTo, projectFilter, search, statusFilter, workDate, priorityFilterPill, todayStr, startFrom, startTo, workspace.timeZone, isBacklogView]);

  useEffect(() => {
    setVisibleTaskCount(10);
    taskListScrollRef.current?.scrollTo({ top: 0 });
  }, [filteredTasks, activeView]);

  const visibleTasks = filteredTasks.slice(0, visibleTaskCount);

  const handleTaskListScroll = () => {
    const container = taskListScrollRef.current;
    if (!container || visibleTaskCount >= filteredTasks.length) return;

    const closeToBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 120;
    if (closeToBottom) {
      setVisibleTaskCount((count) => Math.min(count + 10, filteredTasks.length));
    }
  };

  // Auto-select on load is disabled to show a friendly placeholder instruction screen.

  const workedMinutesForSelectedDate = (task: TaskBase) =>
    task.workLogEntries.reduce(
      (total, entry) =>
        workDate && dateKeyInTimeZone(entry.logDate, workspace.timeZone) === workDate ? total + entry.minutesSpent : total,
      0
    );

  const workedOnDateLabel = (task: TaskBase) => {
    const matchingEntries = workDate
      ? task.workLogEntries.filter((entry) => dateKeyInTimeZone(entry.logDate, workspace.timeZone) === workDate)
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
    // 1. Due today / Overdue
    const dueTodayOrOverdue = activeTasks.filter((task) => {
      if (task.status === 'completed' || task.status === 'cancelled') return false;
      const dueKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
      const startsToday = task.startDate && dateKeyInTimeZone(task.startDate, workspace.timeZone) === todayStr;
      return Boolean(startsToday) || Boolean(dueKey && dueKey <= todayStr);
    }).length;

    // 2. 🔥 Urgent & High
    const urgentAndHigh = activeTasks.filter((task) => {
      if (task.status === 'completed' || task.status === 'cancelled') return false;
      return task.priority === 'urgent' || task.priority === 'high';
    }).length;

    // 3. Needs your action
    const needsAction = activeTasks.filter((task) => {
      if (task.status === 'completed' || task.status === 'cancelled') return false;
      const hasRejections = task.reviews?.some((r) => r.status === 'changes_requested');
      const hasReviewerComments = task.reviews?.some((r) =>
        r.comments.some((c) => c.authorMembershipId !== task.assignee.membershipId)
      );
      return hasRejections || hasReviewerComments;
    }).length;

    // Helper to check if a date is within the current week (starting Monday)
    const isThisWeek = (dateStr: string | null) => {
      if (!dateStr) return false;
      const date = new Date(dateStr);
      const today = new Date();
      const todayDay = today.getDay();
      const diffToMonday = todayDay === 0 ? -6 : 1 - todayDay;
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() + diffToMonday);
      startOfWeek.setHours(0, 0, 0, 0);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 7);
      return date >= startOfWeek && date < endOfWeek;
    };

    // 4. Completed this week
    const completedThisWeek = activeTasks.filter((task) =>
      task.status === 'completed' && isThisWeek(task.completedAt)
    ).length;

    return {
      dueTodayOrOverdue,
      urgentAndHigh,
      needsAction,
      completedThisWeek,
      totalCategories: filteredCategories.length
    };
  }, [activeTasks, filteredCategories.length, todayStr, workspace.timeZone]);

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
      taskType: 'normal',
      backlogStatus: 'pending',
      workspaceProjectId: workspace.workspaceProjects[0]?.id ?? '',
      categoryId: workspace.workspaceProjects[0]?.workCategories[0]?.id ?? '',
      title: '',
      description: '',
      assigneeEmployeeId: workspace.assignableEmployees[0]?.id ?? '',
      startDate: '',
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

  const openTaskModal = (task?: TaskBase) => {
    clearSurfaceFeedback('task');
    if (task) {
      setEditingTask(task);
      setTaskForm({
        taskType: task.taskType,
        backlogStatus: task.backlogStatus ?? 'pending',
        workspaceProjectId: task.workspaceProjectId ?? '',
        categoryId: task.category?.id ?? '',
        title: task.title,
        description: task.description ?? '',
        assigneeEmployeeId: task.assignee.employeeId,
        startDate: task.startDate ? dateKeyInTimeZone(task.startDate, workspace.timeZone) : '',
        dueDate: task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : '',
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
      if (!editingTask && taskForm.taskType === 'backlog') {
        if (!taskForm.workspaceProjectId || !taskForm.title.trim()) {
          throw new Error('Backlog items require a title and project. Activity is optional.');
        }
        await requestJson('/api/ess/work-management/tasks', {
          method: 'POST',
          body: JSON.stringify({
            taskType: 'backlog',
            workspaceProjectId: taskForm.workspaceProjectId,
            title: taskForm.title,
            description: taskForm.description,
            priority: taskForm.priority,
            backlogStatus: taskForm.backlogStatus
          })
        });
        await loadWorkspace();
        setSurfaceSuccess('task', 'Backlog item added.', () => {
          setTaskModalOpen(false);
          resetTaskForm();
        });
        return;
      }

      if (editingTask) {
        await requestJson(`/api/ess/work-management/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify(taskForm)
        });
        await loadWorkspace();
        if (selectedTaskId === editingTask.id) {
          await loadTaskDetail(editingTask.id, false);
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

  const archiveTask = async (task: TaskBase) => {
    if (!window.confirm('Are you sure you want to remove/archive this task?')) return;
    setPending(true);
    setPageError(null);
    try {
      await requestJson(`/api/ess/work-management/tasks/${task.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ id: task.id })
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

  const openStatusModal = (task: TaskBase) => {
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
        await loadTaskDetail(editingTask.id, false);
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

  const updateTaskStatusInline = async (task: TaskBase, newStatus: string, confirmedBacklogStart = false) => {
    if (newStatus === 'in_progress' && task.taskType === 'backlog' && !confirmedBacklogStart) {
      setBacklogStartTask(task);
      return;
    }
    if (newStatus === 'completed') {
      setCompletionTask(task);
      setCompletionLogDate(todayStr);
      setCompletionTimeMinutes('60');
      setCompletionNotes('');
      setCompletionModalOpen(true);
      return;
    }
    setPending(true);
    setPageError(null);
    try {
      await requestJson(`/api/ess/work-management/tasks/${task.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: newStatus
        })
      });
      await loadWorkspace();
      if (selectedTaskId === task.id) {
        await loadTaskDetail(task.id, false);
      }
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to update status');
    } finally {
      setPending(false);
    }
  };

  const finalizeBacklogTask = async (task: TaskBase) => {
    setPending(true);
    setPageError(null);
    try {
      await requestJson(`/api/ess/work-management/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          backlogStatus: task.backlogStatus === 'pending' ? 'finalised' : 'pending'
        })
      });
      setBacklogFinalizeTask(null);
      await loadWorkspace();
      if (selectedTaskId === task.id) {
        await loadTaskDetail(task.id, false);
      }
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to finalise backlog item');
    } finally {
      setPending(false);
    }
  };

  const statusTone = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100';
      case 'awaiting_review':
        return 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100';
      case 'in_progress':
        return 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100';
      case 'on_hold':
        return 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200';
      case 'cancelled':
        return 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100';
      default: // pending
        return 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100';
    }
  };

  const openTimeLogModal = (
    task: TaskBase,
    timeLog?: TaskDetail['timeLogs'][number]
  ) => {
    setEditingTask(task);
    setTimeLogForm({
      logDate: timeLog?.logDate
        ? dateKeyInTimeZone(timeLog.logDate, workspace.timeZone)
        : todayStr,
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

  const openReassignModal = (task: TaskBase) => {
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
        await loadTaskDetail(editingTask.id, false);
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
      setReviewModalOpen(false);
      await Promise.all([loadTaskDetail(taskDetail.id, false), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to send task for review');
    } finally {
      setPending(false);
    }
  };

  const submitCompletion = async () => {
    if (!completionTask) return;
    const taskId = completionTask.id;
    setPending(true);
    setPageError(null);
    try {
      const mins = Number(completionTimeMinutes);
      await requestJson(`/api/ess/work-management/tasks/${taskId}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          logDate: completionLogDate,
          minutesSpent: mins,
          notes: completionNotes || 'Task completed'
        })
      });
      setCompletionModalOpen(false);
      setTimeLogModalOpen(false);
      setCompletionLogDate(todayStr);
      setCompletionTimeMinutes('60');
      setCompletionNotes('');
      setCompletionTask(null);
      setEditingTask(null);
      setEditingTimeLogId(null);
      await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to complete task');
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
      await Promise.all([loadTaskDetail(taskDetail.id, false), loadWorkspace()]);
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
      await Promise.all([loadTaskDetail(taskDetail.id, false), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to update review');
    } finally {
      setPending(false);
    }
  };

  const completionActivity = taskDetail?.activity.find(
    (entry) => entry.eventType === 'work_task_status_updated' && entry.metadata.toStatus === 'completed'
  );
  const completionNote =
    typeof completionActivity?.metadata.completionNote === 'string'
      ? completionActivity.metadata.completionNote
      : taskDetail?.timeLogs.find((entry) => entry.notes)?.notes ?? null;

  return (
    <div className="space-y-6">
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
                setCategoryFilter([]);
                setStatusFilter([]);
                setDueFrom('');
                setDueTo(todayStr);
                setDueFromInput('');
                setDueToInput(todayFormatted);
                setPriorityFilterPill('all');
              }}
            >
              My Tasks
            </button>
            <button
              type="button"
              className={
                activeView === 'backlog'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('backlog');
                setSearch('');
                setCategoryFilter([]);
                setProjectFilter([]);
                setStatusFilter([]);
                setDueFrom('');
                setDueTo('');
                setDueFromInput('');
                setDueToInput('');
                setStartFrom('');
                setStartTo('');
                setStartFromInput('');
                setStartToInput('');
                setWorkDate('');
                setWorkDateInput('');
                setPriorityFilterPill('all');
                setShowFilters(false);
              }}
            >
              Backlog {workspace.backlogTasks.length ? `(${String(workspace.backlogTasks.length)})` : ''}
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
                setCategoryFilter([]);
                setStatusFilter([]);
                setDueFrom('');
                setDueTo('');
                setDueFromInput('');
                setDueToInput('');
              }}
            >
              Reviews & Approvals {workspace.pendingReviews.length ? `(${String(workspace.pendingReviews.length)})` : ''}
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
                setCategoryFilter([]);
                setStatusFilter([]);
                setDueFrom('');
                setDueTo('');
                setDueFromInput('');
                setDueToInput('');
              }}
            >
              Categories & Workspaces
            </button>
          </div>
        </div>

        <div className="surface-card p-5 md:p-6">
          {isBacklogView ? (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="section-label">Planned work</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">Backlog items</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-600">
                  Backlog items use the same task list and detail view as active work. They remain here until they are assigned.
                </p>
              </div>
              <span className="status-pill-warning">Backlog · Pending</span>
            </div>
          ) : isReviewView ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[var(--radius-lg)] border border-amber-200 bg-amber-50 px-6 py-5">
                <p className="text-sm font-semibold text-slate-700">Pending Reviews</p>
                <p className="mt-4 text-3xl font-bold text-slate-950">{workspace.pendingReviews.length}</p>
              </div>
            </div>
          ) : isCategoryView ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setStatusFilter(['pending', 'in_progress', 'awaiting_review', 'on_hold']);
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setPriorityFilterPill('today_overdue');
                  setSearch('');
                }}
                className={`${summaryCardBaseClass} border-t-4 border-t-blue-500 ${priorityFilterPill === 'today_overdue' ? `${summaryCardActiveClass} ring-blue-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-blue-600 ${priorityFilterPill === 'today_overdue' ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-xs font-semibold uppercase tracking-wider flex items-center justify-between ${priorityFilterPill === 'today_overdue' ? 'text-white/80' : 'text-slate-500'}`}>
                    <span>Due Today / Overdue</span>
                    <svg className={`h-4 w-4 ${priorityFilterPill === 'today_overdue' ? 'text-white/70' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </p>
                  <p className={`mt-3 text-3xl font-extrabold ${priorityFilterPill === 'today_overdue' ? 'text-white' : 'text-slate-900'}`}>{taskStats.dueTodayOrOverdue}</p>
                </div>
                <span className={`relative z-10 text-[10px] font-bold mt-2 ${priorityFilterPill === 'today_overdue' ? 'text-white/90' : 'text-blue-600'}`}>📅 Priority Action Needed</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setPriorityFilterPill('urgent_high');
                  setSearch('');
                }}
                className={`${summaryCardBaseClass} border-t-4 border-t-red-500 ${priorityFilterPill === 'urgent_high' ? `${summaryCardActiveClass} ring-red-200` : 'border-red-200/80 bg-red-50/20 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-red-600 ${priorityFilterPill === 'urgent_high' ? 'scale-y-100' : ''}`} />
                <div className="absolute top-0 right-0 h-16 w-16 pointer-events-none">
                  <div className="absolute bg-[#DC2626] rotate-45 text-[8px] text-white font-bold py-0.5 text-center w-[90px] -right-[24px] top-[14px]">BLOCKER</div>
                </div>
                <div className="relative z-10">
                  <p className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-1 ${priorityFilterPill === 'urgent_high' ? 'text-white/85' : 'text-red-700'}`}>
                    <span>🔥 URGENT / HIGH</span>
                  </p>
                  <p className={`mt-3 text-3xl font-extrabold ${priorityFilterPill === 'urgent_high' ? 'text-white' : 'text-red-950'}`}>{taskStats.urgentAndHigh}</p>
                </div>
                <span className={`relative z-10 text-[10px] font-bold mt-2 ${priorityFilterPill === 'urgent_high' ? 'text-white/90' : 'text-red-650'}`}>⚠️ High Severity Blockers</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveView('review');
                  setSearch('');
                }}
                className={`${summaryCardBaseClass} border-t-4 border-t-amber-500 ${isReviewView ? `${summaryCardActiveClass} ring-amber-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-amber-500 ${isReviewView ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-xs font-semibold uppercase tracking-wider ${isReviewView ? 'text-white/80' : 'text-slate-500'}`}>Needs Action</p>
                  <p className={`mt-3 text-3xl font-extrabold ${isReviewView ? 'text-white' : 'text-slate-900'}`}>{taskStats.needsAction}</p>
                </div>
                <span className={`relative z-10 text-[10px] font-bold mt-2 ${isReviewView ? 'text-white/90' : 'text-amber-600'}`}>💬 Review inbox ({workspace.pendingReviews.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setPriorityFilterPill('all');
                  setSearch('');
                  setStatusFilter(['completed']);
                }}
                className={`${summaryCardBaseClass} border-t-4 border-t-emerald-500 ${statusFilter.includes('completed') ? `${summaryCardActiveClass} ring-emerald-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-emerald-600 ${statusFilter.includes('completed') ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-xs font-semibold uppercase tracking-wider ${statusFilter.includes('completed') ? 'text-white/80' : 'text-slate-500'}`}>Completed Week</p>
                  <p className={`mt-3 text-3xl font-extrabold ${statusFilter.includes('completed') ? 'text-white' : 'text-slate-900'}`}>{taskStats.completedThisWeek}</p>
                </div>
                <span className={`relative z-10 text-[10px] font-bold mt-2 ${statusFilter.includes('completed') ? 'text-white/90' : 'text-emerald-600'}`}>✅ Goal target: 10</span>
              </button>
            </div>
          )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-6">
            <div className="flex-1 min-w-[240px]">
              <input
                className="input-field min-h-12 w-full"
                value={search}
                onChange={(event) => { setSearch(event.target.value); }}
                placeholder={isCategoryView ? 'Search categories...' : isReviewView ? 'Search reviews...' : isBacklogView ? 'Search backlog items...' : 'Search tasks...'}
              />
            </div>
            {!isCategoryView && !isReviewView && !isBacklogView && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Quick Filters:</span>
                <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-xl border border-slate-200/50">
                  {(['all', 'today', 'overdue', 'urgent', 'high'] as const).map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => {
                        if (pill === 'all') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter([]);
                          setProjectFilter([]);
                          setCategoryFilter([]);
                          setWorkDate('');
                          setWorkDateInput('');
                          setPriorityFilterPill('all');
                        } else if (pill === 'urgent') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setPriorityFilterPill('urgent');
                        } else if (pill === 'high') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setPriorityFilterPill('high');
                        } else if (pill === 'today') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter(['pending', 'in_progress', 'awaiting_review', 'on_hold']);
                          setPriorityFilterPill('today');
                        } else if (pill === 'overdue') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter(['pending', 'in_progress', 'awaiting_review', 'on_hold']);
                          setPriorityFilterPill('overdue');
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        priorityFilterPill === pill
                          ? 'bg-white text-slate-950 shadow-sm border border-slate-200/30'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {pill === 'all' ? 'All' : pill === 'today' ? 'Today' : pill === 'overdue' ? 'Overdue' : pill === 'urgent' ? '🔥 Urgent' : 'High'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              {!isCategoryView && !isReviewView && !isBacklogView && (
                <button
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className="btn-secondary !py-2.5 !px-4 text-xs flex items-center gap-1.5"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                  </svg>
                  {showFilters ? 'Hide Filters' : 'Filter Tasks'}
                </button>
              )}
              <button
                type="button"
                className="btn-primary !py-2.5 !px-4 text-xs !bg-[#E11D48] hover:!bg-[#BE123C] border-none text-white font-semibold flex items-center gap-1 shadow-sm"
                onClick={() => { openTaskModal(); }}
                disabled={pending || isReviewView || workspace.workspaceProjects.length === 0}
              >
                + Add Task
              </button>
            </div>
          </div>

          {showFilters && !isCategoryView && !isReviewView && !isBacklogView && (
            <div className="mt-4 p-4 border border-[color:var(--border)] bg-slate-50 rounded-2xl space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Project
                  <CheckboxDropdown label="Project" placeholder="Select projects" selectedValues={projectFilter} onChange={setProjectFilter} options={workspace.workspaceProjects.map((project) => ({ value: project.id, label: `${project.projectCode} · ${project.name}` }))} />
                </label>
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Category
                  <CheckboxDropdown label="Category" placeholder="Select categories" selectedValues={categoryFilter} onChange={setCategoryFilter} options={workspace.categories.filter((category) => projectFilter.length === 0 || (category.workspaceProjectId ? projectFilter.includes(category.workspaceProjectId) : false)).map((category) => ({ value: category.id, label: category.name }))} />
                </label>
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Status
                  <CheckboxDropdown
                    label="Status"
                    placeholder="Select statuses"
                    selectedValues={statusFilter}
                    onChange={setStatusFilter}
                    options={['pending', 'in_progress', 'awaiting_review', 'completed', 'on_hold', 'cancelled'].map((status) => ({ value: status, label: labelize(status) }))}
                  />
                </label>
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <span className="flex items-center gap-2">Start date (from) <DateFilterHelp kind="startFrom" /></span>
                  <TenantDateFilterInput label="Start date (from)" displayValue={startFromInput} isoValue={startFrom} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setStartFromInput(displayValue); setStartFrom(isoValue); }} />
                </label>
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <span className="flex items-center gap-2">Start date (to) <DateFilterHelp kind="startTo" /></span>
                  <TenantDateFilterInput label="Start date (to)" displayValue={startToInput} isoValue={startTo} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setStartToInput(displayValue); setStartTo(isoValue); }} />
                </label>
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <span className="flex items-center gap-2">End date (from) <DateFilterHelp kind="endFrom" /></span>
                  <TenantDateFilterInput label="End date (from)" displayValue={dueFromInput} isoValue={dueFrom} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setDueFromInput(displayValue); setDueFrom(isoValue); }} />
                </label>
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <span className="flex items-center gap-2">End date (to) <DateFilterHelp kind="endTo" /></span>
                  <TenantDateFilterInput label="End date (to)" displayValue={dueToInput} isoValue={dueTo} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setDueToInput(displayValue); setDueTo(isoValue); }} />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setDueFrom('');
                    setDueTo(todayStr);
                    setDueFromInput('');
                    setDueToInput(todayFormatted);
                    setStartFrom('');
                    setStartTo('');
                    setStartFromInput('');
                    setStartToInput('');
                  setProjectFilter([]);
                  setCategoryFilter([]);
                    setStatusFilter([]);
                    setWorkDate('');
                    setWorkDateInput('');
                  }}
                  className="btn-secondary !py-2 !px-4 text-xs font-semibold"
                >
                  Reset to Today & Overdue
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDueFrom('');
                    setDueTo('');
                    setDueFromInput('');
                    setDueToInput('');
                    setStartFrom('');
                    setStartTo('');
                    setStartFromInput('');
                    setStartToInput('');
                  setProjectFilter([]);
                  setCategoryFilter([]);
                    setStatusFilter([]);
                    setWorkDate('');
                    setWorkDateInput('');
                  }}
                  className="btn-secondary !py-2 !px-4 text-xs font-semibold"
                >
                  Clear All Filters
                </button>
              </div>
            </div>
          )}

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
              <div className="py-16 text-center text-sm text-slate-500 flex flex-col items-center justify-center gap-3">
                <p>No tasks matched this view.</p>
                {(startFrom || startTo || dueFrom || dueTo || projectFilter.length > 0 || categoryFilter.length > 0 || statusFilter.length > 0 || search || priorityFilterPill !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setDueFrom('');
                      setDueTo('');
                      setDueFromInput('');
                      setDueToInput('');
                      setStartFrom('');
                      setStartTo('');
                      setStartFromInput('');
                      setStartToInput('');
                      setProjectFilter([]);
                      setCategoryFilter([]);
                      setStatusFilter([]);
                      setSearch('');
                      setPriorityFilterPill('all');
                    }}
                    className="btn-secondary !py-2 !px-4 text-xs font-semibold"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-6 flex flex-col lg:flex-row gap-6 items-stretch">
                {/* Left Panel: Tasks Queue */}
                <div className="w-full lg:w-[38%] flex flex-col gap-3">
                  <div className="flex flex-col gap-1 px-1 border-b border-slate-100 pb-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 uppercase tracking-wider">TASK LIST ({filteredTasks.length})</span>
                      {(startFrom || startTo || dueFrom || dueTo || projectFilter.length > 0 || categoryFilter.length > 0 || statusFilter.length > 0 || search || priorityFilterPill !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setDueFrom('');
                            setDueTo('');
                            setDueFromInput('');
                            setDueToInput('');
                            setStartFrom('');
                            setStartTo('');
                            setStartFromInput('');
                            setStartToInput('');
                            setProjectFilter([]);
                            setCategoryFilter([]);
                            setStatusFilter([]);
                            setSearch('');
                            setPriorityFilterPill('all');
                          }}
                          className="text-xs font-bold text-red-650 hover:underline uppercase tracking-wide"
                        >
                          Show Active Tasks
                        </button>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                      {priorityFilterPill === 'today' ? '📅 FILTER: TASKS DUE TODAY' :
                       priorityFilterPill === 'overdue' ? '⏰ FILTER: ALL OVERDUE TASKS' :
                       priorityFilterPill === 'due' ? '📅 FILTER: TASKS WITH DUE DATES ONLY' :
                       priorityFilterPill === 'urgent_high' ? '🔥 FILTER: URGENT / HIGH PRIORITY' :
                       priorityFilterPill === 'urgent' ? '🔥 FILTER: URGENT PRIORITY ONLY' :
                       priorityFilterPill === 'high' ? '⚡ FILTER: HIGH PRIORITY ONLY' :
                       dueTo === todayStr && !dueFrom ? '⏰ FILTER: DUE TODAY OR OVERDUE' :
                       '✨ VIEW: ALL ACTIVE TASKS'}
                    </span>
                  </div>
                  
                  <div
                    ref={taskListScrollRef}
                    onScroll={handleTaskListScroll}
                    className="flex flex-col gap-2 h-[650px] min-h-[650px] overflow-y-auto pr-1"
                  >

                    {visibleTasks.map((task) => {
                      const isSelected = selectedTaskId === task.id;
                      const friendlyDue = getFriendlyDueDate(task.dueDate, workspace.timeZone);
                      const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'completed';
                      
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => void loadTaskDetail(task.id, false)}
                          className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col gap-2 shadow-sm relative overflow-hidden flex-shrink-0 ${
                            isSelected
                              ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] ring-1 ring-[color:var(--brand)]'
                              : 'border-[color:var(--border)] bg-white hover:bg-slate-50'
                          } ${task.priority === 'urgent' ? 'border-l-4 border-l-[#DC2626]' : ''}`}
                        >
                          {/* Diagonal Ribbon for Priority */}
                          <div className="absolute top-0 right-0 h-14 w-14 overflow-hidden pointer-events-none">
                            <div className={`absolute transform rotate-45 text-[7px] font-bold text-white uppercase text-center py-0.5 w-[80px] -right-[24px] top-[10px] shadow-sm ${
                              task.priority === 'urgent' ? 'bg-[#DC2626]' :
                              task.priority === 'high' ? 'bg-[#EA580C]' :
                              task.priority === 'medium' ? 'bg-slate-400' :
                              'bg-emerald-500'
                            }`}>
                              {task.priority}
                            </div>
                          </div>

                          <div className="flex justify-between items-start gap-2 pr-10">
                            <span className="font-semibold text-slate-900 text-sm md:text-base leading-snug line-clamp-2">
                              {task.title}
                            </span>
                          </div>
                          <p className="line-clamp-2 text-xs leading-5 text-slate-500" title={task.description ?? undefined}>
                            {task.description || 'No description added.'}
                          </p>
                          {!isBacklogView ? (
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-medium text-slate-500">
                            <span>Start: {task.startDate ? formatDate(task.startDate) : '—'}</span>
                            <span>End: {task.dueDate ? formatDate(task.dueDate) : '—'}</span>
                            </div>
                          ) : null}
                          
                          <div className="flex justify-between items-center text-xs mt-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`inline-flex items-center rounded-lg border px-1.5 py-0.5 text-[9px] font-semibold tracking-wide ${isBacklogView ? 'border-amber-200 bg-amber-50 text-amber-700' : statusTone(task.status).replace('hover:', 'no-hover:')}`}>
                                {isBacklogView ? `Backlog · ${labelize(task.backlogStatus ?? 'pending')}` : labelize(task.status)}
                              </span>
                              {task.status === 'completed' && (
                                <>
                                  <span className="text-[9px] font-bold text-slate-600 bg-slate-100 rounded px-1 py-0.5">
                                    ⏱️ {formatMinutes(task.totalTimeLoggedMinutes)}
                                  </span>
                                  {task.totalTimeLoggedMinutes === 0 && (
                                    <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5">
                                      ⚠️ Missing Time Log!
                                    </span>
                                  )}
                                </>
                              )}
                              <span className="text-[color:var(--text-muted)]">{task.category?.name ?? 'No activity'}</span>
                            </div>
                            <span className={`text-[color:var(--text-muted)] ${isOverdue ? 'text-red-500 font-semibold' : ''}`}>
                              {friendlyDue}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    {visibleTaskCount < filteredTasks.length && (
                      <div className="py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Showing {visibleTasks.length} of {filteredTasks.length} tasks — scroll for more
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Panel: Focus Card Details */}
                <div className="w-full lg:w-[62%]">
                  <div className="border border-[color:var(--border)] rounded-3xl bg-white shadow-sm h-full flex flex-col min-h-[500px]">
                    {taskDetailLoading ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-500 gap-3">
                        <svg className="animate-spin h-8 w-8 text-[color:var(--brand)]" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        <span className="text-sm font-medium">Loading details...</span>
                      </div>
                    ) : !taskDetail ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center gap-4 bg-slate-50/50 rounded-3xl h-full min-h-[500px]">
                        <div className="p-4 rounded-full bg-slate-100 text-slate-400 animate-pulse">
                          <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                        </div>
                        <div className="max-w-xs">
                          <p className="text-base font-bold text-slate-800">No Task Selected</p>
                          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                            Select an active task from the list on the left to view detailed requirements, log time, or update progress.
                          </p>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[color:var(--brand)]">
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                          </svg>
                          <span>Choose a task to get started</span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 md:p-8 flex flex-col gap-6">
                        {/* Header */}
                        <div className="flex flex-wrap justify-between items-start gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--text-muted)] font-medium">
                              <span>{taskDetail.category?.name ?? 'No activity'}</span>
                              <span>•</span>
                              <span>Assignee: {taskDetail.assignee.displayName}</span>
                            </div>
                            <h2 className="text-xl md:text-2xl font-bold text-[#1E293B] leading-tight">
                              {taskDetail.title}
                            </h2>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {taskDetail.permissions.canEdit && (
                              <button
                                type="button"
                                onClick={() => openTaskModal(taskDetail)}
                                className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm"
                              >
                                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                </svg>
                                Edit
                              </button>
                            )}
                            {taskDetail.permissions.canArchive && (
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => void archiveTask(taskDetail)}
                                className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm text-red-650 border-red-200 hover:bg-red-50 hover:border-red-300"
                              >
                                <span>🗑 Remove</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Conversational Action Row */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-4">
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current Status</span>
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center rounded-xl border px-3 py-1 text-xs font-semibold ${statusTone(taskDetail.status).replace('hover:', 'no-hover:')}`}>
                                {labelize(taskDetail.status)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {taskDetail.taskType === 'backlog' ? (
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => setBacklogFinalizeTask(taskDetail)}
                                className="btn-secondary !py-2 !px-4 text-xs font-semibold"
                              >
                                {taskDetail.backlogStatus === 'pending' ? 'Finalise Backlog' : 'Move to Pending'}
                              </button>
                            ) : null}
                            {/* Start Work Action */}
                            {(taskDetail.status === 'pending' || taskDetail.status === 'on_hold') && (
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => void updateTaskStatusInline(taskDetail, 'in_progress')}
                                className="btn-primary !py-2 !px-4 text-xs !bg-[#E11D48] hover:!bg-[#BE123C] border-none text-white font-semibold flex items-center gap-1.5 shadow-sm"
                              >
                                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                                </svg>
                                {taskDetail.status === 'on_hold' ? 'Resume Work' : 'Start Work'}
                              </button>
                            )}

                            {/* In Progress actions */}
                            {taskDetail.status === 'in_progress' && (
                              <>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => void updateTaskStatusInline(taskDetail, 'on_hold')}
                                  className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm"
                                >
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                  Pause Work
                                </button>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => void updateTaskStatusInline(taskDetail, 'cancelled')}
                                  className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm text-red-600 border-red-200 hover:bg-red-50"
                                >
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                  Cancel Task
                                </button>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => void updateTaskStatusInline(taskDetail, 'completed')}
                                  className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                >
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                  </svg>
                                  Complete Task
                                </button>
                                {taskDetail.reviewerOptions.length > 0 && (
                                  <button
                                    type="button"
                                    disabled={pending}
                                    onClick={() => {
                                      const defaultReviewer = taskDetail.reviewerOptions[0]?.id || '';
                                      setReviewerEmployeeId(defaultReviewer);
                                      setReviewModalOpen(true);
                                    }}
                                    className="btn-primary !py-2.5 !px-5 text-sm flex items-center gap-1.5 shadow-sm"
                                  >
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Submit for Review
                                  </button>
                                )}
                              </>
                            )}

                            {/* Awaiting Review actions */}
                            {taskDetail.status === 'awaiting_review' && (
                              <span className="text-xs font-medium text-slate-500 italic">
                                Awaiting feedback from reviewer
                              </span>
                            )}

                            {/* Completed action */}
                            {taskDetail.status === 'completed' && (() => {
                              const totalMinutes = taskDetail.timeLogs.reduce((sum, entry) => sum + entry.minutesSpent, 0);
                              return (
                                <div className="flex flex-wrap items-center gap-3">
                                  <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-sm bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-1.5 shadow-sm">
                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Task Completed!
                                  </div>
                                  <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 shadow-sm">
                                    ⏱️ Time taken: {formatMinutes(totalMinutes)}
                                  </div>
                                  {totalMinutes === 0 && (
                                    <div className="flex items-center gap-1.5 text-amber-700 font-bold text-xs bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 animate-pulse shadow-sm">
                                      <span>⚠️ Missing Time Log!</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>

                        {/* Status & Metadata Strip */}
                        <div className="border-t border-b border-slate-200 py-3 flex flex-wrap items-center gap-6 text-sm text-slate-700">
                          <div>
                            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">End Date:</span>{' '}
                            <span className="font-semibold text-slate-800">
                              {taskDetail.dueDate ? formatDate(taskDetail.dueDate) : 'No due date'}
                            </span>
                          </div>
                          <div className="h-4 w-px bg-slate-200"></div>
                          <div>
                            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">Start Date:</span>{' '}
                            <span className="font-semibold text-slate-800">
                              {taskDetail.startDate ? formatDate(taskDetail.startDate) : 'No start date'}
                            </span>
                          </div>
                          <div className="h-4 w-px bg-slate-200"></div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">Priority:</span>
                            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              taskDetail.priority === 'urgent' ? 'bg-red-100 text-[#DC2626]' :
                              taskDetail.priority === 'high' ? 'bg-orange-100 text-[#EA580C]' :
                              taskDetail.priority === 'medium' ? 'bg-slate-100 text-slate-700' :
                              'bg-emerald-100 text-emerald-800'
                            }`}>
                              {taskDetail.priority === 'urgent' ? '🔥 URGENT' : taskDetail.priority.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        {/* Description */}
                        <div className="space-y-2">
                          <h3 className="text-sm font-bold text-slate-800">Description</h3>
                          {taskDetail.description ? (
                            <p className="text-sm text-slate-655 leading-relaxed whitespace-pre-wrap">
                              {taskDetail.description}
                            </p>
                          ) : (
                            <div className="flex flex-col items-start gap-2">
                              <p className="text-sm text-slate-400 italic">No description provided.</p>
                              {taskDetail.permissions.canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openTaskModal(taskDetail)}
                                  className="text-xs font-semibold text-[color:var(--brand)] hover:underline flex items-center gap-1"
                                >
                                  + Add Description
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {taskDetail.status === 'completed' ? (
                          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                            <div className="flex items-center justify-between gap-3">
                              <h3 className="text-sm font-bold text-emerald-900">Completion</h3>
                              {taskDetail.completedAt ? (
                                <span className="text-xs text-emerald-700">
                                  {formatDateTimeValue(taskDetail.completedAt, dateDisplaySettings)}
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                              Completion note
                            </p>
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-emerald-950">
                              {completionNote || 'No completion note provided.'}
                            </p>
                          </section>
                        ) : null}

                        {/* Send for Review is now handled via side drawer modal */}

                        {/* Review History */}
                        {taskDetail.reviews.length > 0 && (
                          <div className="space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Review History</h3>
                            <div className="space-y-3">
                              {taskDetail.reviews.map((rev) => {
                                const isOpen = rev.status === 'open';
                                const isReviewer = rev.reviewer.employeeId === workspace.currentEmployee.id;
                                return (
                                  <div key={rev.id} className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                                    <div className="flex justify-between items-start gap-3">
                                      <div>
                                        <span className="text-xs font-semibold text-slate-500">Review Cycle {rev.cycleNumber}</span>
                                        <p className="text-sm font-bold text-slate-800 capitalize mt-0.5">
                                          {labelize(rev.status)} · {rev.reviewer.displayName}
                                        </p>
                                      </div>
                                      <span className="text-[10px] text-slate-400">
                                        {formatDateTimeValue(rev.submittedAt, dateDisplaySettings)}
                                      </span>
                                    </div>
                                    {rev.submissionNote && (
                                      <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        <span className="font-semibold text-slate-700">Note:</span> {rev.submissionNote}
                                      </p>
                                    )}
                                    {rev.decisionNote && (
                                      <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        <span className="font-semibold text-slate-700">Decision:</span> {rev.decisionNote}
                                      </p>
                                    )}
                                    
                                    {/* Comments */}
                                    {rev.comments.length > 0 && (
                                      <div className="space-y-2 pl-3 border-l-2 border-slate-150 mt-2">
                                        {rev.comments.map((comment) => (
                                          <div key={comment.id} className="text-xs">
                                            <span className="font-semibold text-slate-700">{comment.author.displayName}</span>
                                            <span className="text-slate-400 text-[10px] ml-1.5">
                                              {formatDateTimeValue(comment.createdAt, dateDisplaySettings)}
                                            </span>
                                            <p className="text-slate-600 mt-0.5">{comment.body}</p>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {/* Add comment / decisions in review */}
                                    {isOpen && (
                                      <div className="space-y-2 mt-3 pt-3 border-t border-slate-100">
                                        <textarea
                                          className="input-field min-h-16 py-2 text-xs"
                                          value={reviewComment}
                                          onChange={(e) => setReviewComment(e.target.value)}
                                          placeholder="Add a review comment..."
                                        />
                                        <div className="flex gap-2 justify-end">
                                          <button
                                            type="button"
                                            disabled={pending || !reviewComment.trim()}
                                            onClick={() => void postReviewComment(rev.id)}
                                            className="btn-secondary !py-1.5 !px-3 !text-xs"
                                          >
                                            Comment
                                          </button>
                                          {isReviewer && (
                                            <>
                                              <button
                                                type="button"
                                                disabled={pending}
                                                onClick={() => void decideReview(rev.id, 'request-changes')}
                                                className="btn-secondary !py-1.5 !px-3 !text-xs text-amber-700 border-amber-200 hover:bg-amber-50"
                                              >
                                                Request Changes
                                              </button>
                                              <button
                                                type="button"
                                                disabled={pending}
                                                onClick={() => void decideReview(rev.id, 'approve')}
                                                className="btn-primary !py-1.5 !px-4 !text-xs"
                                              >
                                                Approve
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Time Log & Activity Timeline Section */}
                        <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                          {/* Time logs */}
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Time Logs</h3>
                              {taskDetail.status === 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    openTimeLogModal(taskDetail);
                                  }}
                                  className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline uppercase tracking-wide"
                                >
                                  + Add Time Log
                                </button>
                              )}
                            </div>
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                              {taskDetail.timeLogs.length === 0 ? (
                                <p className="text-xs text-slate-400 italic">No logged hours yet.</p>
                              ) : (
                                taskDetail.timeLogs.map((entry) => (
                                  <div key={entry.id} className="p-3 rounded-xl border border-slate-150 bg-slate-50/50 flex justify-between items-center gap-2">
                                    <div className="min-w-0">
                                      <span className="text-xs font-semibold text-slate-800">{formatMinutes(entry.minutesSpent)}</span>
                                      <p className="text-[10px] text-slate-500 mt-0.5 whitespace-pre-wrap break-words">
                                        {entry.notes || 'No description'}
                                      </p>
                                    </div>
                                    {entry.permissions?.canDelete && (
                                      <button
                                        type="button"
                                        disabled={pending}
                                        onClick={() => void deleteTimeLog(taskDetail.id, entry.id)}
                                        className="text-[10px] text-red-500 hover:text-red-700 font-semibold p-1"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          {/* Activities */}
                          <div className="space-y-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Recent Activity</h3>
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                              {taskDetail.activity.length === 0 ? (
                                <p className="text-xs text-slate-400 italic">No activity registered.</p>
                              ) : (
                                taskDetail.activity.map((act) => (
                                  <div key={act.id} className="text-xs flex flex-col gap-0.5 border-l-2 border-slate-100 pl-2.5">
                                    <span className="font-semibold text-slate-700 capitalize">{labelize(act.eventType.replace('work_', ''))}</span>
                                    <span className="text-[10px] text-slate-400">{formatDateTimeValue(act.createdAt, dateDisplaySettings)} by {act.actor.displayName}</span>
                                    {typeof act.metadata.completionNote === 'string' && act.metadata.completionNote ? (
                                      <span className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-600">
                                        <span className="font-semibold text-slate-700">Completion note:</span>{' '}
                                        {act.metadata.completionNote}
                                      </span>
                                    ) : null}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action Row - Reassign, Archive */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-slate-150">
                          <div className="flex gap-2">
                            {taskDetail.permissions.canReassign && (
                              <button
                                type="button"
                                onClick={() => openReassignModal(taskDetail)}
                                className="btn-secondary !py-2 !px-4 text-xs font-medium"
                              >
                                Reassign
                              </button>
                            )}
                          </div>
                          {taskDetail.permissions.canArchive && (
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => {
                                void archiveTask(taskDetail);
                                setSelectedTaskId(null);
                                setTaskDetail(null);
                              }}
                              className="btn-secondary !py-2 !px-4 text-xs font-medium text-red-600 border-red-200 hover:bg-red-50"
                            >
                              Archive Task
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
      </section>

      {reviewModalOpen && taskDetail && (
        <Modal
          title="Submit for Approval"
          description="Choose a reviewer and write an optional handover note to submit your work."
          onClose={() => {
            setReviewModalOpen(false);
            setReviewerEmployeeId('');
            setReviewSubmissionNote('');
          }}
        >
          <div className="space-y-4">
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Choose Reviewer</FormLabel>
              <select
                className="input-field"
                value={reviewerEmployeeId}
                onChange={(e) => setReviewerEmployeeId(e.target.value)}
              >
                <option value="">Choose reviewer</option>
                {taskDetail.reviewerOptions.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.displayName}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm font-medium">
              <FormLabel>Handover Notes</FormLabel>
              <textarea
                className="input-field min-h-28"
                value={reviewSubmissionNote}
                onChange={(e) => setReviewSubmissionNote(e.target.value)}
                placeholder="Optional handover notes describing your work..."
              />
            </label>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setReviewModalOpen(false);
                  setReviewerEmployeeId('');
                  setReviewSubmissionNote('');
                }}
                disabled={pending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void submitForReview()}
                disabled={pending || !reviewerEmployeeId}
              >
                {pending ? 'Submitting...' : 'Send Request'}
              </button>
            </div>
          </div>
        </Modal>
      )}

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
            <div className="grid items-start gap-4 md:grid-cols-2">
            <div className="order-1 md:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Task</p>
              <p className="mt-1 text-sm text-slate-600">What needs to be done?</p>
            </div>
            <div className="order-3 md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Type</p>
              <p className="mt-1 text-sm text-slate-600">Is this active work or planned backlog work?</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(['normal', 'backlog'] as const).map((taskType) => (
                  <button
                    key={taskType}
                    type="button"
                    className={taskForm.taskType === taskType ? 'btn-primary !px-4 !py-2' : 'btn-secondary !px-4 !py-2'}
                    onClick={() => {
                      setTaskForm((current) => ({
                        ...current,
                        taskType,
                        backlogStatus: taskType === 'backlog' ? current.backlogStatus : 'pending',
                        assigneeEmployeeId: taskType === 'backlog' ? '' : current.assigneeEmployeeId
                      }));
                    }}
                  >
                    {taskType === 'normal' ? 'Normal task' : 'Backlog item'}
                  </button>
                ))}
              </div>
              {taskForm.taskType === 'backlog' ? (
                <div className="mt-4 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Backlog state</p>
                  <p className="mt-1 text-sm text-slate-600">Finalised items stay in Backlog until someone is assigned.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(['pending', 'finalised'] as const).map((backlogStatus) => (
                      <button
                        key={backlogStatus}
                        type="button"
                        className={taskForm.backlogStatus === backlogStatus ? 'btn-primary !px-4 !py-2' : 'btn-secondary !px-4 !py-2'}
                        onClick={() => setTaskForm((current) => ({ ...current, backlogStatus }))}
                      >
                        {labelize(backlogStatus)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="order-4 md:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Other details</p>
              <p className="mt-1 text-sm text-slate-600">Who owns it, when is it planned, and how important is it?</p>
            </div>
            <label className="order-2 space-y-2 text-sm font-medium">
              <FormLabel required>Project</FormLabel>
              <select className="input-field" value={taskForm.workspaceProjectId} onChange={(event) => {
                const project = workspace.workspaceProjects.find((item) => item.id === event.target.value);
                setTaskForm((current) => ({ ...current, workspaceProjectId: event.target.value, categoryId: project?.workCategories[0]?.id ?? '' }));
              }}>
                <option value="">Choose project</option>
                {workspace.workspaceProjects.map((project) => <option key={project.id} value={project.id}>{project.projectCode} · {project.name}</option>)}
              </select>
            </label>
            <label className="order-2 space-y-2 text-sm font-medium">
                  <FormLabel required={taskForm.taskType !== 'backlog'}>Category / Activity{taskForm.taskType === 'backlog' ? ' (optional)' : ''}</FormLabel>
              <select
                className="input-field"
                value={taskForm.categoryId}
                onChange={(event) => {
                  setTaskForm((current) => ({ ...current, categoryId: event.target.value }));
                }}
              >
                <option value="">Choose category</option>
                {selectedProjectCategories
                  .filter((category) => category.permissions.canCreateTask || Boolean(category.workspaceProjectId) || editingTask?.category?.id === category.id)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="order-4 space-y-2 text-sm font-medium">
              <FormLabel required={taskForm.taskType !== 'backlog'}>Assignee{taskForm.taskType === 'backlog' ? ' (optional)' : ''}</FormLabel>
              <select
                className="input-field"
                value={taskForm.assigneeEmployeeId}
                disabled={taskForm.taskType === 'backlog'}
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
            <label className="order-1 space-y-2 text-sm font-medium md:col-span-2">
              <FormLabel required>Task title</FormLabel>
              <input
                className="input-field"
                value={taskForm.title}
                onChange={(event) => {
                  setTaskForm((current) => ({ ...current, title: event.target.value }));
                }}
              />
            </label>
            <label className="order-1 space-y-2 text-sm font-medium md:col-span-2">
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
            {taskForm.taskType !== 'backlog' ? (
              <>
                <label className="order-4 space-y-2 text-sm font-medium">
                  <FormLabel>Start date</FormLabel>
                  <FormattedDateInput
                    className="input-field"value={taskForm.startDate}
                    onChange={(event) => {
                      setTaskForm((current) => ({ ...current, startDate: event.target.value }));
                    }}
                  />
                </label>
                <label className="order-4 space-y-2 text-sm font-medium">
                  <FormLabel>End date</FormLabel>
                  <FormattedDateInput
                    className="input-field"value={taskForm.dueDate}
                    onChange={(event) => {
                      setTaskForm((current) => ({ ...current, dueDate: event.target.value }));
                    }}
                  />
                </label>
              </>
            ) : null}
            <label className="order-4 space-y-2 text-sm font-medium">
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

      {backlogStartTask ? (
        <Modal
          title="Start this backlog item?"
          description="Starting it will assign the work to you and move it out of the Backlog permanently."
          variant="popup"
          onClose={() => setBacklogStartTask(null)}
        >
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-slate-900">{backlogStartTask.title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                This will assign the item to you, mark it as Finalised, and start it as an active task. You cannot return it to the Backlog afterward.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setBacklogStartTask(null)}>
                Keep in Backlog
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={pending}
                onClick={() => {
                  const task = backlogStartTask;
                  setBacklogStartTask(null);
                  void updateTaskStatusInline(task, 'in_progress', true);
                }}
              >
                {pending ? 'Starting...' : 'Start and assign to me'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {backlogFinalizeTask ? (
        <Modal
          title={backlogFinalizeTask.backlogStatus === 'pending' ? 'Finalise this backlog item?' : 'Move this backlog item to Pending?'}
          description="The item will remain in Backlog until it is assigned."
          variant="popup"
          onClose={() => setBacklogFinalizeTask(null)}
        >
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-slate-900">{backlogFinalizeTask.title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                This changes the backlog state to {backlogFinalizeTask.backlogStatus === 'pending' ? 'Finalised' : 'Pending'}. It will stay in Backlog until an assignee is selected.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setBacklogFinalizeTask(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" disabled={pending} onClick={() => { void finalizeBacklogTask(backlogFinalizeTask); }}>
                {pending ? 'Saving...' : backlogFinalizeTask.backlogStatus === 'pending' ? 'Finalise Backlog' : 'Move to Pending'}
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

      {completionModalOpen && completionTask && (
        <Modal
          title="Complete task and log time"
          description=""
          variant="popup"
          showHeaderClose={false}
          onClose={() => {
            setCompletionModalOpen(false);
            setCompletionTask(null);
            setCompletionLogDate(todayStr);
            setCompletionTimeMinutes('60');
            setCompletionNotes('');
            setEditingTask(null);
            setEditingTimeLogId(null);
          }}
        >
          <div className="space-y-4">
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Log date</FormLabel>
              <FormattedDateInput
                className="input-field"value={completionLogDate}
                onChange={(event) => setCompletionLogDate(event.target.value)}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Time Spent (minutes)</FormLabel>
              <input
                type="number"
                min="1"
                className="input-field"
                value={completionTimeMinutes}
                onChange={(e) => setCompletionTimeMinutes(e.target.value)}
                placeholder="Minutes spent (e.g. 60)"
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <FormLabel>Completion Notes / Description</FormLabel>
              <textarea
                className="input-field min-h-24"
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                placeholder="Describe what was completed..."
              />
            </label>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setCompletionModalOpen(false);
                  setCompletionTask(null);
                  setCompletionLogDate(todayStr);
                  setCompletionTimeMinutes('60');
                  setCompletionNotes('');
                  setEditingTask(null);
                  setEditingTimeLogId(null);
                }}
                disabled={pending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary !bg-emerald-600 hover:!bg-emerald-700 border-none text-white font-semibold"
                onClick={() => void submitCompletion()}
                disabled={pending || !completionLogDate || !completionTimeMinutes || Number(completionTimeMinutes) <= 0}
              >
                {pending ? 'Completing...' : 'Complete Task'}
              </button>
            </div>
          </div>
        </Modal>
      )}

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
          description={`${taskDetail.category?.name ?? 'No activity'} • ${taskDetail.assignee?.displayName ?? 'Unassigned'}`}
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Task type</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.taskType === 'backlog' ? 'Backlog item' : 'Normal task'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Backlog status</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.taskType === 'backlog' ? labelize(taskDetail.backlogStatus ?? 'pending') : 'Not applicable'}
                </p>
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
                <p className="section-label">End Date</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.dueDate ? formatDate(taskDetail.dueDate) : 'No end date'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Start Date</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.startDate ? formatDate(taskDetail.startDate) : 'No start date'}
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
                      {typeof entry.metadata.completionNote === 'string' && entry.metadata.completionNote ? (
                        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                          <span className="font-semibold text-slate-900">Completion note:</span>{' '}
                          {entry.metadata.completionNote}
                        </p>
                      ) : null}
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
