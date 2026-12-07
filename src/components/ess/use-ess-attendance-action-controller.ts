'use client';

import { useState, useTransition } from 'react';
import type { getTodayAttendance } from '@/modules/attendance';
import { withAttendanceDeviceSignals } from '@/components/ess/attendance-device-signals';
import { useEssAttendanceStatus } from '@/components/ess/ess-attendance-status-context';
import { useEssFloatingBreakTimer } from '@/components/ess/ess-floating-break-timer-context';

type AttendanceEntry = Awaited<ReturnType<typeof getTodayAttendance>>;

class AttendanceActionError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const responseText = await response.text();
  let payload: unknown = null;

  if (responseText) {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errorPayload = payload as { error?: { message?: unknown; code?: string } } | null;
    const message =
      typeof errorPayload?.error?.message === 'string'
        ? errorPayload.error.message
        : 'Request failed';

    throw new AttendanceActionError(message, errorPayload?.error?.code);
  }

  return payload as T;
};

export function useEssAttendanceActionController() {
  const { setAttendance } = useEssAttendanceStatus();
  const { closeFloatingBreakTimer, openFloatingBreakTimer } = useEssFloatingBreakTimer();
  const [pending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lateLoginReasonRequired, setLateLoginReasonRequired] = useState(false);

  const runAction = (path: string, successMessage: string, init?: RequestInit) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      const isBreakStart = path === '/api/tenant/attendance/breaks/start';
      const isBreakEnd = path === '/api/tenant/attendance/breaks/end';
      let floatingTimerOpened = false;

      try {
        if (isBreakStart) {
          floatingTimerOpened = await openFloatingBreakTimer({
            breakStartAt: null,
            status: 'starting'
          });
        }

        const response = await requestJson<{ attendance: AttendanceEntry }>(
          path,
          withAttendanceDeviceSignals({
            method: 'POST',
            ...init
          })
        );

        setAttendance(response.attendance);
        if (path === '/api/tenant/attendance/login') {
          setLateLoginReasonRequired(false);
        }

        if (isBreakStart && floatingTimerOpened) {
          const activeSession = response.attendance.sessions.find((session) => session.active);
          const activeBreak = activeSession?.breaks.find((currentBreak) => currentBreak.active);

          if (activeBreak) {
            await openFloatingBreakTimer({
              breakStartAt: activeBreak.breakStartAt,
              status: 'active'
            });
          }
        }

        if (isBreakEnd) {
          closeFloatingBreakTimer();
        }

        setStatusMessage(successMessage);
      } catch (actionError: unknown) {
        if (
          path === '/api/tenant/attendance/login' &&
          actionError instanceof AttendanceActionError &&
          actionError.code === 'LATE_LOGIN_REASON_REQUIRED'
        ) {
          setLateLoginReasonRequired(true);
          return;
        }
        if (isBreakStart && floatingTimerOpened) {
          closeFloatingBreakTimer();
        }

        setError(actionError instanceof Error ? actionError.message : 'Attendance action failed');
      }
    });
  };

  return {
    error,
    lateLoginReasonRequired,
    cancelLateLogin: () => {
      if (!pending) {
        setLateLoginReasonRequired(false);
        setError(null);
      }
    },
    pending,
    runAction,
    statusMessage
  };
}
