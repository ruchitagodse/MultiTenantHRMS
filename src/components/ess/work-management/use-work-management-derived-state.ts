'use client';

import { useCallback, useMemo } from 'react';
import { dateKeyInTimeZone } from '@/components/ess/work-management/work-management.utils';

export type WorkManagementView = 'my' | 'activity' | 'bucket' | 'time' | 'review' | 'category' | 'archived';

type TaskLike = {
  id: string;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  archivedAt: string | null;
  workspaceProjectId: string | null;
  title: string;
  category: { id: string; name: string } | null;
  assignedBy: { displayName: string };
  assignee: { displayName: string };
  workLogEntries: Array<{ logDate: string; minutesSpent: number }>;
  totalTimeLoggedMinutes: number;
  createdAt: string;
};

export const isMyTodoTask = (task: Pick<TaskLike, 'status'>) =>
  task.status !== 'completed' && task.status !== 'cancelled';

export const getMyTodoRemainingCount = <TTask extends Pick<TaskLike, 'status'>>(
  tasks: TTask[],
  totalMyTodoTasks: number
) => Math.max(0, totalMyTodoTasks - tasks.filter(isMyTodoTask).length);

type CategoryLike = {
  id: string;
  name: string;
  description: string | null;
  workspaceProjectId: string | null;
  createdBy: { displayName: string };
};

type ProjectLike = {
  id: string;
  client: { id: string; clientCode: string; displayName: string };
  members: Array<{ employeeId: string; isDefaultMember: boolean; employee: { id: string; displayName: string; email: string } }>;
  workCategories: Array<{ id: string; name: string }>;
};

type WorkspaceLike<TTask, TCategory, TProject> = {
  timeZone: string;
  currentEmployee: { id: string };
  myTasks: TTask[];
  archivedTasks: TTask[];
  bucketTasks: TTask[];
  timeLoggedTasks?: TTask[];
  categories: TCategory[];
  workspaceProjects: TProject[];
  taskStats?: {
    dueTodayOrOverdue: number;
    urgentAndHigh: number;
    activeWork: number;
    holdTasks: number;
    reviewPending: number;
    completedTasks: number;
    totalCategories: number;
  } | null;
};

type TaskFormLike = { clientId: string; workspaceProjectId: string };

type DerivedStateProps<TTask extends TaskLike, TCategory extends CategoryLike, TProject extends ProjectLike, TWorkspace extends WorkspaceLike<TTask, TCategory, TProject>> = {
  workspace: TWorkspace;
  activeView: WorkManagementView;
  taskForm: TaskFormLike;
  bucketStartTask: TTask | null;
  todayStr: string;
  tomorrowStr: string;
  projectFilter: string[];
  search: string;
};

export function useWorkManagementDerivedState<TTask extends TaskLike, TCategory extends CategoryLike, TProject extends ProjectLike, TWorkspace extends WorkspaceLike<TTask, TCategory, TProject>>({ workspace, activeView, taskForm, bucketStartTask, todayStr, tomorrowStr, projectFilter, search }: DerivedStateProps<TTask, TCategory, TProject, TWorkspace>) {
  const isArchivedView = activeView === 'archived';
  const isTimeView = activeView === 'time';
  const isBucketView = activeView === 'bucket';

  const timeLoggedTasks = useMemo(() => workspace.timeLoggedTasks ?? [], [workspace.timeLoggedTasks]);
  const activeTasks = useMemo(() => isArchivedView
    ? workspace.archivedTasks.filter((task) => Boolean(task.archivedAt))
    : isTimeView ? timeLoggedTasks : isBucketView ? workspace.bucketTasks : workspace.myTasks, [isArchivedView, isTimeView, isBucketView, timeLoggedTasks, workspace.archivedTasks, workspace.bucketTasks, workspace.myTasks]);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    return workspace.categories.filter((category) => {
      if (projectFilter.length > 0 && (!category.workspaceProjectId || !projectFilter.includes(category.workspaceProjectId))) return false;
      return !query || [category.name, category.description ?? '', category.createdBy.displayName].join(' ').toLowerCase().includes(query);
    });
  }, [projectFilter, search, workspace.categories]);

  const selectedProjectCategories = useMemo(() => {
    const selectedProjectIds = taskForm.workspaceProjectId
      ? [taskForm.workspaceProjectId]
      : workspace.workspaceProjects.filter((project) => project.client.id === taskForm.clientId).map((project) => project.id);
    return selectedProjectIds.length === 0 ? [] : workspace.categories.filter((category) => Boolean(category.workspaceProjectId && selectedProjectIds.includes(category.workspaceProjectId)));
  }, [taskForm.clientId, taskForm.workspaceProjectId, workspace.categories, workspace.workspaceProjects]);

  const availableTaskClients = useMemo(() => {
    const clients = new Map<string, TProject['client']>();
    workspace.workspaceProjects.forEach((project) => clients.set(project.client.id, project.client));
    return [...clients.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [workspace.workspaceProjects]);

  const availableTaskProjects = useMemo(() => !taskForm.clientId ? workspace.workspaceProjects : workspace.workspaceProjects.filter((project) => project.client.id === taskForm.clientId), [taskForm.clientId, workspace.workspaceProjects]);
  const availableTaskAssignees = useMemo(() => workspace.workspaceProjects.find((project) => project.id === taskForm.workspaceProjectId)?.members ?? [], [taskForm.workspaceProjectId, workspace.workspaceProjects]);

  const defaultAssigneeForProject = useCallback((workspaceProjectId: string, fallback = '') => {
    if (!workspaceProjectId) return '';
    const project = workspace.workspaceProjects.find((item) => item.id === workspaceProjectId);
    return project?.members.some((member) => member.employee.id === workspace.currentEmployee.id) ? workspace.currentEmployee.id : fallback;
  }, [workspace.currentEmployee.id, workspace.workspaceProjects]);

  const bucketStartCategories = useMemo(() => {
    if (!bucketStartTask?.workspaceProjectId) return [];
    const project = workspace.workspaceProjects.find((item) => item.id === bucketStartTask.workspaceProjectId);
    return project ? project.workCategories.map((option) => workspace.categories.find((category) => category.id === option.id)).filter((category): category is TCategory => Boolean(category)) : [];
  }, [bucketStartTask, workspace.categories, workspace.workspaceProjects]);

  const taskStats = useMemo(() => {
    if (workspace.taskStats) return workspace.taskStats;
    const currentTasks = workspace.myTasks;
    return {
      dueTodayOrOverdue: currentTasks.filter((task) => {
        if (task.status === 'completed' || task.status === 'cancelled') return false;
        const dueKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        const startKey = task.startDate ? dateKeyInTimeZone(task.startDate, workspace.timeZone) : dueKey;
        const endKey = dueKey ?? startKey;
        return Boolean((dueKey && dueKey < todayStr) || (startKey && endKey && startKey <= todayStr && endKey >= todayStr));
      }).length,
      urgentAndHigh: currentTasks.filter((task) => {
        if (task.status === 'completed' || task.status === 'cancelled') return false;
        const dueKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, workspace.timeZone) : null;
        return (task.priority === 'urgent' || task.priority === 'high') && Boolean(dueKey && dueKey >= todayStr && dueKey <= tomorrowStr);
      }).length,
      activeWork: currentTasks.filter((task) => task.status === 'pending' || task.status === 'in_progress').length,
      holdTasks: currentTasks.filter((task) => task.status === 'on_hold').length,
      reviewPending: currentTasks.filter((task) => task.status === 'awaiting_review').length,
      completedTasks: currentTasks.filter((task) => task.status === 'completed').length,
      totalCategories: workspace.categories.length,
    };
  }, [todayStr, tomorrowStr, workspace.categories.length, workspace.myTasks, workspace.taskStats, workspace.timeZone]);

  return { timeLoggedTasks, activeTasks, filteredCategories, selectedProjectCategories, availableTaskClients, availableTaskProjects, availableTaskAssignees, defaultAssigneeForProject, bucketStartCategories, taskStats };
}

type ReviewLike = {
  title: string;
  categoryName: string;
  categoryId: string | null;
  workspaceProjectId: string | null;
  assigneeName: string;
  submittedByName?: string;
  reviewerName?: string;
  status: string;
  priority: string;
  taskStatus: string;
  dueDate: string | null;
  startDate: string | null;
};

type ReviewFilterProps<TReview extends ReviewLike> = {
  reviewInbox: TReview[];
  submittedReviews: TReview[];
  search: string;
  projectFilter: string[];
  categoryFilter: string[];
  statusFilter: string[];
  dueFrom: string;
  dueTo: string;
  startFrom: string;
  startTo: string;
  priorityFilterPill: string;
  todayStr: string;
  timeZone: string;
};

export function useWorkManagementReviewFilters<TReview extends ReviewLike>({ reviewInbox, submittedReviews, search, projectFilter, categoryFilter, statusFilter, dueFrom, dueTo, startFrom, startTo, priorityFilterPill, todayStr, timeZone }: ReviewFilterProps<TReview>) {
  const reviewSearch = search.trim().toLowerCase();
  const matchesReviewFilters = useCallback((review: TReview) => {
    if (projectFilter.length > 0 && (!review.workspaceProjectId || !projectFilter.includes(review.workspaceProjectId))) return false;
    if (categoryFilter.length > 0 && (!review.categoryId || !categoryFilter.includes(review.categoryId))) return false;
    if (statusFilter.length > 0 && !statusFilter.includes(review.taskStatus)) return false;
    const dueDateKey = review.dueDate ? dateKeyInTimeZone(review.dueDate, timeZone) : null;
    const startDateKey = review.startDate ? dateKeyInTimeZone(review.startDate, timeZone) : null;
    if (dueFrom && (!dueDateKey || dueDateKey < dueFrom)) return false;
    if (dueTo && (!dueDateKey || dueDateKey > dueTo)) return false;
    if (startFrom && (!startDateKey || startDateKey < startFrom)) return false;
    if (startTo && (!startDateKey || startDateKey > startTo)) return false;
    if (priorityFilterPill === 'priority' && review.priority !== 'urgent' && review.priority !== 'high') return false;
    if (priorityFilterPill === 'today' && dueDateKey !== todayStr) return false;
    if (priorityFilterPill === 'overdue' && (!dueDateKey || dueDateKey >= todayStr)) return false;
    if (priorityFilterPill === 'active' && review.taskStatus !== 'pending' && review.taskStatus !== 'in_progress') return false;
    return true;
  }, [categoryFilter, dueFrom, dueTo, priorityFilterPill, projectFilter, startFrom, startTo, statusFilter, timeZone, todayStr]);

  const receivedReviews = useMemo(() => reviewInbox.filter((review) => [review.title, review.categoryName, review.assigneeName, review.submittedByName ?? '', review.status].join(' ').toLowerCase().includes(reviewSearch) && matchesReviewFilters(review)), [matchesReviewFilters, reviewInbox, reviewSearch]);
  const sentReviews = useMemo(() => submittedReviews.filter((review) => [review.title, review.categoryName, review.assigneeName, review.reviewerName ?? '', review.status].join(' ').toLowerCase().includes(reviewSearch) && matchesReviewFilters(review)), [matchesReviewFilters, reviewSearch, submittedReviews]);
  return { receivedReviews, sentReviews };
}

type TaskFilterProps<TTask extends TaskLike> = {
  tasks: TTask[];
  activeView: WorkManagementView;
  categoryFilter: string[];
  projectFilter: string[];
  statusFilter: string[];
  search: string;
  workDate: string;
  timeLogDate: string;
  timeLogRangeEnabled: boolean;
  timeLogFrom: string;
  timeLogTo: string;
  dueTo: string;
  startFrom: string;
  priorityFilterPill: string;
  todayStr: string;
  tomorrowStr: string;
  timeZone: string;
  preserveOrder?: boolean;
};

export function useWorkManagementTaskFilters<TTask extends TaskLike>({ tasks, activeView, categoryFilter, projectFilter, statusFilter, search, workDate, timeLogDate, timeLogRangeEnabled, timeLogFrom, timeLogTo, dueTo, startFrom, priorityFilterPill, todayStr, tomorrowStr, timeZone, preserveOrder = false }: TaskFilterProps<TTask>) {
  const isMyView = activeView === 'my';
  const isTimeView = activeView === 'time';
  const isBucketView = activeView === 'bucket';
  return useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = tasks.filter((task) => {
      const isTerminal = task.status === 'completed' || task.status === 'cancelled';
      if (isMyView && statusFilter.length === 0 && isTerminal) return false;
      if (query && ![task.title, task.category?.name ?? '', task.assignedBy.displayName, task.assignee.displayName, task.priority, task.status].join(' ').toLowerCase().includes(query)) return false;
      if (!isBucketView && categoryFilter.length > 0 && (!task.category?.id || !categoryFilter.includes(task.category.id))) return false;
      if (projectFilter.length > 0 && (!task.workspaceProjectId || !projectFilter.includes(task.workspaceProjectId))) return false;
      if (!isTimeView && !isBucketView && statusFilter.length > 0 && !statusFilter.includes(task.status)) return false;

      const selectedTimeLogDate = isTimeView ? timeLogDate : isBucketView ? '' : workDate;
      if (selectedTimeLogDate && (!isTimeView || !timeLogRangeEnabled) && !task.workLogEntries.some((entry) => dateKeyInTimeZone(entry.logDate, timeZone) === selectedTimeLogDate)) return false;
      if (isTimeView && timeLogRangeEnabled && !task.workLogEntries.some((entry) => {
        const logDate = dateKeyInTimeZone(entry.logDate, timeZone);
        return (!timeLogFrom || logDate >= timeLogFrom) && (!timeLogTo || logDate <= timeLogTo);
      })) return false;

      if (isMyView && !isBucketView && (startFrom || dueTo)) {
        const rangeStart = startFrom || dueTo;
        const rangeEnd = dueTo || startFrom;
        const taskStart = task.startDate ? dateKeyInTimeZone(task.startDate, timeZone) : task.dueDate ? dateKeyInTimeZone(task.dueDate, timeZone) : null;
        const taskEnd = task.dueDate ? dateKeyInTimeZone(task.dueDate, timeZone) : task.startDate ? dateKeyInTimeZone(task.startDate, timeZone) : null;
        if (!taskStart && !taskEnd) return false;
        if (rangeStart && taskEnd && taskEnd < rangeStart) return false;
        if (rangeEnd && taskStart && taskStart > rangeEnd) return false;
      }

      if (isMyView && priorityFilterPill === 'priority') {
        const dueDateKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, timeZone) : null;
        if ((task.priority !== 'urgent' && task.priority !== 'high') || !dueDateKey || dueDateKey < todayStr || dueDateKey > tomorrowStr) return false;
      } else if (isMyView && priorityFilterPill === 'today') {
        const taskStartDate = task.startDate ? dateKeyInTimeZone(task.startDate, timeZone) : task.dueDate ? dateKeyInTimeZone(task.dueDate, timeZone) : null;
        const taskEndDate = task.dueDate ? dateKeyInTimeZone(task.dueDate, timeZone) : task.startDate ? dateKeyInTimeZone(task.startDate, timeZone) : null;
        if (!taskStartDate || !taskEndDate || taskStartDate > todayStr || taskEndDate < todayStr) return false;
      } else if (isMyView && priorityFilterPill === 'overdue') {
        if (!task.dueDate || dateKeyInTimeZone(task.dueDate, timeZone) >= todayStr || isTerminal) return false;
      } else if (isMyView && priorityFilterPill === 'active' && task.status !== 'pending' && task.status !== 'in_progress') return false;
      else if (isMyView && priorityFilterPill === 'hold' && task.status !== 'on_hold') return false;
      else if (isMyView && priorityFilterPill === 'review_pending' && task.status !== 'awaiting_review') return false;
      else if (isMyView && priorityFilterPill === 'today_overdue') {
        const dueDateKey = task.dueDate ? dateKeyInTimeZone(task.dueDate, timeZone) : null;
        const taskStartDate = task.startDate ? dateKeyInTimeZone(task.startDate, timeZone) : dueDateKey;
        const taskEndDate = dueDateKey ?? taskStartDate;
        const isToday = Boolean(taskStartDate && taskEndDate && taskStartDate <= todayStr && taskEndDate >= todayStr);
        if ((!isToday && !(dueDateKey && dueDateKey < todayStr)) || isTerminal) return false;
      }
      return true;
    });

    if (isMyView) {
      return result.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        || b.id.localeCompare(a.id)
      );
    }

    if (preserveOrder) return result;

    return result.sort((a, b) => {
      if (a.status === 'completed' && b.status === 'completed') {
        const completedAtDifference = (b.completedAt ? new Date(b.completedAt).getTime() : 0) - (a.completedAt ? new Date(a.completedAt).getTime() : 0);
        if (completedAtDifference !== 0) return completedAtDifference;
      }
      const dueBucket = (task: TTask) => {
        if (!task.dueDate) return 4;
        const dueDateKey = dateKeyInTimeZone(task.dueDate, timeZone);
        if (dueDateKey < todayStr) return 0;
        if (dueDateKey === todayStr) return 1;
        if (dueDateKey === tomorrowStr) return 2;
        return 3;
      };
      return dueBucket(a) - dueBucket(b)
        || ({ urgent: 0, high: 1, medium: 2, low: 3 }[a.priority] ?? 99) - ({ urgent: 0, high: 1, medium: 2, low: 3 }[b.priority] ?? 99)
        || ({ in_progress: 0, awaiting_review: 1, on_hold: 2, pending: 3, completed: 4, cancelled: 5 }[a.status] ?? 99) - ({ in_progress: 0, awaiting_review: 1, on_hold: 2, pending: 3, completed: 4, cancelled: 5 }[b.status] ?? 99)
        || (a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER) - (b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER)
        || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [categoryFilter, dueTo, isBucketView, isMyView, isTimeView, projectFilter, preserveOrder, priorityFilterPill, search, startFrom, statusFilter, tasks, timeLogDate, timeLogFrom, timeLogRangeEnabled, timeLogTo, todayStr, tomorrowStr, timeZone, workDate]);
}
