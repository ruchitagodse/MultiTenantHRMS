'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { getTodayAttendance } from '@/modules/attendance';
import {
  EssAttendanceStatusProvider,
  useEssAttendanceStatus
} from '@/components/ess/ess-attendance-status-context';
import { UnifiedShell } from '@/components/shared/unified-shell';

type EssShellProps = {
  user: {
    displayName: string;
    email: string;
    designation: string | null;
    isManager: boolean;
    directReportsCount: number;
    tenantId: string;
    membershipId: string;
    canAccessProjects: boolean;
  };
  initialAttendance: Awaited<ReturnType<typeof getTodayAttendance>>;
  children: ReactNode;
};

type AttendanceEntry = Awaited<ReturnType<typeof getTodayAttendance>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (payload: unknown, fallback: string) => {
  if (!isRecord(payload)) {
    return fallback;
  }

  const error = payload.error;
  if (isRecord(error) && typeof error.message === 'string' && error.message.trim()) {
    return error.message;
  }

  if (typeof payload.message === 'string' && payload.message.trim()) {
    return payload.message;
  }

  return fallback;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(payload, 'Request failed'));
  }

  return payload as T;
};

const formatBreakElapsed = (breakStartAt: string | null, now: Date) => {
  if (!breakStartAt) {
    return '0m';
  }

  const startAt = new Date(breakStartAt);
  const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - startAt.getTime()) / 1000));
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);

  if (hours > 0) {
    return `${String(hours)}h ${String(minutes).padStart(2, '0')}m`;
  }

  return `${String(minutes)}m`;
};

const formatBreakTitle = (breakStartAt: string | null, now: Date, baseTitle: string) => {
  if (!breakStartAt) {
    return baseTitle;
  }

  const startAt = new Date(breakStartAt);
  const elapsedMinutes = Math.max(
    0,
    Math.floor((now.getTime() - startAt.getTime()) / 1000 / 60)
  );
  const elapsedLabel =
    elapsedMinutes >= 60
      ? formatBreakElapsed(breakStartAt, now)
      : `${String(elapsedMinutes)}m`;

  if (elapsedMinutes >= 30) {
    return `⚠ Break Overdue · ${elapsedLabel} · ${baseTitle}`;
  }

  return `⏸ On Break · ${elapsedLabel} · ${baseTitle}`;
};

function useEndBreakAction() {
  const { attendance, setAttendance } = useEssAttendanceStatus();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const activeSession = attendance.sessions.find((session) => session.active) ?? null;
  const activeBreak = activeSession?.breaks.find((currentBreak) => currentBreak.active) ?? null;

  const endBreak = () => {
    if (!activeBreak) {
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<{ attendance: AttendanceEntry }>(
          '/api/tenant/attendance/breaks/end',
          {
            method: 'POST'
          }
        );

        setAttendance(response.attendance);
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to end break');
      }
    });
  };

  return { endBreak, pending, error };
}

function EssBreakTitleManager() {
  const pathname = usePathname();
  const { attendance } = useEssAttendanceStatus();
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const baseTitleRef = useRef('ESS');

  const activeSession = attendance.sessions.find((session) => session.active) ?? null;
  const activeBreak = activeSession?.breaks.find((currentBreak) => currentBreak.active) ?? null;

  useEffect(() => {
    baseTitleRef.current = document.title;
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!activeBreak) {
      baseTitleRef.current = document.title;
      return;
    }

    const baseTitle = baseTitleRef.current || 'ESS';
    const nextTitle = formatBreakTitle(activeBreak.breakStartAt, currentTime, baseTitle);
    const previousTitle = document.title;
    document.title = nextTitle;

    return () => {
      if (document.title === nextTitle) {
        document.title = previousTitle;
      }
    };
  }, [activeBreak, currentTime, pathname]);

  return null;
}

function EssFloatingEndBreakButton() {
  const { attendance } = useEssAttendanceStatus();
  const { endBreak, pending, error } = useEndBreakAction();
  const [currentTime, setCurrentTime] = useState(() => new Date());

  const activeSession = attendance.sessions.find((session) => session.active) ?? null;
  const activeBreak = activeSession?.breaks.find((currentBreak) => currentBreak.active) ?? null;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  if (!activeBreak) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={endBreak}
      disabled={pending}
      className="fixed bottom-5 right-5 z-[60] inline-flex items-center gap-3 rounded-full border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950 shadow-[0_16px_32px_rgba(15,23,42,0.16)] transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
      aria-label="End break"
      title="End break"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
          <path
            d="M10 4.25a5.75 5.75 0 1 0 5.75 5.75A5.76 5.76 0 0 0 10 4.25Zm0 2.25a.75.75 0 0 1 .75.75v2.5l1.8 1.1a.75.75 0 1 1-.78 1.28l-2.17-1.33A.75.75 0 0 1 9.25 10V7.25A.75.75 0 0 1 10 6.5Z"
            fill="currentColor"
          />
        </svg>
      </span>
      <span className="flex flex-col items-start leading-tight">
        <span>{pending ? 'Ending...' : 'End Break'}</span>
        <span className="text-xs font-medium text-amber-800/80">
          {formatBreakElapsed(activeBreak.breakStartAt, currentTime)}
        </span>
      </span>
      {error ? <span className="sr-only">{error}</span> : null}
    </button>
  );
}

export function EssShell({ user, initialAttendance, children }: EssShellProps) {
  const navigationGroups = [
    {
      label: 'Employee Self-Service',
      items: [
        {
                label: 'Employee Self-Service',
                icon: 'home' as const,
                children: [
                  { label: 'Dashboard', href: '/ess', icon: 'home' as const },
                  { label: 'Leave', href: '/ess/leave', icon: 'calendar' as const },
                  { label: 'Attendance', href: '/ess/attendance', icon: 'clock' as const },
                  { label: 'Holidays', href: '/ess/holidays', icon: 'calendar' as const },
                  { label: 'Announcements', href: '/ess/announcements', icon: 'layers' as const },
                  { label: 'Performance Review', href: '/ess/performance', icon: 'folder' as const },
                  ...(user.canAccessProjects
                    ? [{ label: 'Projects', href: '/ess/projects', icon: 'layers' as const }]
                    : []),
                  { label: 'Profile', href: '/ess/profile', icon: 'users' as const },
                  { label: 'Documents', href: '/ess/documents', icon: 'folder' as const },
                  { label: 'Investments', badge: 'Soon', icon: 'grid' as const },
                  { label: 'Helpdesk', href: '/ess/helpdesk', icon: 'bell' as const }
                ]
              }
      ]
    },
    ...(user.isManager
      ? [
          {
            label: 'Reporting Manager',
            items: [
              {
                label: 'Reporting Manager',
                icon: 'layers' as const,
                children: [
                  { label: 'Team Attendance', href: '/ess/team-attendance', icon: 'clock' as const },
                  { label: 'Attendance Corrections', href: '/ess/team-attendance/corrections', icon: 'clock' as const },
                  { label: 'Approvals', href: '/ess/approvals', icon: 'layers' as const },
                  { label: 'Performance Review', href: '/ess/performance/manage', icon: 'folder' as const },
                  { label: 'Team Helpdesk', href: '/ess/helpdesk/team', icon: 'bell' as const }
                ]
              }
            ]
          }
        ]
      : [])
  ];

  return (
    <EssAttendanceStatusProvider initialAttendance={initialAttendance}>
      <EssBreakTitleManager />
      <EssFloatingEndBreakButton />
      <UnifiedShell
        workspaceLabel="ESS workspace"
        title="Employee self service for daily work, time, and team flow"
        subtitle="This workspace is shared by employees and reporting managers. Manager capability is layered into the same shell when direct reports exist."
        showWorkspaceIntro={false}
        user={{
          displayName: user.displayName,
          email: user.email,
          tertiary: user.isManager
            ? `${user.designation ?? 'Employee'} / manager of ${String(user.directReportsCount)}`
            : user.designation ?? 'Employee'
        }}
        navGroups={navigationGroups}
        headerActions={
          <Link
            href="/ess/helpdesk"
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-[color:var(--sidebar-muted)] transition hover:bg-slate-50"
            aria-label="Open helpdesk"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
              <path
                d="M4 5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H8l-3.5 2V5.5Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        }
        notificationContext={{
          tenantId: user.tenantId,
          membershipId: user.membershipId,
          href: '/ess/notifications'
        }}
      >
        {children}
      </UnifiedShell>
    </EssAttendanceStatusProvider>
  );
}

