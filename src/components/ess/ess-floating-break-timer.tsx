'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { createPortal } from 'react-dom';

type DocumentPictureInPictureApi = {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
};

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPictureApi;
  }
}

type FloatingBreakStatus = 'starting' | 'active';

type FloatingBreakTimerState = {
  breakStartAt: string | null;
  status: FloatingBreakStatus;
};

export type EssFloatingBreakTimerOpenOptions = FloatingBreakTimerState;

export type EssFloatingBreakTimerHandle = {
  isSupported: boolean;
  open: (options: EssFloatingBreakTimerOpenOptions) => Promise<boolean>;
  close: () => void;
};

type EssFloatingBreakTimerProps = {
  children?: ReactNode;
  onClose?: () => void;
  onEndBreak?: () => void;
};

const BREAK_OVERDUE_MINUTES = 30;

const getElapsedSeconds = (breakStartAt: string | null, now: Date) => {
  if (!breakStartAt) {
    return 0;
  }

  const startAt = new Date(breakStartAt).getTime();
  if (Number.isNaN(startAt)) {
    return 0;
  }

  return Math.max(0, Math.floor((now.getTime() - startAt) / 1000));
};

const formatElapsedTime = (elapsedSeconds: number) => {
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;

  return hours > 0
    ? `${String(hours)}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const formatStartTime = (breakStartAt: string | null) => {
  if (!breakStartAt) {
    return '--';
  }

  const startAt = new Date(breakStartAt);
  if (Number.isNaN(startAt.getTime())) {
    return '--';
  }

  return startAt.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit'
  });
};

const copyStylesToWindow = (targetWindow: Window) => {
  document
    .querySelectorAll('link[rel="stylesheet"], style')
    .forEach((styleElement) => {
      targetWindow.document.head.appendChild(styleElement.cloneNode(true));
    });
};

function FloatingBreakTimerContent({
  state,
  onEndBreak
}: {
  state: FloatingBreakTimerState;
  onEndBreak?: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const elapsedSeconds = getElapsedSeconds(state.breakStartAt, now);
  const isOverdue = elapsedSeconds >= BREAK_OVERDUE_MINUTES * 60;
  const isStarting = state.status === 'starting';
  const timeLabel = isStarting ? '--:--' : formatElapsedTime(elapsedSeconds);
  const title = isOverdue ? 'Break overdue' : 'On break';
  const panelClassName = isOverdue
    ? 'border-amber-300 bg-amber-50 text-amber-950'
    : 'border-slate-200 bg-white text-slate-950';
  const accentClassName = isOverdue
    ? 'text-amber-700'
    : 'text-[color:var(--brand-deep)]';
  const buttonClassName = isOverdue
    ? 'bg-amber-700 text-white hover:bg-amber-800'
    : 'bg-[color:var(--brand)] text-white hover:opacity-90';

  useEffect(() => {
    if (isStarting) {
      return;
    }

    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isStarting]);

  return (
    <main className="min-h-screen bg-slate-100 p-4 text-slate-950">
      <section
        className={`mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-md flex-col justify-center rounded-3xl border p-6 shadow-2xl ${panelClassName}`}
      >
        <div className="text-center">
          <div className={`text-xs font-bold uppercase tracking-[0.24em] ${accentClassName}`}>
            {isStarting ? 'Starting break' : title}
          </div>
          <div className="mt-5 text-7xl font-semibold tabular-nums tracking-tight">
            {timeLabel}
          </div>
          <p className="mt-4 text-sm text-slate-600">
            {isStarting ? 'Connecting to attendance…' : `Since ${formatStartTime(state.breakStartAt)}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onEndBreak}
          disabled={isStarting}
          className={`mt-8 min-h-12 w-full rounded-2xl px-5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${buttonClassName}`}
        >
          End break
        </button>

        <p className="mt-5 text-center text-xs leading-5 text-slate-500">
          Closing this window also ends your break.
        </p>
      </section>
    </main>
  );
}

export const EssFloatingBreakTimer = forwardRef<
  EssFloatingBreakTimerHandle,
  EssFloatingBreakTimerProps
>(function EssFloatingBreakTimer({ onClose, onEndBreak }, ref) {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [state, setState] = useState<FloatingBreakTimerState | null>(null);
  const closingFromAppRef = useRef(false);
  const supported = typeof window !== 'undefined' && Boolean(window.documentPictureInPicture);

  useImperativeHandle(
    ref,
    () => ({
      isSupported: supported,
      open: async (nextState) => {
        if (!supported || !window.documentPictureInPicture) {
          return false;
        }

        if (pipWindow && !pipWindow.closed) {
          setState(nextState);
          return true;
        }

        try {
          closingFromAppRef.current = false;
          const nextWindow = await window.documentPictureInPicture.requestWindow({
            width: 360,
            height: 420
          });

          nextWindow.document.title = nextState.status === 'starting' ? 'Starting break' : 'On break';
          nextWindow.document.body.style.margin = '0';
          copyStylesToWindow(nextWindow);
          setState(nextState);
          setPipWindow(nextWindow);
          return true;
        } catch {
          return false;
        }
      },
      close: () => {
        if (!pipWindow || pipWindow.closed) {
          return;
        }

        closingFromAppRef.current = true;
        pipWindow.close();
        setPipWindow(null);
        setState(null);
      }
    }),
    [pipWindow, supported]
  );

  useEffect(() => {
    if (!pipWindow) {
      return;
    }

    const handlePageHide = () => {
      setPipWindow(null);
      setState(null);

      if (!closingFromAppRef.current) {
        onClose?.();
      }

      closingFromAppRef.current = false;
    };

    pipWindow.addEventListener('pagehide', handlePageHide);
    return () => {
      pipWindow.removeEventListener('pagehide', handlePageHide);
    };
  }, [onClose, pipWindow]);

  if (!pipWindow || !state || pipWindow.closed) {
    return null;
  }

  return createPortal(
    <FloatingBreakTimerContent state={state} onEndBreak={onEndBreak} />,
    pipWindow.document.body
  );
});

