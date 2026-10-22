'use client';

import { useRef } from 'react';
import { requestJson } from '@/components/ess/work-management/work-management.api';

type TaskDetailLoaderProps<T> = {
  setSelectedTaskId: (id: string | null) => void;
  setTaskDetail: (detail: T | null) => void;
  setTaskDetailOpen: (open: boolean) => void;
  setTaskDetailLoading: (loading: boolean) => void;
  setPending: (pending: boolean) => void;
  setPageError: (error: string | null) => void;
  onBeforeLoad?: () => void;
};

export function useTaskDetailLoader<T>({ setSelectedTaskId, setTaskDetail, setTaskDetailOpen, setTaskDetailLoading, setPending, setPageError, onBeforeLoad }: TaskDetailLoaderProps<T>) {
  const requestIdRef = useRef(0);
  return async function loadTaskDetail(taskId: string, openModal = true) {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setSelectedTaskId(taskId);
    setTaskDetail(null);
    onBeforeLoad?.();
    if (openModal) setTaskDetailOpen(true);
    setTaskDetailLoading(true);
    setPending(true);
    try {
      const payload = await requestJson<{ task: T }>(`/api/ess/work-management/tasks/${taskId}`);
      if (requestIdRef.current !== requestId) return;
      setTaskDetail(payload.task);
      setPageError(null);
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      setPageError(error instanceof Error ? error.message : 'Unable to load task detail');
    } finally {
      if (requestIdRef.current === requestId) {
        setTaskDetailLoading(false);
        setPending(false);
      }
    }
  };
}
