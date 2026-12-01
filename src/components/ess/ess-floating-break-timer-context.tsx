'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import {
  EssFloatingBreakTimer,
  type EssFloatingBreakTimerHandle,
  type EssFloatingBreakTimerOpenOptions
} from '@/components/ess/ess-floating-break-timer';

type EssFloatingBreakTimerContextValue = {
  closeFloatingBreakTimer: () => void;
  isFloatingBreakTimerSupported: boolean;
  openFloatingBreakTimer: (options: EssFloatingBreakTimerOpenOptions) => Promise<boolean>;
  registerEndBreakAction: (action: () => void) => () => void;
};

const EssFloatingBreakTimerContext = createContext<EssFloatingBreakTimerContextValue | null>(null);
const FLOATING_HEARTBEAT_KEY = 'ess-break-floating-heartbeat';
const FLOATING_OWNER_UNLOADING_KEY = 'ess-break-floating-owner-unloading';
const LIFECYCLE_WINDOW_MS = 5000;

type LifecycleMarker = {
  sessionId: string;
  timestamp: number;
};

const createSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const writeMarker = (key: string, marker: LifecycleMarker) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(marker));
  } catch {
    // localStorage can be unavailable in privacy-restricted browser contexts.
  }
};

const readMarker = (key: string): LifecycleMarker | null => {
  try {
    const value = window.localStorage.getItem(key);
    if (!value) {
      return null;
    }

    const marker = JSON.parse(value) as Partial<LifecycleMarker>;
    return typeof marker.sessionId === 'string' && typeof marker.timestamp === 'number'
      ? { sessionId: marker.sessionId, timestamp: marker.timestamp }
      : null;
  } catch {
    return null;
  }
};

const clearMarker = (key: string) => {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // localStorage can be unavailable in privacy-restricted browser contexts.
  }
};

export function EssFloatingBreakTimerProvider({ children }: { children: ReactNode }) {
  const timerRef = useRef<EssFloatingBreakTimerHandle>(null);
  const endBreakActionRef = useRef<(() => void) | null>(null);
  const floatingSessionIdRef = useRef<string | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const [isFloatingBreakTimerSupported, setIsFloatingBreakTimerSupported] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsFloatingBreakTimerSupported(Boolean(window.documentPictureInPicture));
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  const registerEndBreakAction = useCallback((action: () => void) => {
    endBreakActionRef.current = action;

    return () => {
      if (endBreakActionRef.current === action) {
        endBreakActionRef.current = null;
      }
    };
  }, []);

  const requestEndBreak = useCallback(() => {
    endBreakActionRef.current?.();
  }, []);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatTimerRef.current !== null) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }

    clearMarker(FLOATING_HEARTBEAT_KEY);
  }, []);

  const startHeartbeat = useCallback((sessionId: string) => {
    const writeHeartbeat = () => {
      writeMarker(FLOATING_HEARTBEAT_KEY, {
        sessionId,
        timestamp: Date.now()
      });
    };

    writeHeartbeat();
    heartbeatTimerRef.current = window.setInterval(writeHeartbeat, 1000);
  }, []);

  const handleFloatingWindowClose = useCallback(() => {
    const sessionId = floatingSessionIdRef.current;
    if (!sessionId) {
      return;
    }

    const now = Date.now();
    const ownerUnloading = readMarker(FLOATING_OWNER_UNLOADING_KEY);
    const heartbeat = readMarker(FLOATING_HEARTBEAT_KEY);
    const ownerIsUnloading =
      ownerUnloading?.sessionId === sessionId &&
      now - ownerUnloading.timestamp <= LIFECYCLE_WINDOW_MS;
    const ownerHeartbeatIsFresh =
      heartbeat?.sessionId === sessionId && now - heartbeat.timestamp <= LIFECYCLE_WINDOW_MS;

    floatingSessionIdRef.current = null;
    stopHeartbeat();
    clearMarker(FLOATING_OWNER_UNLOADING_KEY);

    if (!ownerIsUnloading && ownerHeartbeatIsFresh) {
      requestEndBreak();
    }
  }, [requestEndBreak, stopHeartbeat]);

  useEffect(() => {
    const handleOwnerPageHide = () => {
      const sessionId = floatingSessionIdRef.current;
      if (!sessionId) {
        return;
      }

      writeMarker(FLOATING_OWNER_UNLOADING_KEY, {
        sessionId,
        timestamp: Date.now()
      });
    };

    window.addEventListener('pagehide', handleOwnerPageHide);
    return () => {
      window.removeEventListener('pagehide', handleOwnerPageHide);
    };
  }, []);

  const openFloatingBreakTimer = useCallback(
    async (options: EssFloatingBreakTimerOpenOptions) => {
      const hasExistingSession = floatingSessionIdRef.current !== null;
      const sessionId = floatingSessionIdRef.current ?? createSessionId();
      const opened = await (timerRef.current?.open(options) ?? Promise.resolve(false));

      if (!opened) {
        return false;
      }

      floatingSessionIdRef.current = sessionId;
      if (!hasExistingSession) {
        clearMarker(FLOATING_OWNER_UNLOADING_KEY);
        startHeartbeat(sessionId);
      }

      return true;
    },
    [startHeartbeat]
  );

  const closeFloatingBreakTimer = useCallback(() => {
    floatingSessionIdRef.current = null;
    stopHeartbeat();
    clearMarker(FLOATING_OWNER_UNLOADING_KEY);
    timerRef.current?.close();
  }, [stopHeartbeat]);

  const value = useMemo(
    () => ({
      closeFloatingBreakTimer,
      isFloatingBreakTimerSupported,
      openFloatingBreakTimer,
      registerEndBreakAction
    }),
    [closeFloatingBreakTimer, isFloatingBreakTimerSupported, openFloatingBreakTimer, registerEndBreakAction]
  );

  return (
    <EssFloatingBreakTimerContext.Provider value={value}>
      <EssFloatingBreakTimer
        ref={timerRef}
        onClose={handleFloatingWindowClose}
        onEndBreak={requestEndBreak}
      />
      {children}
    </EssFloatingBreakTimerContext.Provider>
  );
}

export function useEssFloatingBreakTimer() {
  const context = useContext(EssFloatingBreakTimerContext);

  if (!context) {
    throw new Error('useEssFloatingBreakTimer must be used inside EssFloatingBreakTimerProvider');
  }

  return context;
}

