'use client';

import { DescriptionSelect } from '@/components/shared/description-select';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import {
  FormLabel
} from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { TenantDateFilterInput } from '@/components/shared/tenant-date-filter-input';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import { DateNavigator } from '@/components/shared/date-navigator';
import { WorkManagementModal } from '@/components/ess/work-management/work-management-modal';
import { ReviewsView } from '@/components/ess/work-management/reviews-view';
import { CategoriesView } from '@/components/ess/work-management/categories-view';
import { TaskDetailOverview } from '@/components/ess/work-management/task-detail-overview';
import { TaskReviewHistory } from '@/components/ess/work-management/task-review-history';
import { TaskTimeLogHistory } from '@/components/ess/work-management/task-time-log-history';
import { TaskActivityHistory } from '@/components/ess/work-management/task-activity-history';
import { TaskDetailActions } from '@/components/ess/work-management/task-detail-actions';
import { TaskFocusHeader } from '@/components/ess/work-management/task-focus-header';
import { TaskQueuePanel } from '@/components/ess/work-management/task-queue-panel';
import { TaskQueueItems } from '@/components/ess/work-management/task-queue-items';
import type { TaskListItemTask } from '@/components/ess/work-management/task-list-item';
import { TaskFocusPanel } from '@/components/ess/work-management/task-focus-panel';
import { SelfActivityWorkspace } from '@/components/ess/self-activity-workspace';
import { useWorkspaceLoader } from '@/components/ess/work-management/use-workspace-loader';
import { useWorkManagementController } from '@/components/ess/work-management/use-work-management-controller';
import { getMyTodoRemainingCount, useWorkManagementDerivedState, useWorkManagementReviewFilters, useWorkManagementTaskFilters, type WorkManagementView } from '@/components/ess/work-management/use-work-management-derived-state';
import { useWorkManagementMutations } from '@/components/ess/work-management/use-work-management-mutations';
import { requestJson } from '@/components/ess/work-management/work-management.api';
const ReviewSubmissionModal = dynamic(() => import('@/components/ess/work-management/review-submission-modal').then((module) => module.ReviewSubmissionModal), { ssr: false });
const CategoryModal = dynamic(() => import('@/components/ess/work-management/category-modal').then((module) => module.CategoryModal), { ssr: false });
import { TaskFormModal } from '@/components/ess/work-management/task-form-modal';
import { TaskDetailContainer } from '@/components/ess/work-management/task-detail-container';
import { TaskActionModalGroup } from '@/components/ess/work-management/task-action-modal-group';
import { completeTask, createTask, updateCategory, updateTask, updateTaskStatus } from '@/components/ess/work-management/work-management.actions';
const HoldTaskModal = dynamic(() => import('@/components/ess/work-management/hold-task-modal').then((module) => module.HoldTaskModal), { ssr: false });
import { formatDisplayDate } from '@/shared/config/date-display';
import { formatDateKeyInTimeZone } from '@/shared/config/timezone-date-time';
import {
  dateKeyInTimeZone,
  formatDate,
  formatDateTimeValue,
  formatMinutes,
  getTaskRibbonStyles,
  labelize,
  priorityTone
} from '@/components/ess/work-management/work-management.utils';
import type { TeamActivityPayload } from '@/modules/work-management/work-management.types';
import {
  CalendarDays,
  Check,
  Clock3,
  Filter,
  Flame,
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
  reviewerEmployeeId: string;
  reviewerMembershipId: string;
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
    notes?: string | null;
  }>;
  totalTimeLoggedMinutes: number;
  workedTodayMinutes: number;
  wasReassigned: boolean;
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
  timeLoggedTasksPagination?: { page: number; pageSize: number; total: number; totalPages: number };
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
    managerEmployeeId: string;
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

const estimateVarianceLabel = (task: TaskBase) => {
  if (task.estimatedMinutes === null) return null;
  const variance = task.totalTimeLoggedMinutes - task.estimatedMinutes;
  if (variance === 0) return 'On estimate';
  return variance > 0
    ? `${formatMinutes(variance)} over`
    : `${formatMinutes(Math.abs(variance))} under`;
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
  const [selectedKpi, setSelectedKpi] = useState<'today_overdue' | 'review_pending' | 'priority' | 'active' | 'hold' | 'completed' | null>(null);
  const [kpiTasks, setKpiTasks] = useState<TaskSummary[]>([]);
  const [kpiPagination, setKpiPagination] = useState<{ page: number; pageSize: number; total: number; totalPages: number } | null>(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const kpiRequestId = useRef(0);
  const [timeLogExportOpen, setTimeLogExportOpen] = useState(false);
  const [timeLogExportFrom, setTimeLogExportFrom] = useState('');
  const [timeLogExportTo, setTimeLogExportTo] = useState('');
  const [timeLogExportPending, setTimeLogExportPending] = useState(false);
  const [dateFilteredTimeTasks, setDateFilteredTimeTasks] = useState<TaskSummary[]>([]);
  const [dateFilteredTimePagination, setDateFilteredTimePagination] = useState<{ page: number; pageSize: number; total: number; totalPages: number } | null>(null);
  const [dateFilteredTimeLoading, setDateFilteredTimeLoading] = useState(false);
  const timeLogRequestId = useRef(0);
  const todayStr = useMemo(
    () => formatDateKeyInTimeZone(new Date(), workspace.timeZone),
    [workspace.timeZone]
  );
  const tomorrowStr = useMemo(() => {
    const tomorrow = new Date(`${todayStr}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  }, [todayStr]);
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const [activeView, setActiveView] = useState<WorkManagementView>('my');
  const [reviewScope, setReviewScope] = useState<'received' | 'sent'>('received');
  useEffect(() => {
    if (activeView !== 'my' && selectedKpi) setSelectedKpi(null);
  }, [activeView, selectedKpi]);
  const [pendingReviewTaskId, setPendingReviewTaskId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const controller = useWorkManagementController<TaskBase, CategorySummary, TaskDetail['timeLogs'][number], TaskDetail, WorkspacePayload>({ today: todayStr, activeView, workspace, setWorkspace: (updater) => setWorkspace(updater), setPending, setPageError });
  const {
    selectedTaskId, setSelectedTaskId, taskDetail, setTaskDetail, taskDetailLoading,
    setTaskDetailLoading, taskDetailOpen, setTaskDetailOpen, runMutation,
    search, setSearch, categoryFilter, setCategoryFilter, projectFilter, setProjectFilter,
    timeLogProjectDraft, setTimeLogProjectDraft, timeLogCategoryDraft, setTimeLogCategoryDraft,
    statusFilter, setStatusFilter, workDate, setWorkDate, workDateInput, setWorkDateInput,
    timeLogDate, setTimeLogDate, timeLogRangeEnabled, setTimeLogRangeEnabled, timeLogFrom,
    setTimeLogFrom, timeLogTo, setTimeLogTo, timeLogFromInput, setTimeLogFromInput,
    timeLogToInput, setTimeLogToInput, timeLogRangeDraftEnabled, setTimeLogRangeDraftEnabled,
    timeLogFromDraft, setTimeLogFromDraft, timeLogToDraft, setTimeLogToDraft,
    timeLogFromDraftInput, setTimeLogFromDraftInput, timeLogToDraftInput, setTimeLogToDraftInput,
    dueFrom, setDueFrom, dueTo, setDueTo, dueFromInput, setDueFromInput, dueToInput,
    setDueToInput, startFrom, setStartFrom, startTo, setStartTo, startFromInput,
    setStartFromInput, startToInput, setStartToInput, priorityFilterPill, setPriorityFilterPill,
    clearFilters, categoryModalOpen, setCategoryModalOpen, taskModalOpen, setTaskModalOpen,
    taskCloseConfirmationOpen, setTaskCloseConfirmationOpen, statusModalOpen, setStatusModalOpen,
    holdModalOpen, setHoldModalOpen, timeLogModalOpen, setTimeLogModalOpen, reassignModalOpen,
    setReassignModalOpen, completionModalOpen, setCompletionModalOpen, completionLogDate,
    setCompletionLogDate, completionTimeMinutes, setCompletionTimeMinutes, completionNotes,
    setCompletionNotes, completionTask, setCompletionTask, bucketStartTask, setBucketStartTask,
    bucketStartCategoryId, setBucketStartCategoryId, editingCategory, setEditingCategory,
    editingTask, setEditingTask, editingTimeLogId, setEditingTimeLogId, viewingTimeLog,
    setViewingTimeLog, activeKebabTaskId, setActiveKebabTaskId, showFilters, setShowFilters,
    reviewModalOpen, setReviewModalOpen, loadingMoreTasks, setLoadingMoreTasks, loadMoreTasks, loadTaskDetail,
  } = controller;

  const [filterDraft, setFilterDraft] = useState({
    projectFilter, categoryFilter, statusFilter,
    startFrom, startFromInput, dueTo, dueToInput, workDate, workDateInput,
  });

  const selectKpi = useCallback(async (kpi: NonNullable<typeof selectedKpi>) => {
    const requestId = ++kpiRequestId.current;
    setSelectedKpi(kpi);
    setKpiTasks([]);
    setKpiPagination(null);
    setKpiLoading(true);
    try {
      const payload = await requestJson<{ tasks: TaskSummary[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } | null }>(`/api/ess/work-management/tasks?view=my&taskType=normal&dueState=all&includeArchived=false&activeFirst=true&kpi=${kpi}&page=1&pageSize=10`);
      if (requestId !== kpiRequestId.current) return;
      setKpiTasks(payload.tasks);
      setKpiPagination(payload.pagination);
    } catch (error) {
      if (requestId !== kpiRequestId.current) return;
      setPageError(error instanceof Error ? error.message : 'Unable to load KPI tasks');
    } finally {
      if (requestId === kpiRequestId.current) setKpiLoading(false);
    }
  }, [setPageError]);

  const loadMoreKpiTasks = useCallback(async () => {
    if (!selectedKpi || kpiLoading || !kpiPagination || kpiPagination.page >= kpiPagination.totalPages) return;
    const requestId = kpiRequestId.current;
    const kpi = selectedKpi;
    setKpiLoading(true);
    try {
      const page = kpiPagination.page + 1;
      const payload = await requestJson<{ tasks: TaskSummary[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } | null }>(`/api/ess/work-management/tasks?view=my&taskType=normal&dueState=all&includeArchived=false&activeFirst=true&kpi=${kpi}&page=${page}&pageSize=${kpiPagination.pageSize}`);
      if (requestId !== kpiRequestId.current) return;
      setKpiTasks((current) => [...current, ...payload.tasks]);
      if (payload.pagination) setKpiPagination(payload.pagination);
    } catch (error) {
      if (requestId !== kpiRequestId.current) return;
      setPageError(error instanceof Error ? error.message : 'Unable to load more KPI tasks');
    } finally {
      if (requestId === kpiRequestId.current) setKpiLoading(false);
    }
  }, [kpiLoading, kpiPagination, selectedKpi, setPageError]);

  const exportTimeLogs = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!timeLogExportFrom || !timeLogExportTo || timeLogExportFrom > timeLogExportTo) return;
    setTimeLogExportPending(true);
    try {
      const pageSize = 100;
      const firstPage = await requestJson<{ tasks: TaskSummary[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>(`/api/ess/work-management/tasks?timeLogged=true&page=1&pageSize=${String(pageSize)}`);
      const tasks = [...firstPage.tasks];
      for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
        const payload = await requestJson<{ tasks: TaskSummary[] }>(`/api/ess/work-management/tasks?timeLogged=true&page=${String(page)}&pageSize=${String(pageSize)}`);
        tasks.push(...payload.tasks);
      }

      const csvCell = (value: string | number | null | undefined) => `"${String(value ?? '').replaceAll('"', '""')}"`;
      const rows: string[][] = [[
        'Project',
        'Client',
        'Status',
        'Log Date',
        'Minutes',
        'Priority',
        'Assignee',
        'Logged By',
        'Task Title',
        'Task Description',
        'Start Date',
        'Due Date',
        'Work Log Description',
        'Category',
        'Assigned By'
      ]];
      for (const task of tasks) {
        const project = task.workspaceProjectId
          ? workspace.workspaceProjects.find((item) => item.id === task.workspaceProjectId)
          : null;
        const projectLabel = project ? `${project.projectCode} - ${project.name}` : '-';
        const clientLabel = project ? `${project.client.clientCode} - ${project.client.displayName}` : '-';
        for (const entry of task.workLogEntries) {
          const logDate = dateKeyInTimeZone(entry.logDate, workspace.timeZone);
          if (logDate < timeLogExportFrom || logDate > timeLogExportTo) continue;
          rows.push([
            projectLabel,
            clientLabel,
            labelize(task.status),
            formatDate(entry.logDate),
            String(entry.minutesSpent),
            labelize(task.priority),
            task.assignee.displayName,
            workspace.currentEmployee.displayName,
            task.title,
            task.description ?? '',
            formatDate(task.startDate),
            formatDate(task.dueDate),
            entry.notes ?? '',
            task.category?.name ?? 'No category',
            task.assignedBy.displayName
          ]);
        }
      }
      const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `time-logs-${timeLogExportFrom}-to-${timeLogExportTo}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      setTimeLogExportOpen(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to export time logs');
    } finally {
      setTimeLogExportPending(false);
    }
  }, [setPageError, timeLogExportFrom, timeLogExportTo, workspace.currentEmployee.displayName, workspace.timeZone, workspace.workspaceProjects]);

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
  useEffect(() => {
    if (taskDetailLoading) {
      setReviewModalOpen(false);
      setReviewerEmployeeId('');
    }
  }, [taskDetailLoading, setReviewModalOpen]);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskListScrollRef = useRef<HTMLDivElement | null>(null);
  const selectedTaskIdRef = useRef<string | null>(null);
  const taskFocusAfterRefreshRef = useRef<string | null>(null);
  const taskScrollAfterRefreshRef = useRef<number | null>(null);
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

  const workspaceLoader = useWorkspaceLoader<WorkspacePayload>({
    onLoaded: (payload) => setWorkspace(payload),
    onPendingChange: setPending,
    onError: setPageError
  });
  const loadWorkspace = useCallback(async (force = false) => {
    const activeElement = document.activeElement;
    const focusedTaskId = activeElement instanceof HTMLElement
      ? activeElement.closest<HTMLElement>('[data-task-id]')?.dataset.taskId
      : undefined;
    const taskIdToRestore = focusedTaskId ?? selectedTaskIdRef.current;
    taskFocusAfterRefreshRef.current = taskIdToRestore ?? null;
    taskScrollAfterRefreshRef.current = taskListScrollRef.current?.scrollTop ?? null;
    await workspaceLoader(force);
  }, [workspaceLoader]);

  const runMutationForController = async (operation: () => Promise<unknown>, options: { errorMessage: string }) => runMutation(operation, options);
  const { archiveCategory: archiveCategoryMutation, archiveTask: archiveTaskMutation, updateStatus: updateStatusMutation, saveTimeLog: saveTimeLogMutation, deleteTimeLog: deleteTimeLogMutation, reassignTask: reassignTaskMutation, submitReview: submitReviewMutation, postReviewComment: postReviewCommentMutation, decideReview: decideReviewMutation } = useWorkManagementMutations({ runMutation: runMutationForController, loadWorkspace, loadTaskDetail, selectedTaskId, setTaskDetailOpen, setTaskDetail, setSelectedTaskId });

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
  const isActivityView = activeView === 'activity';

  useEffect(() => {
    if (!isTimeView) return;
    const requestId = ++timeLogRequestId.current;
    setDateFilteredTimeTasks([]);
    setDateFilteredTimePagination(null);
    setDateFilteredTimeLoading(true);
    const params = new URLSearchParams({ timeLogged: 'true', page: '1', pageSize: '10' });
    if (timeLogRangeEnabled) {
      if (timeLogFrom) params.set('workLogStartDate', timeLogFrom);
      if (timeLogTo) params.set('workLogEndDate', timeLogTo);
    } else if (timeLogDate) {
      params.set('workLogStartDate', timeLogDate);
      params.set('workLogEndDate', timeLogDate);
    }
    void requestJson<{ tasks: TaskSummary[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>(`/api/ess/work-management/tasks?${params.toString()}`)
      .then((payload) => {
        if (requestId !== timeLogRequestId.current) return;
        setDateFilteredTimeTasks(payload.tasks);
        setDateFilteredTimePagination(payload.pagination);
      })
      .catch((error: unknown) => {
        if (requestId === timeLogRequestId.current) setPageError(error instanceof Error ? error.message : 'Unable to load time logs');
      })
      .finally(() => {
        if (requestId === timeLogRequestId.current) setDateFilteredTimeLoading(false);
      });
    return () => {
      if (timeLogRequestId.current === requestId) timeLogRequestId.current += 1;
    };
  }, [isTimeView, setPageError, timeLogDate, timeLogFrom, timeLogRangeEnabled, timeLogTo]);

  const loadMoreDateFilteredTimeTasks = useCallback(async () => {
    if (!dateFilteredTimePagination || dateFilteredTimeLoading || dateFilteredTimePagination.page >= dateFilteredTimePagination.totalPages) return;
    const requestId = timeLogRequestId.current;
    setDateFilteredTimeLoading(true);
    try {
      const params = new URLSearchParams({ timeLogged: 'true', page: String(dateFilteredTimePagination.page + 1), pageSize: String(dateFilteredTimePagination.pageSize) });
      if (timeLogRangeEnabled) {
        if (timeLogFrom) params.set('workLogStartDate', timeLogFrom);
        if (timeLogTo) params.set('workLogEndDate', timeLogTo);
      } else if (timeLogDate) {
        params.set('workLogStartDate', timeLogDate);
        params.set('workLogEndDate', timeLogDate);
      }
      const payload = await requestJson<{ tasks: TaskSummary[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>(`/api/ess/work-management/tasks?${params.toString()}`);
      if (requestId !== timeLogRequestId.current) return;
      setDateFilteredTimeTasks((current) => [...current, ...payload.tasks]);
      setDateFilteredTimePagination(payload.pagination);
    } catch (error) {
      if (requestId === timeLogRequestId.current) setPageError(error instanceof Error ? error.message : 'Unable to load more time logs');
    } finally {
      if (requestId === timeLogRequestId.current) setDateFilteredTimeLoading(false);
    }
  }, [dateFilteredTimeLoading, dateFilteredTimePagination, setPageError, timeLogDate, timeLogFrom, timeLogRangeEnabled, timeLogTo]);
  const setQuickTimeLogDate = (nextDate: string) => {
    setTimeLogRangeEnabled(false);
    setTimeLogFrom('');
    setTimeLogTo('');
    setTimeLogFromInput('');
    setTimeLogToInput('');
    setTimeLogDate(nextDate);
  };
  const { timeLoggedTasks, activeTasks, filteredCategories, selectedProjectCategories, availableTaskClients, availableTaskProjects, availableTaskAssignees, defaultAssigneeForProject, bucketStartCategories, taskStats } = useWorkManagementDerivedState<TaskSummary, CategorySummary, WorkspacePayload['workspaceProjects'][number], WorkspacePayload>({ workspace, activeView, taskForm, bucketStartTask, todayStr, tomorrowStr, projectFilter, search });

  const selfActivityInitialWorkspace = useMemo<TeamActivityPayload>(() => ({
    employees: [{
      id: workspace.currentEmployee.id,
      membershipId: '',
      displayName: workspace.currentEmployee.displayName,
      email: workspace.currentEmployee.email
    }],
    workspaceProjects: workspace.workspaceProjects,
    tasks: workspace.myTasks
  }), [workspace.currentEmployee, workspace.myTasks, workspace.workspaceProjects]);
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

  const visibleTasks = useWorkManagementTaskFilters({
    tasks: isTimeView ? dateFilteredTimeTasks : selectedKpi ? kpiTasks : myTasks,
    activeView,
    categoryFilter,
    projectFilter,
    statusFilter,
    search,
    workDate,
    timeLogDate,
    timeLogRangeEnabled,
    timeLogFrom,
    timeLogTo,
    dueTo,
    startFrom,
    priorityFilterPill,
    todayStr,
    tomorrowStr,
    timeZone: workspace.timeZone,
    preserveOrder: Boolean(selectedKpi),
  });
  const taskLoadTotal = isTimeView
    ? dateFilteredTimePagination?.total ?? 0
    : selectedKpi
      ? kpiPagination?.total ?? 0
      : activeView === 'archived'
        ? workspace.taskPagination.archived.total
        : activeView === 'my'
          ? workspace.taskPagination.my.total
          : 0;
  const loadedTaskCount = isTimeView
    ? dateFilteredTimeTasks.length
    : selectedKpi
      ? kpiTasks.length
      : activeView === 'archived'
        ? workspace.archivedTasks.length
        : activeView === 'my'
          ? myTasks.length
          : 0;
  const isDefaultMyTodoView = activeView === 'my'
    && !selectedKpi
    && statusFilter.length === 0
    && projectFilter.length === 0
    && categoryFilter.length === 0
    && !search.trim()
    && !workDate
    && !startFrom
    && !dueTo
    && priorityFilterPill === 'all';
  const remainingTaskCount = isDefaultMyTodoView
    ? getMyTodoRemainingCount(myTasks, taskStats.activeWork + taskStats.holdTasks + taskStats.reviewPending)
    : Math.max(0, taskLoadTotal - loadedTaskCount);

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

  const { receivedReviews, sentReviews } = useWorkManagementReviewFilters({
    reviewInbox: workspace.reviewInbox,
    submittedReviews: workspace.submittedReviews,
    search,
    projectFilter,
    categoryFilter,
    statusFilter,
    dueFrom,
    dueTo,
    startFrom,
    startTo,
    priorityFilterPill,
    todayStr,
    timeZone: workspace.timeZone,
  });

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
    if (!categoryForm.name.trim()) { setSurfaceError('category', 'Category name is required.'); return; }
    if (!categoryForm.workspaceProjectId) { setSurfaceError('category', 'Workspace project is required.'); return; }
    if (!editingCategory) { setSurfaceError('category', 'Create categories from the workspace project page.'); return; }
    const result = await runMutation(() => updateCategory(editingCategory.id, categoryForm), { surface: 'category', errorMessage: 'Unable to save category', clearSurface: clearSurfaceFeedback, setSurfaceError });
    if (result === undefined) return;
    await loadWorkspace();
    setSurfaceSuccess('category', 'Category updated.', () => { setCategoryModalOpen(false); resetCategoryForm(); });
  };

  const submitTask = async () => {
    const taskPayload = { ...taskForm, estimatedMinutes: taskForm.estimatedMinutes.trim() ? Number(taskForm.estimatedMinutes) : null };
    if (taskForm.taskType !== 'bucket') {
      if (!taskForm.dueDate) { setSurfaceError('task', 'Due date is required.'); return; }
      if (taskForm.startDate && taskForm.startDate > taskForm.dueDate) { setSurfaceError('task', 'Start date cannot be after due date.'); return; }
    }
    const movingInProgressTaskToBucket = Boolean(editingTask && editingTask.taskType !== 'bucket' && taskForm.taskType === 'bucket' && editingTask.status === 'in_progress');
    if (movingInProgressTaskToBucket && !taskTypeChangeReason.trim()) { setSurfaceError('task', 'Please provide a reason before moving an in-progress task to the bucket.'); return; }
    if (!editingTask && taskForm.taskType === 'bucket' && (!taskForm.workspaceProjectId || !taskForm.title.trim())) { setSurfaceError('task', 'Bucket items require a title and project. Activity is optional.'); return; }
    clearSurfaceFeedback('task');
    if (!editingTask && taskForm.taskType === 'bucket') {
      const result = await runMutation(() => createTask({ taskType: 'bucket', workspaceProjectId: taskForm.workspaceProjectId, title: taskForm.title, description: taskForm.description, priority: taskForm.priority }), { surface: 'task', errorMessage: 'Unable to save task', clearSurface: clearSurfaceFeedback, setSurfaceError });
      if (result === undefined) return;
      await loadWorkspace(true);
      setSurfaceSuccess('task', 'Bucket item added.', () => { setTaskModalOpen(false); resetTaskForm(); });
      return;
    }
    if (editingTask) {
      const result = await runMutation(() => updateTask(editingTask.id, { ...taskPayload, reason: taskTypeChangeReason.trim() || null }), { surface: 'task', errorMessage: 'Unable to save task', clearSurface: clearSurfaceFeedback, setSurfaceError });
      if (result === undefined) return;
      await loadWorkspace(true);
      if (selectedTaskId === editingTask.id) await loadTaskDetail(editingTask.id, false);
      setSurfaceSuccess('task', 'Task updated.', () => { setTaskModalOpen(false); resetTaskForm(); });
      return;
    }
    const createdPayload = await runMutation(() => createTask<{ task: TaskSummary }>(taskPayload), { surface: 'task', errorMessage: 'Unable to save task', clearSurface: clearSurfaceFeedback, setSurfaceError });
    if (!createdPayload) return;
    setActiveView('my'); setPriorityFilterPill('all');
    await loadWorkspace(true);
    if (createdPayload.task.taskType === 'normal' && createdPayload.task.assignee.employeeId === workspace.currentEmployee.id) {
      setWorkspace((current) => ({ ...current, myTasks: current.myTasks.some((task) => task.id === createdPayload.task.id) ? current.myTasks : [createdPayload.task, ...current.myTasks] }));
    }
    setSurfaceSuccess('task', 'Task created.', () => { setTaskModalOpen(false); resetTaskForm(); });
  };

  const archiveCategory = async (category: CategorySummary) => {
    await archiveCategoryMutation(category.id);
  };

  const archiveTask = async (task: TaskBase) => {
    await archiveTaskMutation(task.id);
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

    const taskId = editingTask.id;
    const result = await runMutation(() => updateTaskStatus(taskId, { status: 'on_hold', reason: holdReason.trim(), logDate: holdLogDate, minutesSpent: Number(holdMinutes), notes: holdNotes.trim() || null }), { errorMessage: 'Unable to pause task' });
    if (result === undefined) return;
    setHoldModalOpen(false); setEditingTask(null); setHoldReason(''); setHoldLogDate(todayStr); setHoldMinutes('60'); setHoldNotes('');
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
  };

  const submitStatus = async () => {
    if (!editingTask) return;
    const isReopeningCompletedTask = editingTask.status === 'completed' && statusDraft === 'in_progress';
    if (isReopeningCompletedTask && !statusReason.trim()) { setSurfaceError('status', 'Please provide a reason for reopening this task.'); return; }
    if (isReopeningCompletedTask && !reopenDueDate) { setSurfaceError('status', 'Please provide the new end date for the reopened task.'); return; }
    const result = await runMutation(() => updateTaskStatus(editingTask.id, { status: statusDraft, reason: statusReason.trim() || null, ...(isReopeningCompletedTask ? { dueDate: reopenDueDate } : {}) }), { surface: 'status', errorMessage: 'Unable to update status', clearSurface: clearSurfaceFeedback, setSurfaceError });
    if (result === undefined) return;
    await loadWorkspace();
    if (selectedTaskId === editingTask.id) await loadTaskDetail(editingTask.id, false);
    setSurfaceSuccess('status', 'Task status updated.', () => { setStatusModalOpen(false); setEditingTask(null); setStatusReason(''); setReopenDueDate(''); });
  };

  const updateTaskStatusInline = async (task: TaskBase, newStatus: string, confirmedBucketStart = false, categoryId?: string) => {
    if (newStatus === 'in_progress' && task.taskType === 'bucket' && !confirmedBucketStart) { setBucketStartTask(task); setBucketStartCategoryId(task.category?.id ?? ''); return; }
    if (newStatus === 'completed') { setCompletionTask(task); setCompletionLogDate(todayStr); setCompletionTimeMinutes('60'); setCompletionNotes(''); setCompletionModalOpen(true); return; }
    const updated = await updateStatusMutation(task.id, newStatus, categoryId ? { categoryId } : {});
    if (!updated) return;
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

    const taskId = editingTask.id;
    const timeLogPayload = { logDate: timeLogForm.logDate, minutesSpent: Number(timeLogForm.minutesSpent), notes: timeLogForm.notes };
    const saved = await saveTimeLogMutation(taskId, editingTimeLogId, timeLogPayload);
    if (!saved) return;
    setSurfaceSuccess('timeLog', editingTimeLogId ? 'Time log updated.' : 'Time logged.', () => { setTimeLogModalOpen(false); setEditingTask(null); setEditingTimeLogId(null); });
  };

  const deleteTimeLog = async (taskId: string, timeLogId: string) => {
    if (!window.confirm('Delete this work log entry?')) {
      return;
    }

    const deleted = await deleteTimeLogMutation(taskId, timeLogId);
    if (!deleted) return;
    setSurfaceSuccess('timeLog', 'Time log removed.', () => { setEditingTimeLogId(null); });
  };

  const openReassignModal = (task: TaskBase) => {
    setEditingTask(task);
    setReassignEmployeeId(task.assignee.employeeId);
    clearSurfaceFeedback('reassign');
    setReassignModalOpen(true);
  };

  const submitReassign = async () => {
    if (!editingTask) return;
    const taskId = editingTask.id;
    const reassigned = await reassignTaskMutation(taskId, reassignEmployeeId);
    if (!reassigned) return;
    setSurfaceSuccess('reassign', 'Task reassigned.', () => { setReassignModalOpen(false); setEditingTask(null); });
  };

  const submitForReview = async () => {
    if (!taskDetail || !reviewerEmployeeId) return;
    const taskId = taskDetail.id;
    const submitted = await submitReviewMutation(taskId, reviewerEmployeeId, reviewSubmissionNote);
    if (!submitted) return;
    setReviewerEmployeeId('');
    setReviewSubmissionNote('');
    setReviewModalOpen(false);
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
  };

  const submitCompletion = async () => {
    if (!completionTask) return;
    const taskId = completionTask.id;
    const mins = Number(completionTimeMinutes);
    const result = await runMutation(() => completeTask(taskId, { logDate: completionLogDate, minutesSpent: mins, notes: completionNotes || 'Task completed' }), { errorMessage: 'Unable to complete task' });
    if (result === undefined) return;
    setCompletionModalOpen(false); setTimeLogModalOpen(false); setCompletionLogDate(todayStr); setCompletionTimeMinutes('60'); setCompletionNotes(''); setCompletionTask(null); setEditingTask(null); setEditingTimeLogId(null);
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
  };

  const postReviewComment = async (reviewId: string) => {
    if (!taskDetail || !reviewComment.trim()) return;
    const taskId = taskDetail.id;
    const posted = await postReviewCommentMutation(taskId, reviewId, reviewComment);
    if (!posted) return;
    setReviewComment('');
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
  };

  const decideReview = async (reviewId: string, action: 'approve' | 'request-changes', decisionNote: string) => {
    if (!taskDetail) return;
    const taskId = taskDetail.id;
    const decided = await decideReviewMutation(taskId, reviewId, action, decisionNote.trim() || null);
    if (!decided) return;
    setReviewComment('');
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
                setSelectedKpi(null);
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
                activeView === 'activity'
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
              onClick={() => {
                setActiveView('activity');
                setSelectedKpi(null);
                setShowFilters(false);
              }}
            >
              My Activity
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
              Time Logged {(workspace.timeLoggedTasksPagination?.total ?? timeLoggedTasks.length) ? `(${String(workspace.timeLoggedTasksPagination?.total ?? timeLoggedTasks.length)})` : ''}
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

        {isActivityView ? (
          <SelfActivityWorkspace
            initialWorkspace={selfActivityInitialWorkspace}
            employeeId={workspace.currentEmployee.id}
            onLoadTaskDetail={loadTaskDetail}
          />
        ) : (
        <>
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
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn-secondary" onClick={() => setTimeLogExportOpen(true)}>Export CSV</button>
                <div className="rounded-2xl border border-blue-200 bg-blue-50 px-5 py-3 text-right">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Total time</p>
                  <p className="mt-1 text-2xl font-bold text-blue-950">
                    {formatMinutes(visibleTasks.reduce((total, task) => total + workedMinutesForSelectedDate(task), 0))}
                  </p>
                </div>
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
                  void selectKpi('today_overdue');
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
                  void selectKpi('review_pending');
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
                  void selectKpi('priority');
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
                  void selectKpi('active');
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
                  void selectKpi('hold');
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
                  void selectKpi('completed');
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
                        setSelectedKpi(null);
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
                    if (!showFilters) {
                      setFilterDraft({
                        projectFilter, categoryFilter, statusFilter,
                        startFrom, startFromInput, dueTo, dueToInput, workDate, workDateInput,
                      });
                    }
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
                  <CheckboxDropdown label="Project" placeholder="Select projects" selectedValues={isTimeView ? timeLogProjectDraft : filterDraft.projectFilter} onChange={(projectFilter) => { if (isTimeView) { setTimeLogProjectDraft(projectFilter); } else { setFilterDraft((current) => ({ ...current, projectFilter, categoryFilter: current.categoryFilter.filter((id) => workspace.categories.some((category) => category.id === id && (projectFilter.length === 0 || Boolean(category.workspaceProjectId && projectFilter.includes(category.workspaceProjectId))))) })); } }} options={workspace.workspaceProjects.map((project) => ({ value: project.id, label: `${project.projectCode} | ${project.name}` }))} emptyMeansAll />
                </label>
                {!isCategoryView ? (
                  <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Category
                    <CheckboxDropdown label="Category" placeholder="Select categories" selectedValues={isTimeView ? timeLogCategoryDraft : filterDraft.categoryFilter} onChange={(categoryFilter) => { if (isTimeView) { setTimeLogCategoryDraft(categoryFilter); } else { setFilterDraft((current) => ({ ...current, categoryFilter })); } }} options={workspace.categories.filter((category) => { const selectedProjects = isTimeView ? timeLogProjectDraft : filterDraft.projectFilter; return selectedProjects.length === 0 || (category.workspaceProjectId ? selectedProjects.includes(category.workspaceProjectId) : false); }).map((category) => ({ value: category.id, label: category.name }))} emptyMeansAll />
                  </label>
                ) : null}
                {isMyView || isReviewView ? (
                  <>
                    <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      {isMyView ? 'Status (active by default)' : 'Status'}
                      <CheckboxDropdown
                        label={isMyView ? 'Status (active by default)' : 'Status'}
                        placeholder="Select statuses"
                        selectedValues={filterDraft.statusFilter}
                        onChange={(statusFilter) => { setFilterDraft((current) => ({ ...current, statusFilter })); }}
                        emptyMeansAll
                        options={['pending', 'in_progress', 'awaiting_review', 'completed', 'on_hold', 'cancelled'].map((status) => ({ value: status, label: labelize(status) }))}
                      />
                    </label>
                    <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Start date
                      <TenantDateFilterInput label="Start date" displayValue={filterDraft.startFromInput} isoValue={filterDraft.startFrom} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setFilterDraft((current) => ({ ...current, startFromInput: displayValue, startFrom: isoValue, ...(!isoValue ? { dueToInput: '', dueTo: '' } : {}) })); }} />
                    </label>
                    <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      End date
                      <span title={!filterDraft.startFrom ? 'Select a start date first' : undefined}>
                        <TenantDateFilterInput label="End date" displayValue={filterDraft.dueToInput} isoValue={filterDraft.dueTo} settings={dateDisplaySettings} dateHint={dateHint} disabled={!filterDraft.startFrom} onChange={(displayValue, isoValue) => { setFilterDraft((current) => ({ ...current, dueToInput: displayValue, dueTo: isoValue })); }} />
                      </span>
                      {!filterDraft.startFrom ? <span className="text-[11px] font-medium normal-case tracking-normal text-amber-700">Select a start date first.</span> : null}
                    </label>
                  </>
                ) : null}
                {isMyView ? (
                  <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Work done date
                    <TenantDateFilterInput label="Work done date" displayValue={filterDraft.workDateInput} isoValue={filterDraft.workDate} settings={dateDisplaySettings} dateHint={dateHint} onChange={(displayValue, isoValue) => { setFilterDraft((current) => ({ ...current, workDateInput: displayValue, workDate: isoValue })); }} />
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
                <button
                  type="button"
                  onClick={() => {
                    if (isTimeView) {
                        setProjectFilter(timeLogProjectDraft);
                        setCategoryFilter(timeLogCategoryDraft);
                        setTimeLogRangeEnabled(timeLogRangeDraftEnabled);
                        setTimeLogFrom(timeLogFromDraft);
                        setTimeLogTo(timeLogToDraft);
                        setTimeLogFromInput(timeLogFromDraftInput);
                        setTimeLogToInput(timeLogToDraftInput);
                      } else {
                        setProjectFilter(filterDraft.projectFilter);
                        setCategoryFilter(filterDraft.categoryFilter);
                        setStatusFilter(filterDraft.statusFilter);
                        setStartFrom(filterDraft.startFrom);
                        setStartFromInput(filterDraft.startFromInput);
                        setDueTo(filterDraft.dueTo);
                        setDueToInput(filterDraft.dueToInput);
                        setWorkDate(filterDraft.workDate);
                        setWorkDateInput(filterDraft.workDateInput);
                      }
                      setShowFilters(false);
                    }}
                    className="btn-primary !py-2 !px-4 text-xs font-semibold"
                  >
                    Apply Filters
                  </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterDraft({
                      projectFilter: [], categoryFilter: [], statusFilter: [],
                      startFrom: '', startFromInput: '', dueTo: '', dueToInput: '', workDate: '', workDateInput: '',
                    });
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
              <ReviewsView
                receivedReviews={receivedReviews}
                sentReviews={sentReviews}
                reviewScope={reviewScope}
                dateDisplaySettings={dateDisplaySettings}
                onReviewScopeChange={setReviewScope}
                onOpenTask={(taskId) => { void loadTaskDetail(taskId); }}
                statusTone={statusTone}
              />
            ) : isCategoryView ? (
              <CategoriesView
                categories={filteredCategories}
                workspaceProjects={workspace.workspaceProjects}
                onEditCategory={(category) => openCategoryModal(category)}
                onArchiveCategory={(category) => { void archiveCategory(category); }}
              />
            ) : visibleTasks.length === 0 && ((selectedKpi && kpiLoading) || (isTimeView && dateFilteredTimeLoading)) ? (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />Loading matching tasks…</div>
            ) : visibleTasks.length === 0 ? (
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
                      setSelectedKpi(null);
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
                <TaskQueuePanel
                  title={isTimeView ? 'TIME-LOGGED TASKS' : 'TASK LIST'}
                  count={visibleTasks.length}
                  canClear={Boolean(startFrom || startTo || dueFrom || dueTo || projectFilter.length > 0 || categoryFilter.length > 0 || statusFilter.length > 0 || search || priorityFilterPill !== 'all' || timeLogRangeEnabled)}
                  loading={isTimeView ? dateFilteredTimeLoading : selectedKpi ? kpiLoading : loadingMoreTasks}
                  hasMore={isTimeView
                    ? Boolean(dateFilteredTimePagination && dateFilteredTimePagination.page < dateFilteredTimePagination.totalPages)
                    : selectedKpi
                    ? Boolean(kpiPagination && kpiPagination.page < kpiPagination.totalPages)
                    : activeView === 'archived'
                        ? workspace.taskPagination.archived.page < workspace.taskPagination.archived.totalPages
                        : activeView === 'my' && workspace.taskPagination.my.page < workspace.taskPagination.my.totalPages}
                  remainingCount={remainingTaskCount}
                  scrollRef={taskListScrollRef}
                  subtitle={isArchivedView ? 'ARCHIVED TASK HISTORY' : priorityFilterPill === 'today' ? 'ACTIVE TODAY' : priorityFilterPill === 'overdue' ? 'ALL OVERDUE TASKS' : priorityFilterPill === 'today_overdue' ? 'TODAY & OVERDUE' : priorityFilterPill === 'priority' ? 'HIGH / URGENT DUE TODAY OR TOMORROW' : priorityFilterPill === 'active' ? 'PENDING AND IN PROGRESS' : 'MY TO-DO: OVERDUE - TODAY - TOMORROW - UPCOMING'}
                  onClear={() => { setSelectedKpi(null); clearFilters(); }}
                  onLoadMore={() => { if (isTimeView) void loadMoreDateFilteredTimeTasks(); else if (selectedKpi) void loadMoreKpiTasks(); else void loadMoreTasks(); }}
                >
                  <TaskQueueItems
                    tasks={visibleTasks}
                    selectedTaskId={selectedTaskId}
                    isArchivedView={isArchivedView}
                    isBucketView={isBucketView}
                    timeZone={workspace.timeZone}
                    projects={workspace.workspaceProjects}
                    latestWorkLogDate={latestWorkLogDate as unknown as (task: TaskListItemTask) => string | null}
                    getFriendlyDueDate={getFriendlyDueDate}
                    workedMinutesForSelectedDate={workedMinutesForSelectedDate as unknown as (task: TaskListItemTask) => number}
                    getLatestReviewOutcome={getLatestReviewOutcome as unknown as (task: TaskListItemTask) => string | null}
                    getRibbonStyles={getTaskRibbonStyles}
                    getStatusClassName={(status) => statusTone(status).replace('hover:', 'no-hover:')}
                    getStatusText={labelize}
                    onSelect={(taskId) => { void loadTaskDetail(taskId, false); }}
                  />
                </TaskQueuePanel>

                {/* Right Panel: Focus Card Details */}
                <TaskFocusPanel loading={taskDetailLoading} hasTask={Boolean(taskDetail)}>
                  {taskDetail ? <>

                        <TaskFocusHeader
                          task={taskDetail}
                          projectLabel={taskDetail.workspaceProjectId ? (() => { const project = workspace.workspaceProjects.find((item) => item.id === taskDetail.workspaceProjectId); return project ? project.projectCode + ' | ' + project.name : 'Project'; })() : null}
                          pending={pending}
                          statusClassName={statusTone(taskDetail.status).replace('hover:', 'no-hover:')}
                          onAddTime={() => openTimeLogModal(taskDetail)}
                          onEdit={() => openTaskModal(taskDetail)}
                          onArchive={() => { void archiveTask(taskDetail); }}
                          onStart={() => { void updateTaskStatusInline(taskDetail, 'in_progress'); }}
                          onPause={() => openHoldModal(taskDetail)}
                          onCancel={() => { void updateTaskStatusInline(taskDetail, 'cancelled'); }}
                          onComplete={() => { void updateTaskStatusInline(taskDetail, 'completed'); }}
                          onSubmitForReview={(reviewerId) => { setReviewerEmployeeId(reviewerId); setReviewModalOpen(true); }}
                          onReopen={() => openStatusModal(taskDetail)}
                        />

                        <TaskDetailOverview
                          task={taskDetail}
                          formatDate={formatDate}
                          renderFormattedContent={renderFormattedContent}
                          onAddDescription={() => openTaskModal(taskDetail)}
                        />

                        {/* Send for Review is now handled via side drawer modal */}

                        <TaskReviewHistory
                          reviews={taskDetail.reviews}
                          currentEmployeeId={workspace.currentEmployee.id}
                          reviewComment={reviewComment}
                          pending={pending}
                          dateDisplaySettings={dateDisplaySettings}
                          renderFormattedContent={renderFormattedContent}
                          onReviewCommentChange={setReviewComment}
                          onPostComment={(reviewId) => { void postReviewComment(reviewId); }}
                          onDecide={(reviewId, action, note) => { void decideReview(reviewId, action, note); }}
                        />

                        {/* Time Log & Activity Timeline Section */}
                        <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                          {/* Time logs */}
                          <TaskTimeLogHistory
                            timeLogs={taskDetail.timeLogs}
                            canLogTime={taskDetail.permissions.canLogTime}
                            pending={pending}
                            formatDate={formatDate}
                            renderFormattedContent={renderFormattedContent}
                            onAdd={() => openTimeLogModal(taskDetail)}
                            onView={setViewingTimeLog}
                            onEdit={(entry) => openTimeLogModal(taskDetail, entry)}
                            onDelete={(entry) => { void deleteTimeLog(taskDetail.id, entry.id); }}
                          />

                          <TaskActivityHistory
                            activity={taskDetail.activity}
                            taskTitle={taskDetail.title || 'this task'}
                            dateDisplaySettings={dateDisplaySettings}
                          />
                        </div>

                        <TaskDetailActions
                          canReassign={taskDetail.permissions.canReassign}
                          canArchive={taskDetail.permissions.canArchive}
                          pending={pending}
                          onReassign={() => openReassignModal(taskDetail)}
                          onArchive={() => {
                            void archiveTask(taskDetail);
                            setSelectedTaskId(null);
                            setTaskDetail(null);
                          }}
                        />
                  </> : null}
                </TaskFocusPanel>
              </div>
            )}
          </div>
        </>
        )}
      </section>

      {reviewModalOpen && taskDetail ? (
        <ReviewSubmissionModal
          reviewers={taskDetail.reviewerOptions}
          reviewerId={reviewerEmployeeId}
          note={reviewSubmissionNote}
          pending={pending}
          onReviewerChange={setReviewerEmployeeId}
          onNoteChange={setReviewSubmissionNote}
          onSubmit={() => void submitForReview()}
          onClose={() => {
            setReviewModalOpen(false);
            setReviewerEmployeeId('');
            setReviewSubmissionNote('');
          }}
        />
      ) : null}

      {categoryModalOpen ? <CategoryModal form={categoryForm} projects={workspace.workspaceProjects} showDirectReportsOption={workspace.currentEmployee.directReportsCount > 0} feedback={surfaceFeedback.category} pending={pending} onChange={(patch) => setCategoryForm((current) => ({ ...current, ...patch }))} onSubmit={() => { void submitCategory(); }} onClose={() => { setCategoryModalOpen(false); resetCategoryForm(); }} /> : null}

      <TaskFormModal
        open={taskModalOpen}
        editingTask={editingTask}
        form={taskForm}
        taskTypeChangeReason={taskTypeChangeReason}
        feedback={surfaceFeedback.task}
        pending={pending}
        clients={availableTaskClients}
        projects={availableTaskProjects}
        categories={selectedProjectCategories}
        assignees={availableTaskAssignees}
        today={todayStr}
        dateHint={dateHint}
        dateDisplaySettings={dateDisplaySettings}
        onChange={(patch) => setTaskForm((current) => ({ ...current, ...patch }))}
        onClientChange={(clientId) => setTaskForm((current) => {
          const selectedProject = workspace.workspaceProjects.find((project) => project.id === current.workspaceProjectId);
          const projectStillMatches = selectedProject?.client.id === clientId;
          return { ...current, clientId, workspaceProjectId: projectStillMatches ? current.workspaceProjectId : '', categoryId: projectStillMatches ? current.categoryId : '', assigneeEmployeeId: projectStillMatches ? defaultAssigneeForProject(current.workspaceProjectId, current.assigneeEmployeeId) : '' };
        })}
        onProjectChange={(workspaceProjectId) => {
          const project = workspace.workspaceProjects.find((item) => item.id === workspaceProjectId);
          setTaskForm((current) => ({ ...current, clientId: project?.client.id ?? current.clientId, workspaceProjectId, categoryId: '', assigneeEmployeeId: current.taskType === 'bucket' ? '' : defaultAssigneeForProject(workspaceProjectId) }));
        }}
        onTaskTypeChange={(taskType) => setTaskForm((current) => ({ ...current, taskType, assigneeEmployeeId: taskType === 'bucket' ? '' : defaultAssigneeForProject(current.workspaceProjectId, current.assigneeEmployeeId) }))}
        onCategoryChange={(categoryId) => {
          const category = selectedProjectCategories.find((item) => item.id === categoryId);
          setTaskForm((current) => ({ ...current, categoryId, workspaceProjectId: current.workspaceProjectId || category?.workspaceProjectId || '', assigneeEmployeeId: current.taskType === 'bucket' ? '' : defaultAssigneeForProject(current.workspaceProjectId || category?.workspaceProjectId || '', current.assigneeEmployeeId) }));
        }}
        onTaskTypeChangeReason={setTaskTypeChangeReason}
        onSubmit={() => { void submitTask(); }}
        onClose={requestTaskModalClose}
        formatDisplayDate={formatDisplayDate}
      />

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
        <WorkManagementModal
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
        </WorkManagementModal>
      ) : null}

      <HoldTaskModal open={holdModalOpen && Boolean(editingTask)} pending={pending} logDate={holdLogDate} minutes={holdMinutes} reason={holdReason} notes={holdNotes} onLogDateChange={setHoldLogDate} onMinutesChange={setHoldMinutes} onReasonChange={setHoldReason} onNotesChange={setHoldNotes} onSubmit={() => { void submitHold(); }} onClose={() => { setHoldModalOpen(false); setEditingTask(null); setHoldReason(''); }} />

      <TaskActionModalGroup
        pending={pending}
        dateDisplaySettings={dateDisplaySettings}
        statusOpen={statusModalOpen}
        editingTask={editingTask}
        statusDraft={statusDraft}
        statusReason={statusReason}
        reopenDueDate={reopenDueDate}
        statusFeedback={surfaceFeedback.status}
        timeLogOpen={timeLogModalOpen}
        timeLogForm={timeLogForm}
        editingTimeLogId={editingTimeLogId}
        timeLogFeedback={surfaceFeedback.timeLog}
        viewingTimeLog={viewingTimeLog}
        completionOpen={completionModalOpen && Boolean(completionTask)}
        completionLogDate={completionLogDate}
        completionTimeMinutes={completionTimeMinutes}
        completionNotes={completionNotes}
        reassignOpen={reassignModalOpen}
        reassignEmployeeId={reassignEmployeeId}
        reassignFeedback={surfaceFeedback.reassign}
        employees={workspace.assignableEmployees}
        onStatusDraftChange={setStatusDraft}
        onStatusReasonChange={setStatusReason}
        onReopenDueDateChange={setReopenDueDate}
        onTimeLogChange={(patch) => setTimeLogForm((current) => ({ ...current, ...patch }))}
        onCompletionDateChange={setCompletionLogDate}
        onCompletionMinutesChange={setCompletionTimeMinutes}
        onCompletionNotesChange={setCompletionNotes}
        onReassignChange={setReassignEmployeeId}
        onSubmitStatus={() => { void submitStatus(); }}
        onSubmitTimeLog={() => { void submitTimeLog(); }}
        onSubmitCompletion={() => { void submitCompletion(); }}
        onSubmitReassign={() => { void submitReassign(); }}
        onCloseStatus={() => { setStatusModalOpen(false); setEditingTask(null); setStatusReason(''); setReopenDueDate(''); }}
        onCloseTimeLog={() => { setTimeLogModalOpen(false); setEditingTask(null); setEditingTimeLogId(null); }}
        onCloseViewingTimeLog={() => setViewingTimeLog(null)}
        onCloseCompletion={() => { setCompletionModalOpen(false); setCompletionTask(null); setCompletionLogDate(todayStr); setCompletionTimeMinutes('60'); setCompletionNotes(''); setEditingTask(null); setEditingTimeLogId(null); }}
        onCloseReassign={() => { setReassignModalOpen(false); setEditingTask(null); }}
      />

      {taskDetailOpen && taskDetail ? (
        <TaskDetailContainer
          title={taskDetail.title}
          description={`${taskDetail.category?.name ?? 'No activity'} | ${taskDetail.assignee?.displayName ?? 'Unassigned'}`}
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <TaskDetailOverview
            task={taskDetail}
            formatDate={formatDate}
            renderFormattedContent={renderFormattedContent}
            onAddDescription={() => openTaskModal(taskDetail)}
          />
          <TaskReviewHistory
            reviews={taskDetail.reviews}
            currentEmployeeId={workspace.currentEmployee.id}
            reviewComment={reviewComment}
            pending={pending}
            dateDisplaySettings={dateDisplaySettings}
            renderFormattedContent={renderFormattedContent}
            onReviewCommentChange={setReviewComment}
            onPostComment={(reviewId) => { void postReviewComment(reviewId); }}
            onDecide={(reviewId, action, note) => { void decideReview(reviewId, action, note); }}
          />
          <div className="grid gap-6 border-t border-slate-100 pt-4 md:grid-cols-2">
            <TaskTimeLogHistory
              timeLogs={taskDetail.timeLogs}
              canLogTime={taskDetail.permissions.canLogTime}
              pending={pending}
              formatDate={formatDate}
              renderFormattedContent={renderFormattedContent}
              onAdd={() => openTimeLogModal(taskDetail)}
              onView={setViewingTimeLog}
              onEdit={(entry) => openTimeLogModal(taskDetail, entry)}
              onDelete={(entry) => { void deleteTimeLog(taskDetail.id, entry.id); }}
            />
            <TaskActivityHistory
              activity={taskDetail.activity}
              taskTitle={taskDetail.title || 'this task'}
              dateDisplaySettings={dateDisplaySettings}
            />
          </div>
          <TaskDetailActions
            canReassign={taskDetail.permissions.canReassign}
            canArchive={taskDetail.permissions.canArchive}
            pending={pending}
            onReassign={() => openReassignModal(taskDetail)}
            onArchive={() => {
              void archiveTask(taskDetail);
              setSelectedTaskId(null);
              setTaskDetail(null);
            }}
          />
        </TaskDetailContainer>
      ) : taskDetailOpen && taskDetailLoading ? (
        <WorkManagementModal
          title="Loading task"
          description="Getting the latest task details."
          onClose={() => {
            setTaskDetailOpen(false);
          }}
        >
          <div className="flex min-h-40 items-center justify-center" role="status">
            <p className="text-sm text-slate-600">Loading task details...</p>
          </div>
        </WorkManagementModal>
      ) : null}
      {timeLogExportOpen ? (
        <WorkManagementModal
          title="Export time logs"
          description="Choose the work-log date range for your CSV export."
          variant="popup"
          onClose={() => setTimeLogExportOpen(false)}
        >
          <form onSubmit={(event) => { void exportTimeLogs(event); }} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">Start date</span>
              <input type="date" required value={timeLogExportFrom} max={timeLogExportTo || undefined} onChange={(event) => setTimeLogExportFrom(event.target.value)} className="input-field w-full" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">End date</span>
              <input type="date" required value={timeLogExportTo} min={timeLogExportFrom || undefined} onChange={(event) => setTimeLogExportTo(event.target.value)} className="input-field w-full" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setTimeLogExportOpen(false)} disabled={timeLogExportPending}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={timeLogExportPending || !timeLogExportFrom || !timeLogExportTo || timeLogExportFrom > timeLogExportTo}>{timeLogExportPending ? 'Exporting…' : 'Download CSV'}</button>
            </div>
          </form>
        </WorkManagementModal>
      ) : null}
    </div>
  </>
  );
}
