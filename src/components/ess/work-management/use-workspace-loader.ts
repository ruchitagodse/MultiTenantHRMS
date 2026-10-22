'use client';

import { useCallback, useRef } from 'react';
import { requestJson } from '@/components/ess/work-management/work-management.api';

type UseWorkspaceLoaderProps<T> = {
  onLoaded: (payload: T) => void;
  onPendingChange: (pending: boolean) => void;
  onError: (message: string | null) => void;
};

export function useWorkspaceLoader<T>({ onLoaded, onPendingChange, onError }: UseWorkspaceLoaderProps<T>) {
  const inFlightRef = useRef<Promise<void> | null>(null);
  return useCallback(async (force = false) => {
    if (inFlightRef.current) {
      if (!force) return inFlightRef.current;
      await inFlightRef.current;
    }
    const request = (async () => {
      onPendingChange(true);
      try {
        const payload = await requestJson<T>('/api/ess/work-management/workspace?taskPage=1&taskPageSize=10&timeLogPage=1&timeLogPageSize=10');
        onLoaded(payload);
        onError(null);
      } catch (error) {
        onError(error instanceof Error ? error.message : 'Unable to load workspace');
      } finally {
        onPendingChange(false);
      }
    })();
    inFlightRef.current = request;
    try { await request; } finally { if (inFlightRef.current === request) inFlightRef.current = null; }
  }, [onError, onLoaded, onPendingChange]);
}
