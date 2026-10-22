'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { DescriptionSelect } from '@/components/shared/description-select';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FormLabel,
  PageHeader
} from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { TenantDateFilterInput } from '@/components/shared/tenant-date-filter-input';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import { DateNavigator } from '@/components/shared/date-navigator';
import {
  formatDisplayDate,
  formatDisplayDateTime
} from '@/shared/config/date-display';
import { formatDateKeyInTimeZone } from '@/shared/config/timezone-date-time';
import {
  AlarmClock,
  Archive,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  ClipboardList,
  CircleX,
  Filter,
  Flame,
  LoaderCircle,
  Pause,
  Pencil,
  Play,
  Sparkles,
  Trash2,
  TriangleAlert
} from 'lucide-react';

type CategorySummary = {
  id: string;
  name: string;
  categoryColor?: string;
  categoryType: 'presales' | 'work';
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
  cycleNumber: number;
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
  estimatedMinutes: number | null;
  completedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  workspaceProjectId: string | null;
  taskType: 'normal' | 'bucket';
  bucketStatus: 'finalised' | null;
  originatedFromBucket: boolean;
  category: {
    id: string;
    name: string;
    categoryColor?: string;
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
  archivedTasks: TaskSummary[];
  taskPagination: {
    my: { page: number; pageSize: number; total: number; totalPages: number };
    archived: { page: number; pageSize: number; total: number; totalPages: number };
  };
  taskStats?: {
    dueTodayOrOverdue: number;
    urgentAndHigh: number;
    activeWork: number;
    holdTasks: number;
    reviewPending: number;
    completedTasks: number;
    totalCategories: number;
  };
  timeLoggedTasks: TaskSummary[];
  teamTasks: TaskSummary[];
  bucketTasks: TaskSummary[];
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
    categoryId: string | null;
    workspaceProjectId: string | null;
    assigneeName: string;
    description: string | null;
    taskStatus: string;
    startDate: string | null;
    dueDate: string | null;
    submittedAt: string;
    resolvedAt: string | null;
    status: string;
    submissionNote: string | null;
    hasUnreadConversation: boolean;
    reviewerName: string;
    submittedByName: string;
  }>;
  submittedReviews: Array<{
    id: string;
    taskId: string;
    title: string;
    priority: string;
    categoryName: string;
    categoryId: string | null;
    workspaceProjectId: string | null;
    assigneeName: string;
    description: string | null;
    taskStatus: string;
    startDate: string | null;
    dueDate: string | null;
    submittedAt: string;
    resolvedAt: string | null;
    status: string;
    submissionNote: string | null;
    hasUnreadConversation: boolean;
    reviewerName: string;
    submittedByName: string;
  }>;
  assignableEmployees: AssignableEmployee[];
  workspaceProjects: Array<{
    id: string;
    projectCode: string;
    name: string;
    client: { id: string; clientCode: string; displayName: string };
    members: Array<{
      employeeId: string;
      isDefaultMember: boolean;
      employee: { id: string; displayName: string; email: string };
    }>;
    workCategories: Array<{ id: string; name: string }>;
  }>;
};

type TaskPagePayload = {
  tasks: TaskSummary[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number } | null;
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
    if (trimmed.startsWith('-') || trimmed.startsWith('*') || trimmed.startsWith('\u2022')) {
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

const formatEstimatedMinutes = (minutes: number | null) =>
  minutes === null ? 'Not estimated' : formatMinutes(minutes);

const estimateVarianceLabel = (task: TaskBase) => {
  if (task.estimatedMinutes === null) return null;
  const variance = task.totalTimeLoggedMinutes - task.estimatedMinutes;
  if (variance === 0) return 'On estimate';
  return variance > 0
    ? `${formatMinutes(variance)} over`
    : `${formatMinutes(Math.abs(variance))} under`;
};

const taskPriorityOrder: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};

const taskStatusOrder: Record<string, number> = {
  in_progress: 0,
  awaiting_review: 1,
  on_hold: 2,
  pending: 3,
  completed: 4,
  cancelled: 5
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

const getTaskRibbonStyles = (task: { priority: string; status: string }) => {
  if (task.status === 'completed') {
    return {
      borderClass: 'border-l-emerald-600',
      ribbonClass: 'bg-emerald-600 text-white'
    };
  }

  if (task.status === 'awaiting_review' || task.status === 'review') {
    return {
      borderClass: 'border-l-blue-600',
      ribbonClass: 'bg-blue-600 text-white'
    };
  }

  if (task.priority === 'urgent') {
    return {
      borderClass: 'border-l-red-600',
      ribbonClass: 'bg-red-600 text-white'
    };
  }

  if (task.priority === 'high') {
    return {
      borderClass: 'border-l-red-600',
      ribbonClass: 'bg-red-600 text-white'
    };
  }

  if (task.priority === 'medium') {
    return {
      borderClass: 'border-l-orange-500',
      ribbonClass: 'bg-orange-500 text-white'
    };
  }

  return {
    borderClass: 'border-l-slate-400',
    ribbonClass: 'bg-slate-400 text-white'
  };
};

const getLatestReviewOutcome = (task: TaskSummary) => {
  if (task.status !== 'in_progress' || !task.reviews?.length) return null;
  const latestReview = task.reviews.slice().sort((left, right) => right.cycleNumber - left.cycleNumber)[0];
  return latestReview.status === 'approved' || latestReview.status === 'changes_requested'
    ? latestReview.status
    : null;
};

const getFriendlyDueDate = (dueDateStr: string | null, timeZone: string, completedAt: string | null = null) => {
  if (!dueDateStr) return 'No due date';
  const todayKey = formatDateKeyInTimeZone(new Date(), timeZone);
  const dueKey = formatDateKeyInTimeZone(new Date(dueDateStr), timeZone);
  const referenceKey = completedAt ? dateKeyInTimeZone(completedAt, timeZone) : todayKey;
  const dayNumber = (key: string) => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  const diffTime = dayNumber(dueKey) - dayNumber(referenceKey);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) {
    const days = Math.abs(diffDays);
    return completedAt
      ? `Completed ${days} day${days > 1 ? 's' : ''} late`
      : `Overdue by ${days} day${days > 1 ? 's' : ''}`;
  } else if (diffDays === 0) {
    return completedAt ? 'Completed on due date' : 'Due today';
  } else if (diffDays === 1) {
    return completedAt ? 'Completed early' : 'Due tomorrow';
  } else if (diffDays <= 7) {
    return completedAt ? 'Completed early' : `Due in ${diffDays} days`;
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
  scrollToTopKey?: string | null;
};

function Modal({
  title,
  description,
  children,
  onClose,
  panelClassName,
  variant = 'drawer',
  showHeaderClose = true,
  scrollToTopKey = null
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
      if (event.key === 'Escape' || event.key === 'Esc' || event.code === 'Escape') {
        event.preventDefault();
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

  useEffect(() => {
    if (scrollToTopKey !== null) {
      dialogRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [scrollToTopKey]);

  if (variant === 'popup') {
    return (
      <>
        <button type="button" className="app-drawer-backdrop" aria-label={`Close ${title}`} onClick={onClose} />
        <div className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6">
          <div className={panelClassName ?? 'relative z-[81] w-full max-w-lg max-h-[calc(100vh-3rem)] overflow-y-auto rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-2xl'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={(element) => { dialogRef.current = element; }}>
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

const urgentRibbonAnimation = `
  @keyframes urgent-ribbon-blink {
    0%, 100% {
      background-color: rgb(255 255 255);
      color: rgb(220 38 38);
    }
    50% {
      background-color: rgb(220 38 38);
      color: rgb(255 255 255);
    }
  }
`;

export function WorkManagementWorkspace({ initialData }: WorkManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initialData);
  const todayStr = useMemo(
    () => formatDateKeyInTimeZone(new Date(), workspace.timeZone),
    [workspace.timeZone]
  );
  const tomorrowStr = useMemo(() => {
    const tomorrow = new Date(`${todayStr}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  }, [todayStr]);
  const yesterdayStr = useMemo(() => {
    const yesterday = new Date(`${todayStr}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    return yesterday.toISOString().slice(0, 10);
  }, [todayStr]);
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const [activeView, setActiveView] = useState<'my' | 'bucket' | 'time' | 'review' | 'category' | 'archived'>('my');
  const [reviewScope, setReviewScope] = useState<'received' | 'sent'>('received');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [pendingReviewTaskId, setPendingReviewTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [timeLogProjectDraft, setTimeLogProjectDraft] = useState<string[]>([]);
  const [timeLogCategoryDraft, setTimeLogCategoryDraft] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [workDate, setWorkDate] = useState('');
  const [workDateInput, setWorkDateInput] = useState('');
  const [timeLogDate, setTimeLogDate] = useState(todayStr);
  const [timeLogRangeEnabled, setTimeLogRangeEnabled] = useState(false);
  const [timeLogFrom, setTimeLogFrom] = useState('');
  const [timeLogTo, setTimeLogTo] = useState('');
  const [timeLogFromInput, setTimeLogFromInput] = useState('');
  const [timeLogToInput, setTimeLogToInput] = useState('');
  const [timeLogRangeDraftEnabled, setTimeLogRangeDraftEnabled] = useState(false);
  const [timeLogFromDraft, setTimeLogFromDraft] = useState('');
  const [timeLogToDraft, setTimeLogToDraft] = useState('');
  const [timeLogFromDraftInput, setTimeLogFromDraftInput] = useState('');
  const [timeLogToDraftInput, setTimeLogToDraftInput] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [dueFromInput, setDueFromInput] = useState('');
  const [dueToInput, setDueToInput] = useState('');
  const [startFrom, setStartFrom] = useState('');
  const [startTo, setStartTo] = useState('');
  const [startFromInput, setStartFromInput] = useState('');
  const [startToInput, setStartToInput] = useState('');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskCloseConfirmationOpen, setTaskCloseConfirmationOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [completionLogDate, setCompletionLogDate] = useState(todayStr);
  const [completionTimeMinutes, setCompletionTimeMinutes] = useState('60');
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionTask, setCompletionTask] = useState<TaskBase | null>(null);
  const [bucketStartTask, setBucketStartTask] = useState<TaskBase | null>(null);
  const [bucketStartCategoryId, setBucketStartCategoryId] = useState('');

  const [editingCategory, setEditingCategory] = useState<CategorySummary | null>(null);
  const [editingTask, setEditingTask] = useState<TaskBase | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);
  const [viewingTimeLog, setViewingTimeLog] = useState<TaskDetail['timeLogs'][number] | null>(null);
  const [activeKebabTaskId, setActiveKebabTaskId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [priorityFilterPill, setPriorityFilterPill] = useState<'today' | 'all' |'overdue' | 'priority' | 'active' | 'hold' | 'review_pending' | 'today_overdue'>('today');
  const [loadingMoreTasks, setLoadingMoreTasks] = useState(false);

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
    categoryType: 'work' as 'presales' | 'work',
    description: '',
    shareWithDirectReports: false,
    workspaceProjectId: ''
  });
  const [taskForm, setTaskForm] = useState({
    taskType: 'normal' as 'normal' | 'bucket',
    clientId: '',
    workspaceProjectId: '',
    categoryId: '',
    title: '',
    description: '',
    assigneeEmployeeId: '',
    startDate: todayStr,
    dueDate: todayStr,
    estimatedMinutes: '',
    priority: 'medium'
  });
  const [taskTypeChangeReason, setTaskTypeChangeReason] = useState('');
  const [statusDraft, setStatusDraft] = useState('pending');
  const [statusReason, setStatusReason] = useState('');
  const [holdReason, setHoldReason] = useState('');
  const [holdLogDate, setHoldLogDate] = useState(todayStr);
  const [holdMinutes, setHoldMinutes] = useState('60');
  const [holdNotes, setHoldNotes] = useState('');
  const [reopenDueDate, setReopenDueDate] = useState('');
  const [timeLogForm, setTimeLogForm] = useState({
    logDate: todayStr,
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
  const taskListScrollRef = useRef<HTMLDivElement | null>(null);
  const selectedTaskIdRef = useRef<string | null>(null);
  const taskFocusAfterRefreshRef = useRef<string | null>(null);
  const taskScrollAfterRefreshRef = useRef<number | null>(null);
  const workspaceRequestInFlightRef = useRef<Promise<void> | null>(null);
  const loadMoreTasksInFlightRef = useRef<Promise<void> | null>(null);
  const priorityQueue = workspace.pendingReviews.slice(0, PRIORITY_QUEUE_LIMIT);
  const summaryCardBaseClass =
    'min-h-24 text-left rounded-[var(--radius-lg)] border-x border-b px-4 py-3 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between gap-1 relative overflow-hidden bg-white';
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

  useEffect(() => {
    selectedTaskIdRef.current = selectedTaskId;
  }, [selectedTaskId]);

  useEffect(() => {
    const taskIdToRestore = taskFocusAfterRefreshRef.current;
    const scrollTopToRestore = taskScrollAfterRefreshRef.current;
    if (!taskIdToRestore && scrollTopToRestore === null) return;

    const frame = requestAnimationFrame(() => {
      const taskList = taskListScrollRef.current;
      if (!taskList) return;

      if (scrollTopToRestore !== null) {
        taskList.scrollTop = scrollTopToRestore;
      }

      if (taskIdToRestore) {
        const taskRow = Array.from(
          taskList.querySelectorAll<HTMLElement>('[data-task-id]')
        ).find((element) => element.dataset.taskId === taskIdToRestore);
        taskRow?.focus({ preventScroll: true });
      }

      taskFocusAfterRefreshRef.current = null;
      taskScrollAfterRefreshRef.current = null;
    });

    return () => cancelAnimationFrame(frame);
  }, [workspace]);

  const loadWorkspace = useCallback(async (force = false) => {
    if (workspaceRequestInFlightRef.current) {
      if (!force) {
        return workspaceRequestInFlightRef.current;
      }
      await workspaceRequestInFlightRef.current;
    }
    const activeElement = document.activeElement;
    const focusedTaskId = activeElement instanceof HTMLElement
      ? activeElement.closest<HTMLElement>('[data-task-id]')?.dataset.taskId
      : undefined;
    const taskIdToRestore = focusedTaskId ?? selectedTaskIdRef.current;
    taskFocusAfterRefreshRef.current = taskIdToRestore ?? null;
    taskScrollAfterRefreshRef.current = taskListScrollRef.current?.scrollTop ?? null;
    const request = (async () => {
      setPending(true);
      try {
        const payload = await requestJson<WorkspacePayload>('/api/ess/work-management/workspace?taskPage=1&taskPageSize=10');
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

  const loadMoreTasks = useCallback(async () => {
    if ((activeView !== 'my' && activeView !== 'archived') || loadingMoreTasks || loadMoreTasksInFlightRef.current) {
      return;
    }

    const isArchived = activeView === 'archived';
    const pagination = isArchived ? workspace.taskPagination.archived : workspace.taskPagination.my;
    if (pagination.page >= pagination.totalPages) {
      return;
    }

    const request = (async () => {
      setLoadingMoreTasks(true);
      try {
        const nextPage = pagination.page + 1;
        const payload = await requestJson<TaskPagePayload>(
          `/api/ess/work-management/tasks?view=my&taskType=normal&dueState=all&includeArchived=${String(isArchived)}&activeFirst=${String(!isArchived)}&page=${String(nextPage)}&pageSize=${String(pagination.pageSize)}`
        );
        const nextPagination = payload.pagination;
        if (!nextPagination) return;
        setWorkspace((current) => {
          const mergeTasks = (existing: TaskSummary[]) => Array.from(
            new Map([...existing, ...payload.tasks].map((task) => [task.id, task])).values()
          );
          return {
            ...current,
            myTasks: isArchived ? current.myTasks : mergeTasks(current.myTasks),
            archivedTasks: isArchived ? mergeTasks(current.archivedTasks) : current.archivedTasks,
            taskPagination: {
              ...current.taskPagination,
              [isArchived ? 'archived' : 'my']: nextPagination
            }
          };
        });
        setPageError(null);
      } catch (loadError) {
        setPageError(loadError instanceof Error ? loadError.message : 'Unable to load more tasks');
      } finally {
        setLoadingMoreTasks(false);
      }
    })();
    loadMoreTasksInFlightRef.current = request;
    try {
      await request;
    } finally {
      if (loadMoreTasksInFlightRef.current === request) {
        loadMoreTasksInFlightRef.current = null;
      }
    }
  }, [activeView, loadingMoreTasks, workspace.taskPagination]);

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
    if (!workspace.taskStats) {
      void loadWorkspace(true);
    }
  }, [loadWorkspace, workspace.taskStats]);

  const isBucketView = activeView === 'bucket';
  const isTimeView = activeView === 'time';
  const isMyView = activeView === 'my';
  const isArchivedView = activeView === 'archived';
  const isCategoryView = activeView === 'category';
  const isReviewView = activeView === 'review';
  const setQuickTimeLogDate = (nextDate: string) => {
    setTimeLogRangeEnabled(false);
    setTimeLogFrom('');
    setTimeLogTo('');
    setTimeLogFromInput('');
    setTimeLogToInput('');
    setTimeLogDate(nextDate);
  };
  const timeLoggedTasks = useMemo(
    () => workspace.timeLoggedTasks ?? [],
    [workspace.timeLoggedTasks]
  );
  const activeTasks = isArchivedView
    ? workspace.archivedTasks.filter((task) => Boolean(task.archivedAt))
    : isTimeView
      ? timeLoggedTasks
      : isBucketView
        ? workspace.bucketTasks
        : workspace.myTasks;
  // Dates decide ordering and focused queues, but never hide overdue or undated work.
  const myTasks = activeTasks;
  const previousActiveViewRef = useRef(activeView);

  useEffect(() => {
    if (previousActiveViewRef.current !== activeView && (taskDetailOpen || taskDetail || selectedTaskId)) {
      setSelectedTaskId(null);
      setTaskDetail(null);
      setTaskDetailOpen(false);
      setTaskDetailLoading(false);
      setReviewerEmployeeId('');
    }
    previousActiveViewRef.current = activeView;
  }, [activeView, taskDetailOpen, taskDetail, selectedTaskId]);

  useEffect(() => {
    if (activeView !== 'review' || !pendingReviewTaskId) {
      return;
    }

    const taskId = pendingReviewTaskId;
    setPendingReviewTaskId(null);
    void loadTaskDetail(taskId);
  }, [activeView, pendingReviewTaskId]);

  useEffect(() => {
    if (taskDetail && taskDetail.reviewerOptions.length > 0 && !reviewerEmployeeId) {
      setReviewerEmployeeId(taskDetail.reviewerOptions[0].id);
    }
  }, [taskDetail, reviewerEmployeeId]);

  useEffect(() => {
    if (!selectedTaskId || !taskDetailOpen) {
      return;
    }

    const currentTaskExistsInActiveView = isReviewView
      ? [...workspace.reviewInbox, ...workspace.submittedReviews].some((review) => review.taskId === selectedTaskId)
      : myTasks.some((task) => task.id === selectedTaskId);
    if (!currentTaskExistsInActiveView) {
      setSelectedTaskId(null);
      setTaskDetail(null);
      setTaskDetailOpen(false);
      return;
    }

    void loadTaskDetail(selectedTaskId, false);
  }, [workspace, selectedTaskId, taskDetailOpen, myTasks, isReviewView]);

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = myTasks.filter((task) => {
      const isTerminal = task.status === 'completed' || task.status === 'cancelled';
      if (isMyView && statusFilter.length === 0 && isTerminal) {
        return false;
      }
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

      if (!isBucketView && categoryFilter.length > 0 && (!task.category?.id || !categoryFilter.includes(task.category.id))) {
        return false;
      }

      if (projectFilter.length > 0 && (!task.workspaceProjectId || !projectFilter.includes(task.workspaceProjectId))) {
        return false;
      }

      if (!isTimeView && !isBucketView && statusFilter.length > 0) {
        if (!statusFilter.includes(task.status)) {
          return false;
        }
      }

      // Bucket items are a separate queue and should not be filtered by the
      // normal task work-date filter. They are not required to have a time log
      // for today, so applying `workDate` here makes the bucket count disagree
      // with the rendered list.
      const selectedTimeLogDate = isTimeView ? timeLogDate : isBucketView ? '' : workDate;
      if (selectedTimeLogDate && (!isTimeView || !timeLogRangeEnabled)) {
        const workedOnSelectedDate = task.workLogEntries.some(
          (entry) => dateKeyInTimeZone(entry.logDate, workspace.timeZone) === selectedTimeLogDate
        );
        if (!workedOnSelectedDate) {
          return false;
        }
      }

      if (isTimeView && timeLogRangeEnabled) {
        const rangeStart = timeLogFrom;
        const rangeEnd = timeLogTo;
        const hasLogInSelectedRange = task.workLogEntries.some((entry) => {
          const logDate = dateKeyInTimeZone(entry.logDate, workspace.timeZone);
          return (!rangeStart || logDate >= rangeStart) && (!rangeEnd || logDate <= rangeEnd);
        });
        if (!hasLogInSelectedRange) {
          return false;
        }
      }

      if (isMyView && !isBucketView && (startFrom || dueTo)) {
        const rangeStart = startFrom || dueTo;
        const rangeEnd = dueTo || startFrom;
        const taskStart = task.startDate
          ? dateKeyInTimeZone(task.startDate, workspace.timeZone)
          : task.dueDate
            ? dateKeyInTimeZone(task.dueDate, workspace.timeZone)
            : null;
        const taskEnd = task.dueDate
          ? dateKeyInTimeZone(task.dueDate, workspace.timeZone)
          : task.startDate
            ? dateKeyInTimeZone(task.startDate, workspace.timeZone)
            : null;

        if (!taskStart && !taskEnd) {
          return false;
        }
        if (rangeStart && taskEnd && taskEnd < rangeStart) {
          return false;
        }
        if (rangeEnd && taskStart && taskStart > rangeEnd) {
          return false;
        }
      }

      // Quick Filter Pills logic
      if (isMyView && priorityFilterPill === 'priority') {
        if (task.priority !== 'urgent' && task.priority !== 'high') return false;
        const dueDateKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        if (!dueDateKey || dueDateKey < todayStr || dueDateKey > tomorrowStr) return false;
      } else if (isMyView && priorityFilterPill === 'today') {
        const taskStartDate = task.startDate
          ? dateKeyInTimeZone(task.startDate, workspace.timeZone)
          : task.dueDate
            ? dateKeyInTimeZone(task.dueDate, workspace.timeZone)
            : null;
        const taskEndDate = task.dueDate
          ? dateKeyInTimeZone(task.dueDate, workspace.timeZone)
          : task.startDate
            ? dateKeyInTimeZone(task.startDate, workspace.timeZone)
            : null;
        if (!taskStartDate || !taskEndDate || taskStartDate > todayStr || taskEndDate < todayStr) return false;
      } else if (isMyView && priorityFilterPill === 'overdue') {
        if (!task.dueDate || dateKeyInTimeZone(task.dueDate, workspace.timeZone) >= todayStr) return false;
        if (task.status === 'completed' || task.status === 'cancelled') return false;
      } else if (isMyView && priorityFilterPill === 'active') {
        if (task.status !== 'pending' && task.status !== 'in_progress') return false;
      } else if (isMyView && priorityFilterPill === 'hold') {
        if (task.status !== 'on_hold') return false;
      } else if (isMyView && priorityFilterPill === 'review_pending') {
        if (task.status !== 'awaiting_review') return false;
      } else if (isMyView && priorityFilterPill === 'today_overdue') {
        const dueDateKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        const taskStartDate = task.startDate
          ? dateKeyInTimeZone(task.startDate, workspace.timeZone)
          : dueDateKey;
        const taskEndDate = dueDateKey ?? taskStartDate;
        const isToday = Boolean(
          taskStartDate && taskEndDate && taskStartDate <= todayStr && taskEndDate >= todayStr
        );
        const isOverdue = Boolean(dueDateKey && dueDateKey < todayStr);
        if (!isToday && !isOverdue) return false;
        if (task.status === 'completed' || task.status === 'cancelled') return false;
      }

      return true;
    });

    // Keep My To-Do in planning order: overdue, today, tomorrow, upcoming, then undated.
    return result.sort((a, b) => {
      if (a.status === 'completed' && b.status === 'completed') {
        const completedAtA = a.completedAt ? new Date(a.completedAt).getTime() : 0;
        const completedAtB = b.completedAt ? new Date(b.completedAt).getTime() : 0;
        if (completedAtA !== completedAtB) {
          return completedAtB - completedAtA;
        }
      }

      const dueBucket = (task: TaskBase) => {
        if (!task.dueDate) return 4;
        const dueDateKey = dateKeyInTimeZone(task.dueDate, workspace.timeZone);
        if (dueDateKey < todayStr) return 0;
        if (dueDateKey === todayStr) return 1;
        if (dueDateKey === tomorrowStr) return 2;
        return 3;
      };
      const dueBucketDifference = dueBucket(a) - dueBucket(b);
      if (dueBucketDifference !== 0) {
        return dueBucketDifference;
      }

      const priorityDifference = (taskPriorityOrder[a.priority] ?? 99) - (taskPriorityOrder[b.priority] ?? 99);
      if (priorityDifference !== 0) {
        return priorityDifference;
      }

      const statusDifference = (taskStatusOrder[a.status] ?? 99) - (taskStatusOrder[b.status] ?? 99);
      if (statusDifference !== 0) {
        return statusDifference;
      }

      const dueDateDifference = (a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER)
        - (b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER);
      if (dueDateDifference !== 0) {
        return dueDateDifference;
      }

      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [myTasks, categoryFilter, dueFrom, dueTo, projectFilter, search, statusFilter, workDate, timeLogDate, timeLogRangeEnabled, timeLogFrom, timeLogTo, priorityFilterPill, todayStr, yesterdayStr, tomorrowStr, startFrom, startTo, workspace.timeZone, isBucketView, isTimeView, isMyView]);

  const visibleTasks = filteredTasks;

  // Auto-select on load is disabled to show a friendly placeholder instruction screen.

  const workedMinutesForSelectedDate = (task: TaskBase) => {
    const selectedDate = isTimeView ? timeLogDate : workDate;
    const rangeStart = isTimeView && timeLogRangeEnabled ? timeLogFrom : selectedDate;
    const rangeEnd = isTimeView && timeLogRangeEnabled ? timeLogTo : selectedDate;

    return rangeStart || rangeEnd
      ? task.workLogEntries.reduce(
          (total, entry) => {
            const logDate = dateKeyInTimeZone(entry.logDate, workspace.timeZone);
            return (!rangeStart || logDate >= rangeStart) && (!rangeEnd || logDate <= rangeEnd)
            ? total + entry.minutesSpent
            : total;
          },
          0
        )
      : task.totalTimeLoggedMinutes;
  };

  const workedOnDateLabel = (task: TaskBase) => {
    const matchingEntries = workDate
      ? task.workLogEntries.filter((entry) => dateKeyInTimeZone(entry.logDate, workspace.timeZone) === workDate)
      : task.workLogEntries;
    const latestEntry = matchingEntries
      .slice()
      .sort((left, right) => right.logDate.localeCompare(left.logDate))[0];
    return latestEntry ? formatDate(latestEntry.logDate) : 'No work date';
  };

  const latestWorkLogDate = (task: TaskBase) => {
    const latestEntry = task.workLogEntries
      .slice()
      .sort((left, right) => new Date(right.logDate).getTime() - new Date(left.logDate).getTime())[0];
    return latestEntry?.logDate ?? null;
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

  useEffect(() => {
    if (projectFilter.length === 0) {
      return;
    }

    const visibleCategoryIds = new Set(
      workspace.categories
        .filter((category) => category.workspaceProjectId && projectFilter.includes(category.workspaceProjectId))
        .map((category) => category.id)
    );
    setCategoryFilter((current) => current.filter((categoryId) => visibleCategoryIds.has(categoryId)));
  }, [projectFilter, workspace.categories]);

  useEffect(() => {
    if (!isTimeView || timeLogProjectDraft.length === 0) {
      return;
    }

    const visibleCategoryIds = new Set(
      workspace.categories
        .filter((category) => category.workspaceProjectId && timeLogProjectDraft.includes(category.workspaceProjectId))
        .map((category) => category.id)
    );
    setTimeLogCategoryDraft((current) => current.filter((categoryId) => visibleCategoryIds.has(categoryId)));
  }, [isTimeView, timeLogProjectDraft, workspace.categories]);

  const reviewSearch = search.trim().toLowerCase();
  const matchesReviewFilters = (review: WorkspacePayload['reviewInbox'][number]) => {
    if (projectFilter.length > 0 && (!review.workspaceProjectId || !projectFilter.includes(review.workspaceProjectId))) return false;
    if (categoryFilter.length > 0 && (!review.categoryId || !categoryFilter.includes(review.categoryId))) return false;
    if (statusFilter.length > 0 && !statusFilter.includes(review.taskStatus)) return false;
    const dueDateKey = review.dueDate ? dateKeyInTimeZone(review.dueDate, workspace.timeZone) : null;
    const startDateKey = review.startDate ? dateKeyInTimeZone(review.startDate, workspace.timeZone) : null;
    if (dueFrom && (!dueDateKey || dueDateKey < dueFrom)) return false;
    if (dueTo && (!dueDateKey || dueDateKey > dueTo)) return false;
    if (startFrom && (!startDateKey || startDateKey < startFrom)) return false;
    if (startTo && (!startDateKey || startDateKey > startTo)) return false;
    if (priorityFilterPill === 'priority' && (review.priority !== 'urgent' && review.priority !== 'high')) return false;
    if (priorityFilterPill === 'today' && dueDateKey !== todayStr) return false;
    if (priorityFilterPill === 'overdue' && (!dueDateKey || dueDateKey >= todayStr)) return false;
    if (priorityFilterPill === 'active' && review.taskStatus !== 'pending' && review.taskStatus !== 'in_progress') return false;
    return true;
  };
  const receivedReviews = useMemo(
    () => workspace.reviewInbox.filter((review) =>
      [review.title, review.categoryName, review.assigneeName, review.submittedByName, review.status]
        .join(' ')
        .toLowerCase()
        .includes(reviewSearch) && matchesReviewFilters(review)
    ),
    [reviewSearch, workspace.reviewInbox, matchesReviewFilters]
  );
  const sentReviews = useMemo(
    () => workspace.submittedReviews.filter((review) =>
      [review.title, review.categoryName, review.assigneeName, review.reviewerName, review.status]
        .join(' ')
        .toLowerCase()
        .includes(reviewSearch) && matchesReviewFilters(review)
    ),
    [reviewSearch, workspace.submittedReviews, matchesReviewFilters]
  );

  const selectedProjectCategories = useMemo(() => {
    const selectedProjectIds = taskForm.workspaceProjectId
      ? [taskForm.workspaceProjectId]
      : workspace.workspaceProjects
        .filter((project) => project.client.id === taskForm.clientId)
        .map((project) => project.id);
    if (selectedProjectIds.length === 0) return [];
    return workspace.categories.filter((category) =>
      Boolean(category.workspaceProjectId && selectedProjectIds.includes(category.workspaceProjectId))
    );
  }, [taskForm.clientId, taskForm.workspaceProjectId, workspace.categories, workspace.workspaceProjects]);

  const availableTaskClients = useMemo(() => {
    const clients = new Map<string, { id: string; clientCode: string; displayName: string }>();
    workspace.workspaceProjects.forEach((project) => clients.set(project.client.id, project.client));
    return [...clients.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [workspace.workspaceProjects]);

  const availableTaskProjects = useMemo(() => {
    if (!taskForm.clientId) return workspace.workspaceProjects;
    return workspace.workspaceProjects.filter((project) => project.client.id === taskForm.clientId);
  }, [taskForm.clientId, workspace.workspaceProjects]);

  const availableTaskAssignees = useMemo(() => {
    const project = workspace.workspaceProjects.find((item) => item.id === taskForm.workspaceProjectId);
    return project?.members ?? [];
  }, [taskForm.workspaceProjectId, workspace.workspaceProjects]);

  const defaultAssigneeForProject = useCallback(
    (workspaceProjectId: string, fallback = '') => {
      if (!workspaceProjectId) return '';
      const project = workspace.workspaceProjects.find((item) => item.id === workspaceProjectId);
      return project?.members.some((member) => member.employee.id === workspace.currentEmployee.id)
        ? workspace.currentEmployee.id
        : fallback;
    },
    [workspace.currentEmployee.id, workspace.workspaceProjects]
  );

  const bucketStartCategories = useMemo(() => {
    if (!bucketStartTask?.workspaceProjectId) return [];
    const project = workspace.workspaceProjects.find((item) => item.id === bucketStartTask.workspaceProjectId);
    if (!project) return [];
    return project.workCategories
      .map((option) => workspace.categories.find((category) => category.id === option.id))
      .filter((category): category is CategorySummary => Boolean(category));
  }, [bucketStartTask, workspace.categories, workspace.workspaceProjects]);

  const taskStats = useMemo(() => {
    if (workspace.taskStats) return workspace.taskStats;

    const currentTasks = workspace.myTasks;
    return {
      dueTodayOrOverdue: currentTasks.filter((task) => {
        if (task.status === 'completed' || task.status === 'cancelled') return false;
        const dueKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        const startKey = task.startDate
          ? dateKeyInTimeZone(task.startDate, workspace.timeZone)
          : dueKey;
        const endKey = dueKey ?? startKey;
        return Boolean(
          (dueKey && dueKey < todayStr)
          || (startKey && endKey && startKey <= todayStr && endKey >= todayStr)
        );
      }).length,
      urgentAndHigh: currentTasks.filter((task) => {
        if (task.status === 'completed' || task.status === 'cancelled') return false;
        const dueKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        return (task.priority === 'urgent' || task.priority === 'high')
          && Boolean(dueKey && dueKey >= todayStr && dueKey <= tomorrowStr);
      }).length,
      activeWork: currentTasks.filter((task) => task.status === 'pending' || task.status === 'in_progress').length,
      holdTasks: currentTasks.filter((task) => task.status === 'on_hold').length,
      reviewPending: currentTasks.filter((task) => task.status === 'awaiting_review').length,
      completedTasks: currentTasks.filter((task) => task.status === 'completed').length,
      totalCategories: workspace.categories.length
    };
  }, [todayStr, tomorrowStr, workspace.categories.length, workspace.myTasks, workspace.taskStats, workspace.timeZone]);

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: '',
      categoryType: 'work',
      description: '',
      shareWithDirectReports: workspace.currentEmployee.directReportsCount > 0,
      workspaceProjectId: ''
    });
  };

  const resetTaskForm = () => {
    setEditingTask(null);
    setTaskTypeChangeReason('');
    setTaskForm({
      taskType: 'normal',
      clientId: '',
      workspaceProjectId: '',
      categoryId: '',
      title: '',
      description: '',
      assigneeEmployeeId: '',
       startDate: todayStr,
       dueDate: todayStr,
      estimatedMinutes: '',
      priority: 'medium'
    });
  };

  const requestTaskModalClose = () => {
    if (!taskModalOpen) {
      return;
    }

    setTaskCloseConfirmationOpen(true);
  };

  const confirmTaskModalClose = () => {
    setTaskCloseConfirmationOpen(false);
    setTaskModalOpen(false);
    resetTaskForm();
  };

  useEffect(() => {
    if (!taskModalOpen) {
      return;
    }

    const handleTaskEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Esc' && event.code !== 'Escape') {
        return;
      }

      event.preventDefault();
      setTaskCloseConfirmationOpen(true);
    };

    document.addEventListener('keydown', handleTaskEscape);
    return () => {
      document.removeEventListener('keydown', handleTaskEscape);
    };
  }, [taskModalOpen]);

  const openCategoryModal = (category: CategorySummary) => {
    clearSurfaceFeedback('category');
    setEditingCategory(category);
    setCategoryForm({
      name: category.name,
      categoryType: category.categoryType,
      description: category.description ?? '',
      shareWithDirectReports: category.shareWithDirectReports,
      workspaceProjectId: category.workspaceProjectId ?? ''
    });
    setCategoryModalOpen(true);
  };

  const openTaskModal = (task?: TaskBase) => {
    clearSurfaceFeedback('task');
    if (task) {
      setEditingTask(task);
      setTaskTypeChangeReason('');
      setTaskForm({
        taskType: task.taskType,
        clientId: task.workspaceProjectId
          ? (workspace.workspaceProjects.find((project) => project.id === task.workspaceProjectId)?.client.id ?? '')
          : '',
        workspaceProjectId: task.workspaceProjectId ?? '',
        categoryId: task.category?.id ?? '',
        title: task.title,
        description: task.description ?? '',
        assigneeEmployeeId: task.assignee.employeeId,
        startDate: task.startDate ? dateKeyInTimeZone(task.startDate, workspace.timeZone) : '',
        dueDate: task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : '',
        estimatedMinutes: task.estimatedMinutes === null ? '' : String(task.estimatedMinutes),
        priority: task.priority
      });
    } else {
      resetTaskForm();
    }
    setTaskModalOpen(true);
  };

  const submitCategory = async () => {
    if (!categoryForm.name.trim()) {
      setSurfaceError('category', 'Category name is required.');
      return;
    }
    if (!categoryForm.workspaceProjectId) {
      setSurfaceError('category', 'Workspace project is required.');
      return;
    }
    if (!editingCategory) {
      setSurfaceError('category', 'Create categories from the workspace project page.');
      return;
    }
    setPending(true);
    clearSurfaceFeedback('category');
    try {
      await requestJson(`/api/ess/work-management/categories/${editingCategory.id}`, {
        method: 'PATCH',
        body: JSON.stringify(categoryForm)
      });
      await loadWorkspace();
      setSurfaceSuccess('category', 'Category updated.', () => {
        setCategoryModalOpen(false);
        resetCategoryForm();
      });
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
      const taskPayload = {
        ...taskForm,
        estimatedMinutes: taskForm.estimatedMinutes.trim() ? Number(taskForm.estimatedMinutes) : null
      };
      if (taskForm.taskType !== 'bucket') {
        if (!taskForm.dueDate) {
          throw new Error('Due date is required.');
        }
        if (taskForm.startDate && taskForm.startDate > taskForm.dueDate) {
          throw new Error('Start date cannot be after due date.');
        }
      }

      const movingInProgressTaskToBucket = Boolean(
        editingTask &&
        editingTask.taskType !== 'bucket' &&
        taskForm.taskType === 'bucket' &&
        editingTask.status === 'in_progress'
      );
      if (movingInProgressTaskToBucket && !taskTypeChangeReason.trim()) {
        throw new Error('Please provide a reason before moving an in-progress task to the bucket.');
      }

      if (!editingTask && taskForm.taskType === 'bucket') {
        if (!taskForm.workspaceProjectId || !taskForm.title.trim()) {
          throw new Error('Bucket items require a title and project. Activity is optional.');
        }
        await requestJson('/api/ess/work-management/tasks', {
          method: 'POST',
          body: JSON.stringify({
            taskType: 'bucket',
            workspaceProjectId: taskForm.workspaceProjectId,
            title: taskForm.title,
            description: taskForm.description,
            priority: taskForm.priority,
          })
        });
        await loadWorkspace(true);
        setSurfaceSuccess('task', 'Bucket item added.', () => {
          setTaskModalOpen(false);
          resetTaskForm();
        });
        return;
      }

      if (editingTask) {
        await requestJson(`/api/ess/work-management/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...taskPayload,
            reason: taskTypeChangeReason.trim() || null
          })
        });
        await loadWorkspace(true);
        if (selectedTaskId === editingTask.id) {
          await loadTaskDetail(editingTask.id, false);
        }
        setSurfaceSuccess('task', 'Task updated.', () => {
          setTaskModalOpen(false);
          resetTaskForm();
        });
      } else {
        const createdPayload = await requestJson<{ task: TaskSummary }>('/api/ess/work-management/tasks', {
          method: 'POST',
          body: JSON.stringify(taskPayload)
        });
        setActiveView('my');
        setPriorityFilterPill('all');
        await loadWorkspace(true);
        if (createdPayload.task.taskType === 'normal' && createdPayload.task.assignee.employeeId === workspace.currentEmployee.id) {
          setWorkspace((current) => ({
            ...current,
            myTasks: current.myTasks.some((task) => task.id === createdPayload.task.id)
              ? current.myTasks
              : [createdPayload.task, ...current.myTasks]
          }));
        }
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
    setStatusDraft(task.status === 'completed' ? 'in_progress' : task.status);
    setStatusReason('');
    const parsedDueDate = task.dueDate ? new Date(task.dueDate) : null;
    setReopenDueDate(parsedDueDate && !Number.isNaN(parsedDueDate.getTime())
      ? formatDateKeyInTimeZone(parsedDueDate, workspace.timeZone)
      : '');
    clearSurfaceFeedback('status');
    setStatusModalOpen(true);
  };

  const openHoldModal = (task: TaskBase) => {
    setEditingTask(task);
    setHoldReason('');
    setHoldLogDate(todayStr);
    setHoldMinutes('60');
    setHoldNotes('');
    setPageError(null);
    setHoldModalOpen(true);
  };

  const submitHold = async () => {
    if (!editingTask || !holdReason.trim() || !holdLogDate || !holdMinutes || Number(holdMinutes) < 1) {
      setPageError('Work date, time spent, and pause reason are required.');
      return;
    }

    setPending(true);
    setPageError(null);
    try {
      await requestJson(`/api/ess/work-management/tasks/${editingTask.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'on_hold', reason: holdReason.trim(), logDate: holdLogDate, minutesSpent: Number(holdMinutes), notes: holdNotes.trim() || null })
      });
      const taskId = editingTask.id;
      setHoldModalOpen(false);
      setEditingTask(null);
      setHoldReason('');
      setHoldLogDate(todayStr);
      setHoldMinutes('60');
      setHoldNotes('');
      await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to pause task');
    } finally {
      setPending(false);
    }
  };

  const submitStatus = async () => {
    if (!editingTask) {
      return;
    }

    const isReopeningCompletedTask = editingTask.status === 'completed' && statusDraft === 'in_progress';
    if (isReopeningCompletedTask && !statusReason.trim()) {
      setSurfaceError('status', 'Please provide a reason for reopening this task.');
      return;
    }
    if (isReopeningCompletedTask && !reopenDueDate) {
      setSurfaceError('status', 'Please provide the new end date for the reopened task.');
      return;
    }

    setPending(true);
    clearSurfaceFeedback('status');
    try {
      await requestJson(`/api/ess/work-management/tasks/${editingTask.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: statusDraft,
          reason: statusReason.trim() || null,
          ...(isReopeningCompletedTask ? { dueDate: reopenDueDate } : {})
        })
      });
      await loadWorkspace();
      if (selectedTaskId === editingTask.id) {
        await loadTaskDetail(editingTask.id, false);
      }
      setSurfaceSuccess('status', 'Task status updated.', () => {
        setStatusModalOpen(false);
        setEditingTask(null);
        setStatusReason('');
        setReopenDueDate('');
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

  const updateTaskStatusInline = async (
    task: TaskBase,
    newStatus: string,
    confirmedBucketStart = false,
    categoryId?: string
  ) => {
    if (newStatus === 'in_progress' && task.taskType === 'bucket' && !confirmedBucketStart) {
      setBucketStartTask(task);
      setBucketStartCategoryId(task.category?.id ?? '');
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
          status: newStatus,
          ...(categoryId ? { categoryId } : {})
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

  const decideReview = async (reviewId: string, action: 'approve' | 'request-changes', decisionNote: string) => {
    if (!taskDetail) return;
    setPending(true);
    try {
      await requestJson(`/api/ess/work-management/tasks/${taskDetail.id}/${reviewId}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ decisionNote: decisionNote.trim() || null })
      });
      await Promise.all([loadTaskDetail(taskDetail.id, false), loadWorkspace()]);
      setReviewComment('');
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to update review');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <style jsx global>{urgentRibbonAnimation}</style>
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
              <button key={review.id} type="button" className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left" onClick={() => { setReviewScope('received'); setPendingReviewTaskId(review.taskId); setActiveView('review'); }}>
                <span>
                  <span className="block font-semibold text-slate-900">Review: {review.title}</span>
                  <span className="mt-1 block text-xs text-slate-600">{review.categoryName} | {review.assigneeName} | submitted {formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</span>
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
                setProjectFilter([]);
                setCategoryFilter([]);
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
              }}
            >
              My Tasks
            </button>
            <button
              type="button"
              className={
                activeView === 'archived'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('archived');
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
              Archived {workspace.archivedTasks.filter((task) => Boolean(task.archivedAt)).length ? `(${String(workspace.archivedTasks.filter((task) => Boolean(task.archivedAt)).length)})` : ''}
            </button>
            <button
              type="button"
              className={
                activeView === 'bucket'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('bucket');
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
                setWorkDate(todayStr);
                setWorkDateInput(formatDisplayDate(todayStr, '', dateDisplaySettings));
                setPriorityFilterPill('all');
                setShowFilters(false);
              }}
            >
              Bucket {workspace.bucketTasks.length ? `(${String(workspace.bucketTasks.length)})` : ''}
            </button>
            <button
              type="button"
              className={
                activeView === 'time'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('time');
                setSearch('');
                setCategoryFilter([]);
                setProjectFilter([]);
                setTimeLogCategoryDraft([]);
                setTimeLogProjectDraft([]);
                setTimeLogRangeDraftEnabled(false);
                setTimeLogFromDraft('');
                setTimeLogToDraft('');
                setTimeLogFromDraftInput('');
                setTimeLogToDraftInput('');
                setStatusFilter([]);
                setDueFrom('');
                setDueTo('');
                setDueFromInput('');
                setDueToInput('');
                setStartFrom('');
                setStartTo('');
                setStartFromInput('');
                setStartToInput('');
                setTimeLogDate(todayStr);
                setPriorityFilterPill('all');
                setTimeLogRangeEnabled(false);
                setTimeLogFrom('');
                setTimeLogTo('');
                setTimeLogFromInput('');
                setTimeLogToInput('');
                setShowFilters(false);
              }}
            >
              Time Logged {timeLoggedTasks.length ? `(${String(timeLoggedTasks.length)})` : ''}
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
                setPriorityFilterPill('all');
              }}
            >
              Reviews & Approvals {workspace.pendingReviews.length ? `(${String(workspace.pendingReviews.length)})` : ''}
            </button>
          </div>
        </div>

        <div className={isReviewView ? '' : isMyView ? 'surface-card p-3 md:p-4' : 'surface-card p-5 md:p-6'}>
          {isTimeView ? (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="section-label">Work summary</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">Time logged</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-600">
                  Tasks with recorded time across your accessible projects.
                </p>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-blue-50 px-5 py-3 text-right">
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Total time</p>
                <p className="mt-1 text-2xl font-bold text-blue-950">
                  {formatMinutes(filteredTasks.reduce((total, task) => total + workedMinutesForSelectedDate(task), 0))}
                </p>
              </div>
            </div>
           ) : isBucketView ? (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="section-label">Planned work</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">Bucket items</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-600">
                  Bucket items use the same task list and detail view as active work. They remain here until they are assigned.
                </p>
              </div>
                <span className="status-pill-warning">Bucket</span>
            </div>
           ) : isArchivedView ? (
             <div className="flex flex-wrap items-start justify-between gap-4">
               <div>
                 <p className="section-label">Task history</p>
                 <h2 className="mt-1 text-xl font-semibold text-slate-900">Archived tasks</h2>
                 <p className="mt-1 max-w-2xl text-sm text-slate-600">
                   Tasks you have archived. Archived work is read-only from this view.
                 </p>
               </div>
               <span className="status-pill-neutral">{workspace.archivedTasks.length}</span>
             </div>
           ) : isReviewView ? (
            null
          ) : isCategoryView ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                <p className="text-sm font-semibold text-slate-700">Total Categories</p>
                <p className="mt-4 text-3xl font-bold text-slate-950">{taskStats.totalCategories}</p>
              </div>
              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                <p className="text-sm font-semibold text-slate-700">Shared To Reports</p>
                <p className="mt-4 text-3xl font-bold text-slate-950">
                  {filteredCategories.filter((category) => category.shareWithDirectReports).length}
                </p>
              </div>
              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                <p className="text-sm font-semibold text-slate-700">Editable</p>
                <p className="mt-4 text-3xl font-bold text-slate-950">
                  {filteredCategories.filter((category) => category.permissions.canEdit).length}
                </p>
              </div>
              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-6 py-5">
                <p className="text-sm font-semibold text-slate-700">Visible To Me</p>
                <p className="mt-4 text-3xl font-bold text-slate-950">{filteredCategories.length}</p>
              </div>
            </div>
          ) : (
            <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setStatusFilter([]);
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setTimeLogProjectDraft([]);
                  setTimeLogCategoryDraft([]);
                  setStartFrom('');
                  setStartTo('');
                  setStartFromInput('');
                  setStartToInput('');
                  setWorkDate('');
                  setWorkDateInput('');
                  setPriorityFilterPill('today_overdue');
                  setSearch('');
                }}
                className={`${summaryCardBaseClass} border-t-[3px] border-t-blue-500 ${priorityFilterPill === 'today_overdue' ? `${summaryCardActiveClass} ring-blue-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-blue-600 ${priorityFilterPill === 'today_overdue' ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-[10px] leading-tight font-semibold uppercase tracking-wider flex items-center justify-between ${priorityFilterPill === 'today_overdue' ? 'text-white/80' : 'text-slate-500'}`}>
                    <span>Today &amp; Overdue</span>
                    <Clock3 aria-hidden="true" className={`h-4 w-4 ${priorityFilterPill === 'today_overdue' ? 'text-white/70' : 'text-slate-400'}`} />
                  </p>
                  <p className={`mt-1 text-2xl leading-none font-extrabold ${priorityFilterPill === 'today_overdue' ? 'text-white' : 'text-slate-900'}`}>{taskStats.dueTodayOrOverdue}</p>
                </div>
                <span className={`relative z-10 text-[9px] leading-tight font-semibold mt-1 flex items-center gap-1 ${priorityFilterPill === 'today_overdue' ? 'text-white/90' : 'text-blue-600'}`}><CalendarDays aria-hidden="true" className="h-3 w-3" /> Priority Action Needed</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setStartFrom('');
                  setStartTo('');
                  setStartFromInput('');
                  setStartToInput('');
                  setWorkDate('');
                  setWorkDateInput('');
                  setPriorityFilterPill('review_pending');
                  setSearch('');
                  setStatusFilter(['awaiting_review']);
                }}
                className={`${summaryCardBaseClass} border-t-[3px] border-t-violet-500 ${priorityFilterPill === 'review_pending' || statusFilter.includes('awaiting_review') ? `${summaryCardActiveClass} ring-violet-200` : 'border-violet-200/80 bg-violet-50/20 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-violet-600 ${priorityFilterPill === 'review_pending' || statusFilter.includes('awaiting_review') ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-[10px] leading-tight font-semibold uppercase tracking-wider ${priorityFilterPill === 'review_pending' || statusFilter.includes('awaiting_review') ? 'text-white/80' : 'text-violet-700'}`}>Review Pending</p>
                  <p className={`mt-1 text-2xl leading-none font-extrabold ${priorityFilterPill === 'review_pending' || statusFilter.includes('awaiting_review') ? 'text-white' : 'text-violet-950'}`}>{taskStats.reviewPending}</p>
                </div>
                <span className={`relative z-10 text-[9px] leading-tight font-semibold mt-1 ${priorityFilterPill === 'review_pending' || statusFilter.includes('awaiting_review') ? 'text-white/90' : 'text-violet-600'}`}>Tasks awaiting review</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setStatusFilter([]);
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setTimeLogProjectDraft([]);
                  setTimeLogCategoryDraft([]);
                  setStartFrom('');
                  setStartTo('');
                  setStartFromInput('');
                  setStartToInput('');
                  setWorkDate('');
                  setWorkDateInput('');
                  setPriorityFilterPill('priority');
                  setSearch('');
                }}
                className={`${summaryCardBaseClass} border-t-[3px] border-t-red-500 ${priorityFilterPill === 'priority' ? `${summaryCardActiveClass} ring-red-200` : 'border-red-200/80 bg-red-50/20 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-red-600 ${priorityFilterPill === 'priority' ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-[10px] leading-tight font-semibold uppercase tracking-wider flex items-center gap-1 ${priorityFilterPill === 'priority' ? 'text-white/85' : 'text-red-700'}`}>
                    <span className="flex items-center gap-1"><Flame aria-hidden="true" className="h-3 w-3 fill-current" /> PRIORITY NEXT 2 DAYS</span>
                  </p>
                  <p className={`mt-1 text-2xl leading-none font-extrabold ${priorityFilterPill === 'priority' ? 'text-white' : 'text-red-950'}`}>{taskStats.urgentAndHigh}</p>
                </div>
                <span className={`relative z-10 text-[9px] leading-tight font-semibold mt-1 ${priorityFilterPill === 'priority' ? 'text-white/90' : 'text-red-650'}`}>High / urgent due today or tomorrow</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setStatusFilter([]);
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setStartFrom('');
                  setStartTo('');
                  setStartFromInput('');
                  setStartToInput('');
                  setWorkDate('');
                  setWorkDateInput('');
                  setPriorityFilterPill('active');
                  setSearch('');
                }}
                className={`${summaryCardBaseClass} border-t-[3px] border-t-amber-500 ${priorityFilterPill === 'active' ? `${summaryCardActiveClass} ring-amber-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-amber-500 ${priorityFilterPill === 'active' ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-[10px] leading-tight font-semibold uppercase tracking-wider ${priorityFilterPill === 'active' ? 'text-white/80' : 'text-slate-500'}`}>Active Work</p>
                  <p className={`mt-1 text-2xl leading-none font-extrabold ${priorityFilterPill === 'active' ? 'text-white' : 'text-slate-900'}`}>{taskStats.activeWork}</p>
                </div>
                <span className={`relative z-10 text-[9px] leading-tight font-semibold mt-1 ${priorityFilterPill === 'active' ? 'text-white/90' : 'text-amber-600'}`}>Pending and in progress</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setStartFrom('');
                  setStartTo('');
                  setStartFromInput('');
                  setStartToInput('');
                  setWorkDate('');
                  setWorkDateInput('');
                  setPriorityFilterPill('hold');
                  setSearch('');
                  setStatusFilter(['on_hold']);
                }}
                className={`${summaryCardBaseClass} border-t-[3px] border-t-sky-500 ${priorityFilterPill === 'hold' || statusFilter.includes('on_hold') ? `${summaryCardActiveClass} ring-sky-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-sky-600 ${priorityFilterPill === 'hold' || statusFilter.includes('on_hold') ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-[10px] leading-tight font-semibold uppercase tracking-wider ${priorityFilterPill === 'hold' || statusFilter.includes('on_hold') ? 'text-white/80' : 'text-slate-500'}`}>On Hold</p>
                  <p className={`mt-1 text-2xl leading-none font-extrabold ${priorityFilterPill === 'hold' || statusFilter.includes('on_hold') ? 'text-white' : 'text-slate-900'}`}>{taskStats.holdTasks}</p>
                </div>
                <span className={`relative z-10 text-[9px] leading-tight font-semibold mt-1 ${priorityFilterPill === 'hold' || statusFilter.includes('on_hold') ? 'text-white/90' : 'text-sky-600'}`}>Paused tasks</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDueFrom('');
                  setDueTo('');
                  setDueFromInput('');
                  setDueToInput('');
                  setProjectFilter([]);
                  setCategoryFilter([]);
                  setStartFrom('');
                  setStartTo('');
                  setStartFromInput('');
                  setStartToInput('');
                  setWorkDate('');
                  setWorkDateInput('');
                  setPriorityFilterPill('all');
                  setSearch('');
                  setStatusFilter(['completed']);
                }}
                className={`${summaryCardBaseClass} border-t-[3px] border-t-emerald-500 ${statusFilter.includes('completed') ? `${summaryCardActiveClass} ring-emerald-200` : 'border-slate-200/80 bg-slate-50/50 backdrop-blur-sm'}`}
              >
                <span className={`${summaryCardOverlayClass} bg-emerald-600 ${statusFilter.includes('completed') ? 'scale-y-100' : ''}`} />
                <div className="relative z-10">
                  <p className={`text-[10px] leading-tight font-semibold uppercase tracking-wider ${statusFilter.includes('completed') ? 'text-white/80' : 'text-slate-500'}`}>Completed</p>
                  <p className={`mt-1 text-2xl leading-none font-extrabold ${statusFilter.includes('completed') ? 'text-white' : 'text-slate-900'}`}>{taskStats.completedTasks}</p>
                </div>
                <span className={`relative z-10 text-[9px] leading-tight font-semibold mt-1 ${statusFilter.includes('completed') ? 'text-white/90' : 'text-emerald-600'}`}>Completed task history</span>
              </button>
            </div>
          )}
          </div>

          <div className={`flex flex-wrap items-start justify-between gap-3 ${isMyView ? 'mt-4' : 'mt-6'}`}>
            <div className="flex-1 min-w-[240px]">
              <input
                className="input-field min-h-12 w-full"
                value={search}
                onChange={(event) => { setSearch(event.target.value); }}
                 placeholder={isCategoryView ? 'Search categories...' : isReviewView ? 'Search reviews...' : isArchivedView ? 'Search archived tasks...' : isBucketView ? 'Search bucket items...' : isTimeView ? 'Search time-logged tasks...' : 'Search tasks...'}
              />
            </div>
            {isTimeView && (
              <div className="flex w-full justify-center sm:w-auto sm:justify-start">
                <DateNavigator
                  value={timeLogDate}
                  todayValue={todayStr}
                  disabled={timeLogRangeEnabled}
                  formatHint={dateHint}
                  formatValue={(value) => formatDisplayDate(value, '', dateDisplaySettings)}
                  onChange={setQuickTimeLogDate}
                  onClear={() => setQuickTimeLogDate('')}
                />
              {/* Legacy inline date navigator retained temporarily for reference during the component rollout.
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Time log date filter">
                <button
                  type="button"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-lg font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Show previous day"
                  disabled={timeLogRangeEnabled || !timeLogDate}
                  onClick={() => {
                    if (timeLogDate) setQuickTimeLogDate(shiftDateKey(timeLogDate, -1));
                  }}
                >
                  &lt;
                </button>
                <div className="min-w-32 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Work date</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {timeLogDate === todayStr ? 'Today' : formatDisplayDate(timeLogDate, '', dateDisplaySettings)}
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-lg font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Show next day"
                  disabled={timeLogRangeEnabled || !timeLogDate}
                  onClick={() => {
                    if (timeLogDate) setQuickTimeLogDate(shiftDateKey(timeLogDate, 1));
                  }}
                >
                  &gt;
                </button>
                </div> */}
              </div>
            )}
            {isMyView && (
              <div className="order-last basis-full flex items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-500">Quick Filters:</span>
                <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-xl border border-slate-200/50">
                  {(['all', 'today', 'overdue', 'priority', 'active', 'hold'] as const).map((pill) => (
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
                        } else if (pill === 'priority') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter([]);
                          setPriorityFilterPill('priority');
                        } else if (pill === 'today') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter([]);
                          setPriorityFilterPill('today');
                        } else if (pill === 'overdue') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter([]);
                          setPriorityFilterPill('overdue');
                        } else if (pill === 'active') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter([]);
                          setPriorityFilterPill('active');
                        } else if (pill === 'hold') {
                          setDueFrom('');
                          setDueTo('');
                          setDueFromInput('');
                          setDueToInput('');
                          setStatusFilter(['on_hold']);
                          setProjectFilter([]);
                          setCategoryFilter([]);
                          setWorkDate('');
                          setWorkDateInput('');
                          setPriorityFilterPill('hold');
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        priorityFilterPill === pill
                          ? 'bg-white text-slate-950 shadow-sm border border-slate-200/30'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {pill === 'all' ? 'To-Do' : pill === 'today' ? 'Today' : pill === 'overdue' ? 'Overdue' : pill === 'priority' ? 'Priority' : pill === 'active' ? 'Active' : 'Hold'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              {!isBucketView && (
                <button
                  type="button"
                  onClick={() => {
                    if (!showFilters && isTimeView) {
                      setTimeLogProjectDraft(projectFilter);
                      setTimeLogCategoryDraft(categoryFilter);
                      setTimeLogRangeDraftEnabled(timeLogRangeEnabled);
                      setTimeLogFromDraft(timeLogFrom);
                      setTimeLogToDraft(timeLogTo);
                      setTimeLogFromDraftInput(timeLogFromInput);
                      setTimeLogToDraftInput(timeLogToInput);
                    }
                    setShowFilters(!showFilters);
                  }}
                  className="btn-secondary !py-2.5 !px-4 text-xs flex items-center gap-1.5"
                >
                  <Filter aria-hidden="true" className="h-4 w-4" />
                  {showFilters ? 'Hide Filters' : isCategoryView ? 'Filter Categories' : isTimeView ? 'Open Filter' : isReviewView ? 'Filter Reviews' : 'Filter Tasks'}
                </button>
              )}
              {!isCategoryView && !isArchivedView ? (
                <button
                  type="button"
                  className="btn-primary !py-2.5 !px-4 text-xs !bg-[#E11D48] hover:!bg-[#BE123C] border-none text-white font-semibold flex items-center gap-1 shadow-sm"
                  onClick={() => { openTaskModal(); }}
                  disabled={pending || isReviewView || workspace.workspaceProjects.length === 0}
                >
                  + Add Task
                </button>
              ) : null}
            </div>
          </div>

          {showFilters && !isBucketView && (
            <div className="mt-4 p-4 border border-[color:var(--border)] bg-slate-50 rounded-2xl space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Project
                  <CheckboxDropdown label="Project" placeholder="Select projects" selectedValues={isTimeView ? timeLogProjectDraft : projectFilter} onChange={isTimeView ? setTimeLogProjectDraft : setProjectFilter} options={workspace.workspaceProjects.map((project) => ({ value: project.id, label: `${project.projectCode} | ${project.name}` }))} emptyMeansAll />
                </label>
                {!isCategoryView ? (
                  <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Category
                    <CheckboxDropdown label="Category" placeholder="Select categories" selectedValues={isTimeView ? timeLogCategoryDraft : categoryFilter} onChange={isTimeView ? setTimeLogCategoryDraft : setCategoryFilter} options={workspace.categories.filter((category) => { const selectedProjects = isTimeView ? timeLogProjectDraft : projectFilter; return selectedProjects.length === 0 || (category.workspaceProjectId ? selectedProjects.includes(category.workspaceProjectId) : false); }).map((category) => ({ value: category.id, label: category.name }))} emptyMeansAll />
                  </label>
                ) : null}
                {isMyView || isReviewView ? (
                  <>
                    <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      {isMyView ? 'Status (active by default)' : 'Status'}
                      <CheckboxDropdown
                        label={isMyView ? 'Status (active by default)' : 'Status'}
                        placeholder="Select statuses"
                        selectedValues={statusFilter}
                        onChange={setStatusFilter}
                        emptyMeansAll
                        options={['pending', 'in_progress', 'awaiting_review', 'completed', 'on_hold', 'cancelled'].map((status) => ({ value: status, label: labelize(status) }))}
                      />
                    </label>
                    <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Start date
                      <TenantDateFilterInput label="Start date" displayValue={startFromInput} isoValue={startFrom} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setStartFromInput(displayValue); setStartFrom(isoValue); if (!isoValue) { setDueToInput(''); setDueTo(''); } }} />
                    </label>
                    <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      End date
                      <span title={!startFrom ? 'Select a start date first' : undefined}>
                        <TenantDateFilterInput label="End date" displayValue={dueToInput} isoValue={dueTo} settings={dateDisplaySettings} dateHint={dateHint} disabled={!startFrom} onChange={(displayValue, isoValue) => { setDueToInput(displayValue); setDueTo(isoValue); }} />
                      </span>
                      {!startFrom ? <span className="text-[11px] font-medium normal-case tracking-normal text-amber-700">Select a start date first.</span> : null}
                    </label>
                  </>
                ) : null}
                {isMyView ? (
                  <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Work done date
                    <TenantDateFilterInput label="Work done date" displayValue={workDateInput} isoValue={workDate} settings={dateDisplaySettings} dateHint={dateHint} disabled={isTimeView && timeLogRangeEnabled} onChange={(displayValue, isoValue) => { setWorkDateInput(displayValue); setWorkDate(isoValue); }} />
                  </label>
                ) : null}
                {isTimeView ? (
                  <div className="sm:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="time-log-range-enabled"
                        className="mt-1 h-4 w-4"
                        checked={isTimeView ? timeLogRangeDraftEnabled : timeLogRangeEnabled}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          if (isTimeView) {
                            setTimeLogRangeDraftEnabled(enabled);
                          } else {
                            setTimeLogRangeEnabled(enabled);
                          }
                          if (!enabled) {
                            if (isTimeView) {
                              setTimeLogFromDraft('');
                              setTimeLogToDraft('');
                              setTimeLogFromDraftInput('');
                              setTimeLogToDraftInput('');
                            } else {
                              setTimeLogFrom('');
                              setTimeLogTo('');
                              setTimeLogFromInput('');
                              setTimeLogToInput('');
                            }
                          }
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <label htmlFor="time-log-range-enabled" className="text-sm font-semibold text-slate-900">Date range</label>
                        <p className="mt-1 text-sm text-slate-600">Enable this to review work done across multiple days.</p>
                        {(isTimeView ? timeLogRangeDraftEnabled : timeLogRangeEnabled) ? (
                          <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                              Work done date from
                              <TenantDateFilterInput label="From date" displayValue={isTimeView ? timeLogFromDraftInput : timeLogFromInput} isoValue={isTimeView ? timeLogFromDraft : timeLogFrom} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { if (isTimeView) { setTimeLogFromDraftInput(displayValue); setTimeLogFromDraft(isoValue); } else { setTimeLogFromInput(displayValue); setTimeLogFrom(isoValue); } }} />
                            </label>
                            <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                              Work done date to
                              <TenantDateFilterInput label="To date" displayValue={isTimeView ? timeLogToDraftInput : timeLogToInput} isoValue={isTimeView ? timeLogToDraft : timeLogTo} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { if (isTimeView) { setTimeLogToDraftInput(displayValue); setTimeLogToDraft(isoValue); } else { setTimeLogToInput(displayValue); setTimeLogTo(isoValue); } }} />
                            </label>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                {isTimeView ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectFilter(timeLogProjectDraft);
                      setCategoryFilter(timeLogCategoryDraft);
                      setTimeLogRangeEnabled(timeLogRangeDraftEnabled);
                      setTimeLogFrom(timeLogFromDraft);
                      setTimeLogTo(timeLogToDraft);
                      setTimeLogFromInput(timeLogFromDraftInput);
                      setTimeLogToInput(timeLogToDraftInput);
                      setShowFilters(false);
                    }}
                    className="btn-primary !py-2 !px-4 text-xs font-semibold"
                  >
                    Apply Filters
                  </button>
                ) : null}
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
                  setTimeLogProjectDraft([]);
                  setTimeLogCategoryDraft([]);
                  setTimeLogRangeDraftEnabled(false);
                  setTimeLogFromDraft('');
                  setTimeLogToDraft('');
                  setTimeLogFromDraftInput('');
                  setTimeLogToDraftInput('');
                    setStatusFilter([]);
                    setWorkDate('');
                    setWorkDateInput('');
                    setTimeLogRangeEnabled(false);
                    setTimeLogFrom('');
                    setTimeLogTo('');
                    setTimeLogFromInput('');
                    setTimeLogToInput('');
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
              receivedReviews.length === 0 && sentReviews.length === 0 ? (
                <p className="py-16 text-center text-sm text-slate-500">No reviews found.</p>
              ) : (
                <div className="space-y-8">
                  <div className="flex gap-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Review direction">
                    <button type="button" role="tab" aria-selected={reviewScope === 'received'} className={reviewScope === 'received' ? 'btn-primary !rounded-lg !px-4 !py-2' : 'btn-secondary !rounded-lg !px-4 !py-2'} onClick={() => setReviewScope('received')}>Review received ({receivedReviews.length})</button>
                    <button type="button" role="tab" aria-selected={reviewScope === 'sent'} className={reviewScope === 'sent' ? 'btn-primary !rounded-lg !px-4 !py-2' : 'btn-secondary !rounded-lg !px-4 !py-2'} onClick={() => setReviewScope('sent')}>Sent for review ({sentReviews.length})</button>
                  </div>
                  <section className={reviewScope === 'received' ? '' : 'hidden'}>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900">Received for review</h3>
                        <p className="text-xs text-slate-500">Tasks waiting for your review or previously reviewed by you.</p>
                      </div>
                      <span className="status-pill-brand">{receivedReviews.length}</span>
                    </div>
                    {receivedReviews.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">No received reviews match this search.</p> : (
                      <div className="table-shell"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3">Task</th><th className="px-5 py-3">Submitted by</th><th className="px-5 py-3">Sent for review</th><th className="px-5 py-3">Review status</th><th className="px-5 py-3">Task status</th><th className="px-5 py-3">Priority</th><th className="px-5 py-3 text-right">Action</th></tr></thead><tbody>{receivedReviews.map((review) => <tr key={review.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><p className="font-semibold text-slate-900">{review.title}</p><p className="mt-1 text-xs text-slate-500">{review.categoryName}</p></td><td className="px-5 py-4">{review.submittedByName}</td><td className="px-5 py-4">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</td><td className="px-5 py-4"><span className={review.status === 'approved' ? 'status-pill-success' : review.status === 'changes_requested' ? 'status-pill-warning' : 'status-pill-brand'}>{labelize(review.status)}</span></td><td className="px-5 py-4"><span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusTone(review.taskStatus).replace('hover:', 'no-hover:')}`}>{labelize(review.taskStatus)}</span></td><td className="px-5 py-4"><span className={priorityTone(review.priority)}>{labelize(review.priority)}</span></td><td className="px-5 py-4 text-right"><button type="button" className="btn-primary" onClick={() => { void loadTaskDetail(review.taskId); }}>{review.status === 'open' ? 'Review' : 'View'}</button></td></tr>)}</tbody></table></div>
                    )}
                  </section>
                  <section className={reviewScope === 'sent' ? '' : 'hidden'}>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900">Sent for review</h3>
                        <p className="text-xs text-slate-500">Tasks you submitted, with the selected reviewer and submission time.</p>
                      </div>
                      <span className="status-pill-neutral">{sentReviews.length}</span>
                    </div>
                    {sentReviews.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">No sent reviews match this search.</p> : (
                      <div className="table-shell"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3">Task</th><th className="px-5 py-3">Reviewer</th><th className="px-5 py-3">Sent for review</th><th className="px-5 py-3">Review status</th><th className="px-5 py-3">Task status</th><th className="px-5 py-3">Priority</th><th className="px-5 py-3 text-right">Action</th></tr></thead><tbody>{sentReviews.map((review) => <tr key={review.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><p className="font-semibold text-slate-900">{review.title}</p><p className="mt-1 text-xs text-slate-500">{review.categoryName}</p></td><td className="px-5 py-4">{review.reviewerName}</td><td className="px-5 py-4">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</td><td className="px-5 py-4"><span className={review.status === 'approved' ? 'status-pill-success' : review.status === 'changes_requested' ? 'status-pill-warning' : 'status-pill-brand'}>{labelize(review.status)}</span></td><td className="px-5 py-4"><span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusTone(review.taskStatus).replace('hover:', 'no-hover:')}`}>{labelize(review.taskStatus)}</span></td><td className="px-5 py-4"><span className={priorityTone(review.priority)}>{labelize(review.priority)}</span></td><td className="px-5 py-4 text-right"><button type="button" className="btn-primary" onClick={() => { void loadTaskDetail(review.taskId); }}>View</button></td></tr>)}</tbody></table></div>
                    )}
                  </section>
                </div>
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
                        <th className="px-5 py-3 font-semibold">Workspace</th>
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
                            <p className="flex items-center gap-2 font-semibold text-slate-900"><span className="h-3 w-3 rounded-full border border-slate-300" style={{ backgroundColor: category.categoryColor ?? '#ffffff' }} aria-hidden="true" />{category.name}</p>
                          </td>
                          <td className="px-5 py-4 text-[color:var(--text-muted)]">
                            {category.workspaceProjectId
                              ? (() => {
                                  const project = workspace.workspaceProjects.find((item) => item.id === category.workspaceProjectId);
                                  return project ? `${project.projectCode} | ${project.name}` : 'Workspace unavailable';
                                })()
                              : 'No workspace'}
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
                {(startFrom || startTo || dueFrom || dueTo || projectFilter.length > 0 || categoryFilter.length > 0 || statusFilter.length > 0 || search || priorityFilterPill !== 'all' || timeLogRangeEnabled) && (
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
                      setTimeLogRangeEnabled(false);
                      setTimeLogFrom('');
                      setTimeLogTo('');
                      setTimeLogFromInput('');
                      setTimeLogToInput('');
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
                      <span className="text-sm font-bold text-slate-800 uppercase tracking-wider">{isTimeView ? 'TIME-LOGGED TASKS' : 'TASK LIST'} ({filteredTasks.length})</span>
                      {(startFrom || startTo || dueFrom || dueTo || projectFilter.length > 0 || categoryFilter.length > 0 || statusFilter.length > 0 || search || priorityFilterPill !== 'all' || timeLogRangeEnabled) && (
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
                            setTimeLogRangeEnabled(false);
                            setTimeLogFrom('');
                            setTimeLogTo('');
                            setTimeLogFromInput('');
                            setTimeLogToInput('');
                          }}
                          className="text-xs font-bold text-red-650 hover:underline uppercase tracking-wide"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                       {isArchivedView ? <><Archive className="mr-1 inline h-3 w-3" /> ARCHIVED TASK HISTORY</> :
                        priorityFilterPill === 'today' ? <><CalendarDays className="mr-1 inline h-3 w-3" /> ACTIVE TODAY</> :
                        priorityFilterPill === 'overdue' ? <><AlarmClock className="mr-1 inline h-3 w-3" /> ALL OVERDUE TASKS</> :
                        priorityFilterPill === 'today_overdue' ? <><AlarmClock className="mr-1 inline h-3 w-3" /> TODAY &amp; OVERDUE</> :
                        priorityFilterPill === 'priority' ? <><Flame className="mr-1 inline h-3 w-3 fill-current" /> HIGH / URGENT DUE TODAY OR TOMORROW</> :
                        priorityFilterPill === 'active' ? <><Sparkles className="mr-1 inline h-3 w-3" /> PENDING AND IN PROGRESS</> :
                        <><Sparkles className="mr-1 inline h-3 w-3" /> MY TO-DO: OVERDUE - TODAY - TOMORROW - UPCOMING</>}
                    </span>
                  </div>
                  
                  <div
                    ref={taskListScrollRef}
                    onScroll={(event) => {
                      const taskList = event.currentTarget;
                      if (taskList.scrollHeight - taskList.scrollTop - taskList.clientHeight < 80) {
                        void loadMoreTasks();
                      }
                    }}
                    className="flex h-[calc(100vh-18rem)] min-h-[24rem] flex-col gap-2 overflow-y-auto pr-1"
                  >

                    {visibleTasks.map((task) => {
                      const isSelected = selectedTaskId === task.id;
                       const latestLogDate = latestWorkLogDate(task);
                       const completionReferenceDate = task.status === 'completed' ? latestLogDate : task.completedAt;
                       const friendlyDue = getFriendlyDueDate(task.dueDate, workspace.timeZone, completionReferenceDate);
                       const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'completed';
                       const ribbonStyles = getTaskRibbonStyles(task);
                       const latestReviewOutcome = getLatestReviewOutcome(task);
                       const taskProject = task.workspaceProjectId
                         ? workspace.workspaceProjects.find((project) => project.id === task.workspaceProjectId)
                         : null;
                       const displayedTimeMinutes = workedMinutesForSelectedDate(task);
                      
                      return (
                        <button
                          key={task.id}
                          type="button"
                          data-task-id={task.id}
                          onClick={() => void loadTaskDetail(task.id, false)}
                          className={`w-full text-left px-4 pb-2 pt-2 rounded-2xl border transition-all flex flex-col gap-1 shadow-sm relative overflow-visible flex-shrink-0 ${
                            isSelected
                              ? 'border-[color:var(--border)] border-b-4 border-b-[color:var(--brand)] bg-white'
                              : 'border-[color:var(--border)] bg-white hover:bg-slate-50'
                          } border-l-4 ${ribbonStyles.borderClass}`}
                          style={{ backgroundColor: task.category?.categoryColor && task.category.categoryColor !== '#ffffff' ? `color-mix(in srgb, ${task.category.categoryColor} 14%, white)` : '#ffffff' }}
                        >
                          {/* Task badges sit over the card padding in the top-right corner. */}
                          <div className="pointer-events-none absolute left-3 right-3 top-1.5 z-10 flex flex-wrap justify-end gap-1">
                            <span
                              className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide shadow-sm ${ribbonStyles.ribbonClass}`}
                              style={{
                                ...(task.priority === 'urgent' ? { animation: 'urgent-ribbon-blink 1s ease-in-out infinite', color: undefined } : {})
                              }}
                            >
                              {task.priority}
                            </span>
                            {latestReviewOutcome ? (
                              <span
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white shadow-sm ${latestReviewOutcome === 'approved' ? 'bg-emerald-600' : 'bg-orange-500'}`}
                              >
                                {latestReviewOutcome === 'approved' ? 'Approved' : 'Reviewed'}
                              </span>
                            ) : null}
                            <span
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide shadow-sm ${isArchivedView ? 'border-slate-300 bg-slate-100 text-slate-600' : isBucketView ? 'border-amber-200 bg-amber-50 text-amber-700' : statusTone(task.status).replace('hover:', 'no-hover:')}`}
                            >
                              {isArchivedView ? 'Archived' : isBucketView ? 'Bucket' : labelize(task.status)}
                            </span>
                          </div>

                          <div className="flex min-w-0 items-start gap-2 pr-28">
                            <span className="block min-w-0 flex-1 truncate whitespace-nowrap font-semibold text-slate-900 text-sm md:text-base leading-tight">
                              {task.title}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] leading-tight">
                            <div className="flex items-center gap-1 flex-wrap">
                              {(task.status === 'completed' || displayedTimeMinutes > 0) && (
                                <>
                                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-[9px] font-bold text-slate-600 bg-slate-100 rounded px-1 py-0.5">
                                    <Clock3 aria-hidden="true" className="h-3 w-3" />
                                    {formatMinutes(displayedTimeMinutes)}
                                  </span>
                                  {task.totalTimeLoggedMinutes === 0 && (
                                    <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5">
                                      <span className="inline-flex items-center gap-1"><TriangleAlert aria-hidden="true" className="h-3 w-3" /> Missing Time Log!</span>
                                    </span>
                                  )}
                                </>
                              )}
                              <span className="text-[color:var(--text-muted)]">{taskProject ? `${taskProject.projectCode} | ${taskProject.name}` : 'No project'}</span>
                            </div>
                            <span className={`text-[color:var(--text-muted)] ${isOverdue ? 'text-red-500 font-semibold' : ''}`}>
                              {friendlyDue}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                     {loadingMoreTasks ? (
                       <p className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">Loading more tasks…</p>
                     ) : null}
                  </div>
                </div>

                {/* Right Panel: Focus Card Details */}
                <div className="w-full lg:w-[62%]">
                  <div className="border border-[color:var(--border)] rounded-3xl bg-white shadow-sm h-full flex flex-col min-h-[500px]">
                    {taskDetailLoading ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-500 gap-3">
                        <LoaderCircle aria-hidden="true" className="h-8 w-8 animate-spin text-[color:var(--brand)]" />
                        <span className="text-sm font-medium">Loading details...</span>
                      </div>
                    ) : !taskDetail ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center gap-4 bg-slate-50/50 rounded-3xl h-full min-h-[500px]">
                        <div className="p-4 rounded-full bg-slate-100 text-slate-400 animate-pulse">
                          <ClipboardList aria-hidden="true" className="h-10 w-10" />
                        </div>
                        <div className="max-w-xs">
                          <p className="text-base font-bold text-slate-800">No Task Selected</p>
                          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                            Select an active task from the list on the left to view detailed requirements, log time, or update progress.
                          </p>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[color:var(--brand)]">
                          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                          <span>Choose a task to get started</span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 md:p-8 flex flex-col gap-6">
                        {/* Header */}
                        <div className="flex flex-wrap justify-between items-start gap-4">
                          <div className="space-y-1 min-w-0">
                             <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--text-muted)] font-medium">
                               {taskDetail.workspaceProjectId ? (
                                 <span>{workspace.workspaceProjects.find((project) => project.id === taskDetail.workspaceProjectId)?.projectCode ?? 'Project'} | {workspace.workspaceProjects.find((project) => project.id === taskDetail.workspaceProjectId)?.name ?? 'Unknown project'}</span>
                               ) : null}
                               {taskDetail.workspaceProjectId ? <span aria-hidden="true">|</span> : null}
                               <span>{taskDetail.category?.name ?? 'No activity'}</span>
                              <span aria-hidden="true">|</span>
                              <span>Assignee: {taskDetail.assignee.displayName}</span>
                            </div>
                            <h2 className="text-xl md:text-2xl font-bold text-[#1E293B] leading-tight">
                              {taskDetail.title}
                            </h2>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {taskDetail.permissions.canLogTime && (
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => openTimeLogModal(taskDetail)}
                                className="btn-primary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm"
                              >
                                <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
                                Add Time Log
                              </button>
                            )}
                            {taskDetail.permissions.canEdit && (
                              <button
                                type="button"
                                onClick={() => openTaskModal(taskDetail)}
                                className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm"
                              >
                                <Pencil aria-hidden="true" className="h-3 w-3" />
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
                                <>
                                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                                  Remove
                                </>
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
                            {/* Start Work Action */}
                            {(taskDetail.status === 'pending' || taskDetail.status === 'on_hold') && (
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => void updateTaskStatusInline(taskDetail, 'in_progress')}
                                className="btn-primary !py-2 !px-4 text-xs !bg-[#E11D48] hover:!bg-[#BE123C] border-none text-white font-semibold flex items-center gap-1.5 shadow-sm"
                              >
                                <Play aria-hidden="true" className="h-3.5 w-3.5" />
                                {taskDetail.status === 'on_hold' ? 'Resume Work' : 'Start Work'}
                              </button>
                            )}

                            {/* In Progress actions */}
                            {taskDetail.status === 'in_progress' && (
                              <>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => openHoldModal(taskDetail)}
                                  className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm"
                                >
                                  <Pause aria-hidden="true" className="h-4 w-4" />
                                  Pause Work
                                </button>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => void updateTaskStatusInline(taskDetail, 'cancelled')}
                                  className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm text-red-600 border-red-200 hover:bg-red-50"
                                >
                                  <CircleX aria-hidden="true" className="h-4 w-4" />
                                  Cancel Task
                                </button>
                                <button
                                  type="button"
                                  disabled={pending}
                                  onClick={() => void updateTaskStatusInline(taskDetail, 'completed')}
                                  className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                >
                                  <Check aria-hidden="true" className="h-4 w-4" />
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
                                    <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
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
                                  <button
                                    type="button"
                                    disabled={pending}
                                    onClick={() => openStatusModal(taskDetail)}
                                    className="btn-primary !py-2.5 !px-4 text-sm flex items-center gap-1.5 shadow-sm"
                                  >
                                    Reopen to In Progress
                                  </button>
                                  <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-sm bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-1.5 shadow-sm">
                                    <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
                                    Task Completed!
                                  </div>
                                  <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 shadow-sm">
                                    <Clock3 aria-hidden="true" className="h-4 w-4" />
                                    Time taken: {formatMinutes(totalMinutes)}
                                  </div>
                                  {totalMinutes === 0 && (
                                    <div className="flex items-center gap-1.5 text-amber-700 font-bold text-xs bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 animate-pulse shadow-sm">
                                      <span className="inline-flex items-center gap-1"><TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" /> Missing Time Log!</span>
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
                            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">Due Date:</span>{' '}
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
                              {taskDetail.priority === 'urgent' ? <span className="inline-flex items-center gap-1"><Flame aria-hidden="true" className="h-3 w-3 fill-current" /> URGENT</span> : taskDetail.priority.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        {/* Description */}
                        <div className="space-y-2">
                          <h3 className="text-sm font-bold text-slate-800">Description</h3>
                          {taskDetail.description ? (
                            <div className="text-sm text-slate-600 leading-relaxed">
                              {renderFormattedContent(taskDetail.description)}
                            </div>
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
                                        <div className="text-sm font-bold text-slate-800 capitalize mt-0.5">
                                          {labelize(rev.status)}
                                        </div>
                                        <div className="text-xs text-slate-500 mt-1">
                                          Reviewer: <span className="font-semibold text-slate-700">{rev.reviewer.displayName}</span> | Submitted by: <span className="font-semibold text-slate-700">{rev.submittedBy.displayName}</span>
                                        </div>
                                      </div>
                                      <span className="text-[10px] text-slate-400">
                                        {formatDateTimeValue(rev.submittedAt, dateDisplaySettings)}
                                      </span>
                                    </div>
                                    {rev.submissionNote && (
                                      <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        <span className="font-semibold text-slate-700 block mb-1">Submission Note from {rev.submittedBy.displayName}:</span>
                                        {renderFormattedContent(rev.submissionNote)}
                                      </div>
                                    )}
                                    {/* Comments */}
                                    {rev.comments.length > 0 && (
                                      <div className="space-y-3 mt-2">
                                        {rev.comments.map((comment) => (
                                          <div key={comment.id} className="pl-3 border-l-2 border-slate-200 text-sm">
                                            <div className="flex items-baseline gap-2">
                                              <span className="font-bold text-slate-800">{comment.author.displayName}</span>
                                              <span className="text-xs text-slate-400">
                                                {formatDateTimeValue(comment.createdAt, dateDisplaySettings)}
                                              </span>
                                            </div>
                                            <div className="text-slate-600 mt-1">{renderFormattedContent(comment.body)}</div>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {rev.decisionNote && (
                                      <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        <span className="font-semibold text-slate-700 block mb-1">
                                          {rev.status === 'approved' 
                                            ? `Approved by ${rev.reviewer.displayName}:` 
                                            : rev.status === 'changes_requested' 
                                            ? `Changes Requested by ${rev.reviewer.displayName}:` 
                                            : `Decision Note from ${rev.reviewer.displayName}:`}
                                        </span>
                                        {renderFormattedContent(rev.decisionNote)}
                                      </div>
                                    )}

                                    {/* Add comment / decisions in review */}
                                    {isOpen && (
                                      <div className="space-y-2 mt-3 pt-3 border-t border-slate-100">
                                        <textarea
                                          className="input-field min-h-16 py-2 text-xs"
                                          value={reviewComment}
                                          onChange={(e) => setReviewComment(e.target.value)}
                                          placeholder="Add a decision note (required when requesting changes)..."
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
                                                onClick={() => void decideReview(rev.id, 'request-changes', reviewComment)}
                                                className="btn-secondary !py-1.5 !px-3 !text-xs text-amber-700 border-amber-200 hover:bg-amber-50"
                                              >
                                                Request Changes
                                              </button>
                                              <button
                                                type="button"
                                                disabled={pending || !reviewComment.trim()}
                                                onClick={() => void decideReview(rev.id, 'approve', reviewComment)}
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
                              <div className="flex items-center gap-3">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Time Logs</h3>
                                <span className="text-xs font-semibold text-slate-600">
                                  Total: {formatMinutes(taskDetail.timeLogs.reduce((total, entry) => total + entry.minutesSpent, 0))}
                                </span>
                              </div>
                              {taskDetail.permissions.canLogTime && (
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
                            <div className="space-y-2">
                              {taskDetail.timeLogs.length === 0 ? (
                                <p className="text-xs text-slate-400 italic">No logged hours yet.</p>
                              ) : (
                                taskDetail.timeLogs.map((entry) => (
                                  <div key={entry.id} className="max-h-36 overflow-hidden p-3 rounded-xl border border-slate-150 bg-slate-50/50 flex justify-between items-start gap-2">
                                    <div className="min-w-0">
                                      <span className="text-xs font-semibold text-slate-800">{formatMinutes(entry.minutesSpent)}</span>
                                      <p className="text-[10px] font-semibold text-slate-700 mt-0.5">
                                        {entry.employee.displayName}
                                      </p>
                                      <p className="text-[10px] text-slate-500 mt-0.5">
                                        Logged on {formatDate(entry.logDate)}
                                      </p>
                                      <div className="mt-0.5 max-h-14 overflow-hidden pr-1 text-[10px] text-slate-500 break-words">
                                        {renderFormattedContent(entry.notes, 'No description', 'text-[10px]')}
                                      </div>
                                    </div>
                                    <button type="button" disabled={pending} onClick={() => setViewingTimeLog(entry)} className="text-[10px] text-slate-600 hover:text-slate-900 font-semibold p-1">View</button>
                                    {entry.permissions?.canEdit || entry.permissions?.canDelete ? (
                                      <div className="flex items-center gap-2">
                                        {entry.permissions?.canEdit && (
                                          <button
                                            type="button"
                                            disabled={pending}
                                            onClick={() => openTimeLogModal(taskDetail, entry)}
                                            className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold p-1"
                                          >
                                            Edit
                                          </button>
                                        )}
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
                                    ) : null}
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
                                taskDetail.activity.map((act) => {
                                  const label = labelize(act.eventType.replace('work_', ''));
                                  const createdAtLabel = formatDateTimeValue(act.createdAt, dateDisplaySettings);
                                  const actorName = act.actor.displayName;
                                  const taskDescription = taskDetail.title || 'this task';
                                  const fromStatus = typeof act.metadata.fromStatus === 'string' ? act.metadata.fromStatus : null;
                                  const toStatus = typeof act.metadata.toStatus === 'string' ? act.metadata.toStatus : null;
                                  const statusReason = typeof act.metadata.reason === 'string' ? act.metadata.reason : null;
                                  const previousDueDate = typeof act.metadata.previousDueDate === 'string' ? act.metadata.previousDueDate : null;
                                  const newDueDate = typeof act.metadata.newDueDate === 'string' ? act.metadata.newDueDate : null;
                                  const dueDateChanged = previousDueDate !== newDueDate && (previousDueDate !== null || newDueDate !== null);
                                  const estimateChanged = act.metadata.estimatedMinutesChanged === true;
                                  const previousEstimate = typeof act.metadata.previousEstimatedMinutes === 'number' ? act.metadata.previousEstimatedMinutes : null;
                                  const newEstimate = typeof act.metadata.newEstimatedMinutes === 'number' ? act.metadata.newEstimatedMinutes : null;
                                  const previousTaskType = typeof act.metadata.previousTaskType === 'string' ? act.metadata.previousTaskType : null;
                                  const newTaskType = typeof act.metadata.newTaskType === 'string' ? act.metadata.newTaskType : null;
                                  const taskTypeChanged = act.metadata.taskTypeChanged === true && previousTaskType && newTaskType;

                                  const detailText =
                                    act.eventType === 'work_task_review_approved'
                                      ? `${actorName} Approved Review on ${createdAtLabel} on ${taskDescription}`
                                      : act.eventType === 'work_task_review_submitted'
                                        ? `${actorName} Submitted Review on ${createdAtLabel} on ${taskDescription}`
                                        : act.eventType === 'work_task_status_updated'
                                        ? fromStatus && toStatus
                                          ? `${actorName} Changed Status from ${labelize(fromStatus)} to ${labelize(toStatus)} on ${createdAtLabel} on ${taskDescription}`
                                          : `${actorName} Updated Status on ${createdAtLabel} on ${taskDescription}`
                                          : taskTypeChanged
                                            ? `${actorName} Changed Task Type from ${labelize(previousTaskType)} and Added to ${labelize(newTaskType)} on ${createdAtLabel} on ${taskDescription}`
                                          : act.eventType === 'work_task_created'
                                            ? `${actorName} Created Task on ${createdAtLabel} on ${taskDescription}`
                                            : `${actorName} ${label} on ${createdAtLabel} on ${taskDescription}`;

                                  const displayParts = detailText.split(/(Approved Review|Submitted Review|Changed Status|Updated Status|Changed Task Type|Added to|Created Task|\b\w+\b)/);
                                  const formattedDisplay = displayParts.map((part, index) => {
                                    if (part === actorName) {
                                      return <span key={`${act.id}-${index}`} className="italic text-slate-700">{part}</span>;
                                    }

                                    if (
                                      part === 'Approved Review' ||
                                      part === 'Submitted Review' ||
                                      part === 'Changed Status' ||
                                      part === 'Updated Status' ||
                                      part === 'Changed Task Type' ||
                                      part === 'Added to' ||
                                      part === 'Created Task'
                                    ) {
                                      return <span key={`${act.id}-${index}`} className="font-semibold text-slate-900">{part}</span>;
                                    }

                                    return <span key={`${act.id}-${index}`}>{part}</span>;
                                  });

                                  return (
                                    <div key={act.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm">
                                      <p className="text-[11px] leading-6 text-slate-700">{formattedDisplay}</p>
                                      {statusReason ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600"><span className="font-semibold text-slate-700">Reason:</span> {statusReason}</p> : null}
                                      {dueDateChanged ? <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[10px] text-amber-800"><span className="font-semibold">End date:</span> {previousDueDate ? formatDate(previousDueDate) : 'No end date'} -&gt; {newDueDate ? formatDate(newDueDate) : 'No end date'}</p> : null}
                                      {estimateChanged ? <p className="mt-2 rounded-lg bg-blue-50 p-2 text-[10px] text-blue-800"><span className="font-semibold">Estimated time:</span> {formatEstimatedMinutes(previousEstimate)} -&gt; {formatEstimatedMinutes(newEstimate)}</p> : null}
                                    </div>
                                  );
                                })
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
          title="Edit category"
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
              <FormLabel required>Workspace project</FormLabel>
              <select
                className="input-field"
                value={categoryForm.workspaceProjectId}
                required
                onChange={(event) => {
                  setCategoryForm((current) => ({ ...current, workspaceProjectId: event.target.value }));
                }}
              >
                <option value="">Choose workspace project</option>
                {workspace.workspaceProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectCode} | {project.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium"><FormLabel required>Category type</FormLabel><select className="input-field" value={categoryForm.categoryType} onChange={(event) => setCategoryForm((current) => ({ ...current, categoryType: event.target.value as 'presales' | 'work' }))}><option value="presales">Presales</option><option value="work">Work</option></select></label>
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
                {pending ? 'Saving...' : 'Save Category'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {taskModalOpen ? (
        <Modal
          title={editingTask ? 'Edit task' : 'Add task'}
          description=""
          scrollToTopKey={surfaceFeedback.task?.tone === 'error' ? surfaceFeedback.task.message : null}
          onClose={requestTaskModalClose}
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
              <p className="mt-1 text-sm text-slate-600">Is this active work or a bucket item?</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(['normal', 'bucket'] as const).map((taskType) => (
                  <button
                    key={taskType}
                    type="button"
                    className={taskForm.taskType === taskType ? 'btn-primary !px-4 !py-2' : 'btn-secondary !px-4 !py-2'}
                    onClick={() => {
                      setTaskForm((current) => ({
                        ...current,
                        taskType,
                        assigneeEmployeeId: taskType === 'bucket'
                          ? ''
                          : defaultAssigneeForProject(current.workspaceProjectId, current.assigneeEmployeeId)
                      }));
                    }}
                  >
                    {taskType === 'normal' ? 'Normal task' : 'Bucket item'}
                  </button>
                ))}
              </div>
              {editingTask && editingTask.taskType !== 'bucket' && taskForm.taskType === 'bucket' && editingTask.status === 'in_progress' ? (
                <label className="mt-4 block space-y-2 text-sm font-medium">
                  <FormLabel required>Reason for moving in-progress task to bucket</FormLabel>
                  <textarea
                    className="input-field min-h-24"
                    value={taskTypeChangeReason}
                    onChange={(event) => setTaskTypeChangeReason(event.target.value)}
                    placeholder="Explain why this active task is being paused and returned to the bucket."
                  />
                </label>
              ) : null}
            </div>
            <div className="order-4 md:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Other details</p>
              <p className="mt-1 text-sm text-slate-600">Who owns it, when is it planned, and how important is it?</p>
            </div>
            <label className="order-2 space-y-2 text-sm font-medium">
              <FormLabel>Client</FormLabel>
              <select className="input-field" value={taskForm.clientId} onChange={(event) => {
                const clientId = event.target.value;
                setTaskForm((current) => {
                  const selectedProject = workspace.workspaceProjects.find((project) => project.id === current.workspaceProjectId);
                  const projectStillMatches = selectedProject?.client.id === clientId;
                  return {
                    ...current,
                    clientId,
                    workspaceProjectId: projectStillMatches ? current.workspaceProjectId : '',
                    categoryId: projectStillMatches ? current.categoryId : '',
                    assigneeEmployeeId: projectStillMatches
                      ? defaultAssigneeForProject(current.workspaceProjectId, current.assigneeEmployeeId)
                      : ''
                  };
                });
              }}>
                <option value="">Choose client</option>
                {availableTaskClients.map((client) => <option key={client.id} value={client.id}>{client.clientCode} | {client.displayName}</option>)}
              </select>
            </label>
            <label className="order-2 space-y-2 text-sm font-medium">
              <FormLabel required>Project</FormLabel>
              <select className="input-field" value={taskForm.workspaceProjectId} onChange={(event) => {
                const workspaceProjectId = event.target.value;
                const project = workspace.workspaceProjects.find((item) => item.id === workspaceProjectId);
                setTaskForm((current) => ({
                  ...current,
                  clientId: project?.client.id ?? current.clientId,
                  workspaceProjectId,
                  categoryId: '',
                  assigneeEmployeeId: current.taskType === 'bucket'
                    ? ''
                    : defaultAssigneeForProject(workspaceProjectId)
                }));
              }}>
                <option value="">Choose project</option>
                {availableTaskProjects.map((project) => <option key={project.id} value={project.id}>{project.projectCode} | {project.name}</option>)}
              </select>
            </label>
    <div className="order-2 space-y-2 text-sm font-medium">
                  <FormLabel required={taskForm.taskType !== 'bucket'}>Category / Activity{taskForm.taskType === 'bucket' ? ' (optional)' : ''}</FormLabel>
              <DescriptionSelect
                value={taskForm.categoryId}
                placeholder="Choose category"
                required={taskForm.taskType !== 'bucket'}
                options={selectedProjectCategories
                  .filter((category) => category.permissions.canCreateTask || Boolean(category.workspaceProjectId) || editingTask?.category?.id === category.id)
                  .map((category) => ({
                    value: category.id,
                    label: category.name,
                    description: category.description
                  }))}
                onChange={(categoryId) => {
                  const category = selectedProjectCategories.find((item) => item.id === categoryId);
                  setTaskForm((current) => ({
                    ...current,
                    categoryId,
                    workspaceProjectId: current.workspaceProjectId || category?.workspaceProjectId || '',
                    assigneeEmployeeId: current.taskType === 'bucket'
                      ? ''
                      : defaultAssigneeForProject(
                        current.workspaceProjectId || category?.workspaceProjectId || '',
                        current.assigneeEmployeeId
                      )
                  }));
                }}
              />
            </div>
            <label className="order-4 space-y-2 text-sm font-medium">
              <FormLabel required={taskForm.taskType !== 'bucket'}>Assignee{taskForm.taskType === 'bucket' ? ' (optional)' : ''}</FormLabel>
              <select
                className="input-field"
                value={taskForm.assigneeEmployeeId}
                disabled={taskForm.taskType === 'bucket' || !taskForm.workspaceProjectId}
                onChange={(event) => {
                  setTaskForm((current) => ({
                    ...current,
                    assigneeEmployeeId: event.target.value
                  }));
                }}
              >
                <option value="">{taskForm.workspaceProjectId ? 'Choose assignee' : 'Choose project first'}</option>
                {availableTaskAssignees.map((member) => (
                  <option key={member.employee.id} value={member.employee.id}>
                    {member.employee.displayName}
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
            {taskForm.taskType !== 'bucket' ? (
              <>
                <label className="order-4 space-y-2 text-sm font-medium">
                  <FormLabel>Start date</FormLabel>
                  <DateNavigator
                    value={taskForm.startDate}
                    todayValue={todayStr}
                    formatHint={dateHint}
                    formatValue={(value) => formatDisplayDate(value, '', dateDisplaySettings)}
                    onChange={(value) => {
                      setTaskForm((current) => ({ ...current, startDate: value }));
                    }}
                    onClear={() => {
                      setTaskForm((current) => ({ ...current, startDate: '' }));
                    }}
                  />
                </label>
                <label className="order-4 space-y-2 text-sm font-medium">
                  <FormLabel required>Due date</FormLabel>
                  <DateNavigator
                    value={taskForm.dueDate}
                    todayValue={todayStr}
                    formatHint={dateHint}
                    formatValue={(value) => formatDisplayDate(value, '', dateDisplaySettings)}
                    onChange={(value) => {
                      setTaskForm((current) => ({ ...current, dueDate: value }));
                    }}
                    onClear={() => {
                      setTaskForm((current) => ({ ...current, dueDate: '' }));
                    }}
                  />
                </label>
                <label className="order-4 space-y-2 text-sm font-medium">
                  <FormLabel>Estimated time (minutes)</FormLabel>
                  <input
                    className="input-field"
                    type="number"
                    min="1"
                    max="100000"
                    step="1"
                    value={taskForm.estimatedMinutes}
                    placeholder="e.g. 120"
                    onChange={(event) => {
                      setTaskForm((current) => ({ ...current, estimatedMinutes: event.target.value }));
                    }}
                  />
                  <p className="text-xs text-slate-500">Compare this estimate with the total time logged.</p>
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

      <ConfirmModal
        open={taskCloseConfirmationOpen}
        title="Exit task form?"
        message="Your unsaved task details will be discarded. Do you want to exit?"
        confirmLabel="Exit"
        confirmButtonClassName="btn-danger"
        onConfirm={confirmTaskModalClose}
        onCancel={() => { setTaskCloseConfirmationOpen(false); }}
      />

      {bucketStartTask ? (
        <Modal
          title="Start this bucket item?"
          description="Starting it will assign the work to you and move it out of the Bucket permanently."
          variant="popup"
          onClose={() => {
            setBucketStartTask(null);
          }}
        >
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-slate-900">{bucketStartTask.title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                This will assign the item to you, mark it as Finalised, and start it as an active task. You cannot return it to the Bucket afterward.
              </p>
            </div>
            {!bucketStartTask.category ? (
              <div className="space-y-2 text-sm font-medium">
                <FormLabel required>Category / Activity</FormLabel>
                <DescriptionSelect
                  value={bucketStartCategoryId}
                  placeholder="Choose category"
                  required
                  options={bucketStartCategories.map((category) => ({
                    value: category.id,
                    label: category.name,
                    description: category.description
                  }))}
                  onChange={setBucketStartCategoryId}
                />
                {bucketStartCategories.length === 0 ? (
                  <p className="text-xs font-normal text-red-600">No categories are available for this project.</p>
                ) : null}
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => {
                setBucketStartTask(null);
              }}>
                Keep in Bucket
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={pending || (!bucketStartTask.category && !bucketStartCategoryId)}
                onClick={() => {
                  const task = bucketStartTask;
                  setBucketStartTask(null);
                  const categoryId = task.category?.id ?? bucketStartCategoryId;
                  setBucketStartCategoryId('');
                  void updateTaskStatusInline(task, 'in_progress', true, categoryId || undefined);
                }}
              >
                {pending ? 'Starting...' : 'Start and assign to me'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {holdModalOpen && editingTask ? (
        <Modal
          title="Pause task"
          description="Provide a reason for placing this task on hold."
          variant="popup"
          showHeaderClose={false}
          onClose={() => {
            setHoldModalOpen(false);
            setEditingTask(null);
            setHoldReason('');
          }}
        >
          <div className="space-y-4">
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Work date</FormLabel>
              <FormattedDateInput className="input-field" value={holdLogDate} onChange={(event) => setHoldLogDate(event.target.value)} />
            </label>
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Time spent (minutes)</FormLabel>
              <input type="number" min="1" max="1440" className="input-field" value={holdMinutes} onChange={(event) => setHoldMinutes(event.target.value)} />
            </label>
            <label className="space-y-2 text-sm font-medium">
              <FormLabel required>Reason for pausing</FormLabel>
                <textarea
                  className="input-field min-h-24"
                  value={holdReason}
                  onChange={(event) => setHoldReason(event.target.value)}
                  placeholder="Explain why this task is being paused..."
                  maxLength={2000}
                  autoFocus
                />
              <p className="text-right text-xs text-slate-500">{2000 - holdReason.length} characters remaining</p>
            </label>
            <label className="space-y-2 text-sm font-medium">
              <FormLabel>Work log notes</FormLabel>
              <textarea className="input-field min-h-20" value={holdNotes} onChange={(event) => setHoldNotes(event.target.value)} placeholder="Add notes about the work completed before pausing..." maxLength={2000} />
              <p className="text-right text-xs text-slate-500">{2000 - holdNotes.length} characters remaining</p>
            </label>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setHoldModalOpen(false);
                  setEditingTask(null);
                  setHoldReason('');
                }}
                disabled={pending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => { void submitHold(); }}
                disabled={pending || !holdLogDate || !holdMinutes || Number(holdMinutes) < 1 || !holdReason.trim()}
              >
                {pending ? 'Pausing...' : 'Pause Task'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {statusModalOpen ? (
        <Modal
          title={editingTask?.status === 'completed' ? 'Reopen task' : 'Update status'}
          description={editingTask?.status === 'completed' ? 'Explain why this completed task is being reopened.' : 'Only the task assignee can update progress status.'}
          variant="popup"
          showHeaderClose={false}
          onClose={() => {
            setStatusModalOpen(false);
            setEditingTask(null);
            setStatusReason('');
            setReopenDueDate('');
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
            {editingTask?.status === 'completed' ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-slate-700">
                  <span className="font-semibold">Completed</span> -&gt; <span className="font-semibold">In progress</span>
                </div>
                <label className="space-y-2 text-sm font-medium">
                  <FormLabel required>Reason for reopening</FormLabel>
                  <textarea
                    className="input-field min-h-24"
                    value={statusReason}
                    onChange={(event) => setStatusReason(event.target.value)}
                    placeholder="Describe why this task needs more work..."
                  />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  <FormLabel required>New end date</FormLabel>
                  <FormattedDateInput
                    className="input-field"
                    value={reopenDueDate}
                    onChange={(event) => setReopenDueDate(event.target.value)}
                  />
                </label>
              </div>
            ) : (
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
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setStatusModalOpen(false);
                  setEditingTask(null);
                  setStatusReason('');
                  setReopenDueDate('');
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
          description="Log time spent on this task at any stage of its lifecycle."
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
                  maxLength={2000}
                />
                <p className="text-right text-xs text-slate-500">{2000 - timeLogForm.notes.length} characters remaining</p>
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

      {viewingTimeLog ? (
        <Modal
          title="Time log details"
          description="Full details for this work-log entry."
          variant="popup"
          onClose={() => setViewingTimeLog(null)}
        >
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><p className="section-label">Work date</p><p className="mt-1 font-semibold text-slate-900">{formatDate(viewingTimeLog.logDate)}</p></div>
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
              <FormLabel required>Work done on date</FormLabel>
              <FormattedDateInput
                className="input-field"value={completionLogDate}
                onChange={(event) => setCompletionLogDate(event.target.value)}
              />
              <p className="text-xs text-slate-500">Choose the date when this work was performed.</p>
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
          description={`${taskDetail.category?.name ?? 'No activity'} | ${taskDetail.assignee?.displayName ?? 'Unassigned'}`}
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Task type</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.taskType === 'bucket' ? 'Bucket item' : 'Normal task'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Bucket status</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.taskType === 'bucket' ? 'Finalised' : 'Not applicable'}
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
                <p className="section-label">Due Date</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {taskDetail.dueDate ? formatDate(taskDetail.dueDate) : 'No due date'}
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
                <p className="section-label">Estimated Time</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {formatEstimatedMinutes(taskDetail.estimatedMinutes)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="section-label">Estimate Variance</p>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {estimateVarianceLabel(taskDetail) ?? 'Not available'}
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

            {taskDetail.status === 'completed' && taskDetail.permissions.canUpdateStatus ? (
              <div className="flex justify-end">
                <button type="button" className="btn-primary" disabled={pending} onClick={() => openStatusModal(taskDetail)}>
                  Reopen to In Progress
                </button>
              </div>
            ) : null}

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
                      <p className="mt-1 font-semibold text-slate-900">{labelize(review.status)}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        Reviewer: <span className="font-semibold text-slate-700">{review.reviewer.displayName}</span> | Submitted by: <span className="font-semibold text-slate-700">{review.submittedBy.displayName}</span>
                      </p>
                    </div>
                    <p className="text-xs text-slate-500">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</p>
                  </div>
                  {review.submissionNote ? (
                    <div className="mt-3 text-sm text-slate-600">
                      <span className="font-semibold text-slate-700 block mb-1">Submission Note from {review.submittedBy.displayName}:</span>
                      {renderFormattedContent(review.submissionNote)}
                    </div>
                  ) : null}
                  <div className="mt-4 space-y-3">
                    {review.comments.map((comment) => (
                      <div key={comment.id} className="pl-3 border-l-2 border-slate-200 text-sm">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-slate-800">{comment.author.displayName}</span>
                          <span className="text-xs text-slate-400">
                            {formatDateTimeValue(comment.createdAt, dateDisplaySettings)}
                          </span>
                        </div>
                        <div className="text-slate-600 mt-1">{renderFormattedContent(comment.body)}</div>
                      </div>
                    ))}
                  </div>
                  {review.decisionNote ? (
                    <div className="mt-3 text-sm text-slate-600">
                      <span className="font-semibold text-slate-700 block mb-1">
                        {review.status === 'approved' 
                          ? `Approved by ${review.reviewer.displayName}:` 
                          : review.status === 'changes_requested' 
                          ? `Changes Requested by ${review.reviewer.displayName}:` 
                          : `Decision Note from ${review.reviewer.displayName}:`}
                      </span>
                      {renderFormattedContent(review.decisionNote)}
                    </div>
                  ) : null}
                  {isOpen ? (
                    <div className="mt-4 space-y-3">
                      <textarea className="input-field min-h-20" value={reviewComment} onChange={(event) => { setReviewComment(event.target.value); }} placeholder="Write a review comment" />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn-secondary" disabled={pending || !reviewComment.trim()} onClick={() => { void postReviewComment(review.id); }}>Post comment</button>
                        {isReviewer ? <><button type="button" className="btn-primary" disabled={pending} onClick={() => void decideReview(review.id, 'approve', reviewComment)}>Approve</button><button type="button" className="btn-secondary" disabled={pending || !reviewComment.trim()} onClick={() => void decideReview(review.id, 'request-changes', reviewComment)}>Request changes</button></> : null}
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
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{formatMinutes(entry.minutesSpent)}</p>
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            Logged on {formatDate(entry.logDate)}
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
                      {(() => {
                        const fromStatus = typeof entry.metadata.fromStatus === 'string' ? entry.metadata.fromStatus : null;
                        const toStatus = typeof entry.metadata.toStatus === 'string' ? entry.metadata.toStatus : null;
                        const statusReason = typeof entry.metadata.reason === 'string' ? entry.metadata.reason : null;
                        const previousDueDate = typeof entry.metadata.previousDueDate === 'string' ? entry.metadata.previousDueDate : null;
                        const newDueDate = typeof entry.metadata.newDueDate === 'string' ? entry.metadata.newDueDate : null;
                        const dueDateChanged = previousDueDate !== newDueDate && (previousDueDate !== null || newDueDate !== null);
                        const estimateChanged = entry.metadata.estimatedMinutesChanged === true;
                        const previousEstimate = typeof entry.metadata.previousEstimatedMinutes === 'number' ? entry.metadata.previousEstimatedMinutes : null;
                        const newEstimate = typeof entry.metadata.newEstimatedMinutes === 'number' ? entry.metadata.newEstimatedMinutes : null;
                        const previousTaskType = typeof entry.metadata.previousTaskType === 'string' ? entry.metadata.previousTaskType : null;
                        const newTaskType = typeof entry.metadata.newTaskType === 'string' ? entry.metadata.newTaskType : null;
                        const taskTypeChanged = entry.metadata.taskTypeChanged === true && previousTaskType && newTaskType;
                        return (
                          <>
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-semibold text-slate-900">{taskTypeChanged ? `Changed Task Type: ${labelize(previousTaskType)} and Added to ${labelize(newTaskType)}` : entry.eventType === 'work_task_status_updated' && fromStatus && toStatus ? `Changed Status: ${labelize(fromStatus)} -> ${labelize(toStatus)}` : labelize(entry.eventType.replace('work_', ''))}</p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {formatDateTimeValue(entry.createdAt, dateDisplaySettings)}
                        </p>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {entry.actor.displayName}
                      </p>
                      {statusReason ? <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><span className="font-semibold text-slate-900">Reason:</span> {statusReason}</p> : null}
                      {dueDateChanged ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><span className="font-semibold">End date:</span> {previousDueDate ? formatDate(previousDueDate) : 'No end date'} -&gt; {newDueDate ? formatDate(newDueDate) : 'No end date'}</p> : null}
                      {estimateChanged ? <p className="mt-3 rounded-xl bg-blue-50 p-3 text-sm text-blue-800"><span className="font-semibold">Estimated time:</span> {formatEstimatedMinutes(previousEstimate)} -&gt; {formatEstimatedMinutes(newEstimate)}</p> : null}
                          </>
                        );
                      })()}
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
  </>
  );
}
