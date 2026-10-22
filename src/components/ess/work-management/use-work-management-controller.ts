'use client';

import { useTaskDetailState } from '@/components/ess/work-management/use-task-detail-state';
import { useTaskQueueFilters } from '@/components/ess/work-management/use-task-queue-filters';
import { useTaskDetailLoader } from '@/components/ess/work-management/use-task-detail-loader';
import { useTaskPagination } from '@/components/ess/work-management/use-task-pagination';
import { useWorkManagementActions } from '@/components/ess/work-management/use-work-management-actions';
import { useWorkManagementUiState } from '@/components/ess/work-management/use-work-management-ui-state';

type Pagination = { page: number; pageSize: number; totalPages: number };

type WorkspaceTaskState<TTask> = {
  myTasks: TTask[];
  archivedTasks: TTask[];
  timeLoggedTasks: TTask[];
  taskPagination: { my: Pagination; archived: Pagination };
  timeLoggedTasksPagination?: Pagination;
};

type ControllerProps<TTask, TCategory, TTimeLog, TDetail, TWorkspace extends WorkspaceTaskState<TTask>> = {
  today: string;
  activeView: string;
  workspace: TWorkspace;
  setWorkspace: (updater: (current: TWorkspace) => TWorkspace) => void;
  setPending: (pending: boolean) => void;
  setPageError: (message: string | null) => void;
  onBeforeTaskDetailLoad?: () => void;
};

/**
 * Owns the shared interaction state for the workspace. The page component can
 * now focus on composing the queue, detail view, and modal surfaces while this
 * controller provides one stable state boundary for future action extraction.
 */
export function useWorkManagementController<TTask, TCategory, TTimeLog, TDetail, TWorkspace extends WorkspaceTaskState<TTask>>({ today, activeView, workspace, setWorkspace, setPending, setPageError, onBeforeTaskDetailLoad }: ControllerProps<TTask, TCategory, TTimeLog, TDetail, TWorkspace>) {
  const filters = useTaskQueueFilters(today);
  const ui = useWorkManagementUiState<TTask, TCategory, TTimeLog>({ today });
  const detail = useTaskDetailState<TDetail>();
  const { runMutation } = useWorkManagementActions({ setPending, setPageError });
  const { loadMoreTasks } = useTaskPagination<TTask>({
    activeView,
    loading: ui.loadingMoreTasks,
    pagination: { ...workspace.taskPagination, timeLogged: workspace.timeLoggedTasksPagination ?? { page: 1, pageSize: 10, totalPages: 1 } },
    onLoadingChange: ui.setLoadingMoreTasks,
    onError: setPageError,
    onPageLoaded: (payload, view) => {
      setWorkspace((current) => {
        const mergeTasks = (existing: TTask[]) => Array.from(new Map([...existing, ...payload.tasks].map((task) => [String((task as { id: string }).id), task])).values());
        return {
          ...current,
          myTasks: view === 'my' ? mergeTasks(current.myTasks) : current.myTasks,
          archivedTasks: view === 'archived' ? mergeTasks(current.archivedTasks) : current.archivedTasks,
          timeLoggedTasks: view === 'timeLogged' ? mergeTasks(current.timeLoggedTasks) : current.timeLoggedTasks,
          taskPagination: view === 'timeLogged'
            ? current.taskPagination
            : { ...current.taskPagination, [view]: payload.pagination! },
          timeLoggedTasksPagination: view === 'timeLogged' ? payload.pagination! : current.timeLoggedTasksPagination,
        };
      });
      setPageError(null);
    },
  });
  const loadTaskDetail = useTaskDetailLoader<TDetail>({
    setSelectedTaskId: detail.setSelectedTaskId,
    setTaskDetail: detail.setTaskDetail,
    setTaskDetailOpen: detail.setTaskDetailOpen,
    setTaskDetailLoading: detail.setTaskDetailLoading,
    setPending,
    setPageError,
    onBeforeLoad: onBeforeTaskDetailLoad,
  });

  return { ...filters, ...ui, ...detail, runMutation, loadMoreTasks, loadTaskDetail };
}
