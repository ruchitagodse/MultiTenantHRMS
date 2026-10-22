'use client';

import { useCallback, useRef } from 'react';
import { requestJson } from '@/components/ess/work-management/work-management.api';

type Pagination = { page: number; pageSize: number; totalPages: number };
type TaskPage<T> = { tasks: T[]; pagination: Pagination | null };

type UseTaskPaginationProps<T> = {
  activeView: string;
  loading: boolean;
  pagination: { my: Pagination; archived: Pagination; timeLogged: Pagination };
  onLoadingChange: (loading: boolean) => void;
  onPageLoaded: (payload: TaskPage<T>, view: 'my' | 'archived' | 'timeLogged') => void;
  onError: (message: string) => void;
};

export function useTaskPagination<T>({ activeView, loading, pagination, onLoadingChange, onPageLoaded, onError }: UseTaskPaginationProps<T>) {
  const inFlightRef = useRef<Promise<void> | null>(null);
  const loadMoreTasks = useCallback(async () => {
    if (!['my', 'archived', 'time'].includes(activeView) || loading || inFlightRef.current) return;
    const view: 'my' | 'archived' | 'timeLogged' = activeView === 'time'
      ? 'timeLogged'
      : activeView === 'archived'
        ? 'archived'
        : 'my';
    const archived = view === 'archived';
    const current = pagination[view];
    if (current.page >= current.totalPages) return;
    const request = (async () => {
      onLoadingChange(true);
      try {
        const page = current.page + 1;
        const endpoint = view === 'timeLogged'
          ? `/api/ess/work-management/tasks?timeLogged=true&page=${String(page)}&pageSize=${String(current.pageSize)}`
          : `/api/ess/work-management/tasks?view=my&taskType=normal&dueState=all&includeArchived=${String(archived)}&activeFirst=${String(!archived)}&page=${String(page)}&pageSize=${String(current.pageSize)}`;
        const payload = await requestJson<TaskPage<T>>(endpoint);
        if (payload.pagination) onPageLoaded(payload, view);
      } catch (error) {
        onError(error instanceof Error ? error.message : 'Unable to load more tasks');
      } finally {
        onLoadingChange(false);
      }
    })();
    inFlightRef.current = request;
    try { await request; } finally { if (inFlightRef.current === request) inFlightRef.current = null; }
  }, [activeView, loading, pagination, onError, onLoadingChange, onPageLoaded]);

  return { loadMoreTasks };
}
