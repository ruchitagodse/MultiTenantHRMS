'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { withAttendanceDeviceSignals } from '@/components/ess/attendance-device-signals';
import type { getTodayAttendance } from '@/modules/attendance';
import {
  EssAttendanceStatusProvider,
  useEssAttendanceStatus
} from '@/components/ess/ess-attendance-status-context';
import { useEssFloatingBreakTimer } from '@/components/ess/ess-floating-break-timer-context';
import { EssFloatingBreakTimerProvider } from '@/components/ess/ess-floating-break-timer-context';
import { TenantDateTimeFormatProvider } from '@/components/shared/tenant-date-time-format-provider';
import { UnifiedShell } from '@/components/shared/unified-shell';
import { getFirebaseMessagingServiceWorkerRegistration } from '@/lib/firebase-client';

type EssShellProps = {
  user: {
    displayName: string;
    email: string;
    profilePhotoUrl: string | null;
    designation: string | null;
    isManager: boolean;
    directReportsCount: number;
    tenantId: string;
    membershipId: string;
    canAccessProjects: boolean;
    canAccessWorkspaces: boolean;
    canAccessWorkManagement: boolean;
    canAccessHire: boolean;
    hireCapabilities?: {
      canManageHireClients: boolean;
      canManageHireRecruitment: boolean;
      canManageHireOnboarding: boolean;
      canManageHireContracts: boolean;
      canRunHireFinance: boolean;
      canAccessHireOperations: boolean;
      canManageHireMasters: boolean;
    };
  };
  initialDateTimeSettings?: {
    dateFormat?: string | null;
    timeFormat?: string | null;
  } | null;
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

const hasHireCapability = (cap: boolean | undefined) => cap !== false;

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

const getBreakCounterParts = (breakStartAt: string | null, now: Date) => {
  if (!breakStartAt) {
    return { hours: '00', minutes: '00', seconds: '00' };
  }

  const startAt = new Date(breakStartAt);
  const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - startAt.getTime()) / 1000));
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;

  return {
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0')
  };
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
  const { closeFloatingBreakTimer, registerEndBreakAction } = useEssFloatingBreakTimer();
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
          withAttendanceDeviceSignals({
            method: 'POST'
          })
        );

        setAttendance(response.attendance);
        closeFloatingBreakTimer();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to end break');
      }
    });
  };

  useEffect(() => registerEndBreakAction(endBreak), [endBreak, registerEndBreakAction]);

  return { endBreak, pending, error };
}

function EssBreakTitleManager() {
  const pathname = usePathname();
  const { attendance } = useEssAttendanceStatus();
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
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
    if (!activeBreak || !currentTime) {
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
  const { isFloatingBreakTimerSupported, openFloatingBreakTimer } = useEssFloatingBreakTimer();
  const { endBreak, pending, error } = useEndBreakAction();
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const breakNotificationRef = useRef<string | null>(null);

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

  const breakStartAt = activeBreak?.breakStartAt ? new Date(activeBreak.breakStartAt) : null;
  const displayTime = currentTime ?? breakStartAt ?? new Date(0);
  const elapsedMinutes = breakStartAt
    ? Math.max(0, Math.floor((displayTime.getTime() - breakStartAt.getTime()) / 60000))
    : 0;

  useEffect(() => {
    if (
      !activeBreak ||
      elapsedMinutes < 60 ||
      !('Notification' in window) ||
      Notification.permission !== 'granted' ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    if (breakNotificationRef.current === activeBreak.id) {
      return;
    }

    breakNotificationRef.current = activeBreak.id;
    void getFirebaseMessagingServiceWorkerRegistration()
      .then((registration) => {
        if (!registration) {
          return;
        }

        return registration.showNotification('Break still active', {
          body: 'Your break has crossed 1 hour. Please end it if you are back.',
          icon: '/icons/icon-192x192.png',
          data: { actionUrl: '/ess/attendance' }
        });
      })
      .catch(() => undefined);
  }, [activeBreak, elapsedMinutes]);

  if (!activeBreak) {
    return null;
  }

  const isOverdue = elapsedMinutes >= 60;
  const isLongBreak = elapsedMinutes >= 45;
  const panelTone = isOverdue
    ? 'border-red-300 bg-red-50 text-red-950 shadow-[0_30px_80px_rgba(127,29,29,0.28)]'
    : isLongBreak
      ? 'border-orange-300 bg-white text-slate-950 shadow-[0_30px_80px_rgba(154,52,18,0.22)]'
      : 'border-teal-200 bg-white text-slate-950 shadow-[0_30px_80px_rgba(15,23,42,0.18)]';
  const iconTone = isOverdue
    ? 'bg-red-100 text-red-700 ring-8 ring-red-200/60'
    : isLongBreak
      ? 'bg-orange-100 text-orange-700 ring-8 ring-orange-200/50'
      : 'bg-teal-50 text-teal-700 ring-8 ring-teal-100';
  const eyebrowTone = isOverdue
    ? 'text-red-700'
    : isLongBreak
      ? 'text-orange-700'
      : 'text-teal-700';
  const helperTone = isOverdue
    ? 'text-red-800'
    : isLongBreak
      ? 'text-orange-800'
      : 'text-slate-600';
  const counterTone = isOverdue
    ? 'border-red-200 bg-white text-red-950'
    : isLongBreak
      ? 'border-orange-200 bg-orange-50 text-orange-950'
      : 'border-slate-200 bg-slate-50 text-slate-950';
  const buttonTone = isOverdue
    ? 'bg-red-700 text-white hover:bg-red-800'
    : isLongBreak
      ? 'bg-orange-700 text-white hover:bg-orange-800'
      : 'bg-teal-700 text-white hover:bg-teal-800';
  const counterParts = getBreakCounterParts(activeBreak.breakStartAt, displayTime);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-live="assertive"
      aria-label="Active break reminder"
    >
      <section
        className={`relative w-full max-w-xl overflow-hidden rounded-[2rem] border p-6 transition md:p-8 ${panelTone} ${
          isOverdue ? 'animate-pulse' : ''
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-1.5 bg-current opacity-30" />
        <div className="flex flex-col items-center text-center">
          <span
            className={`flex h-20 w-20 items-center justify-center rounded-[1.75rem] ${iconTone}`}
          >
            {isOverdue ? (
              <svg viewBox="0 0 24 24" className="h-10 w-10" aria-hidden="true">
                <path
                  d="M12 3.25 21.25 19a1.2 1.2 0 0 1-1.04 1.8H3.79A1.2 1.2 0 0 1 2.75 19L12 3.25Zm0 5.1a.9.9 0 0 0-.9.9v4.9a.9.9 0 1 0 1.8 0v-4.9a.9.9 0 0 0-.9-.9Zm0 9.7a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z"
                  fill="currentColor"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" className="h-10 w-10" aria-hidden="true">
                <path
                  d="M10 4.25a5.75 5.75 0 1 0 5.75 5.75A5.76 5.76 0 0 0 10 4.25Zm0 2.25a.75.75 0 0 1 .75.75v2.5l1.8 1.1a.75.75 0 1 1-.78 1.28l-2.17-1.33A.75.75 0 0 1 9.25 10V7.25A.75.75 0 0 1 10 6.5Z"
                  fill="currentColor"
                />
              </svg>
            )}
          </span>
          <p className={`mt-5 text-xs font-bold uppercase tracking-[0.2em] ${eyebrowTone}`}>
            {isOverdue
              ? 'Break exceeded 1 hour'
              : isLongBreak
                ? 'Long break in progress'
                : 'You are on break'}
          </p>
          <div className="mt-5 flex w-full items-center justify-center gap-2 md:gap-3">
            {[
              ['Hours', counterParts.hours],
              ['Minutes', counterParts.minutes],
              ['Seconds', counterParts.seconds]
            ].map(([label, value], index) => (
              <div key={label} className="flex items-center gap-2 md:gap-3">
                {index > 0 ? (
                  <span className="pb-5 text-3xl font-bold text-slate-400 md:text-5xl">:</span>
                ) : null}
                <div
                  className={`grid h-24 w-20 place-items-center rounded-2xl border font-mono shadow-inner md:h-28 md:w-24 ${counterTone}`}
                >
                  <span className="text-4xl font-bold leading-none tracking-normal md:text-5xl">
                    {value}
                  </span>
                  <span className="mt-1 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-current opacity-55">
                    {label}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className={`mt-4 max-w-sm text-base font-medium leading-7 ${helperTone}`}>
            {isOverdue
              ? 'Please end the break now if you have resumed work.'
              : 'End the break when you resume work so attendance stays accurate.'}
          </p>
          {error ? <p className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}

          <div className="mt-7 w-full">
            <button
              type="button"
              onClick={endBreak}
              disabled={pending}
              className={`inline-flex min-h-16 w-full items-center justify-center rounded-2xl px-6 text-lg font-bold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${buttonTone}`}
            >
              {pending ? 'Ending break...' : isOverdue ? 'End Break Now' : 'End Break'}
            </button>
          </div>
          {isFloatingBreakTimerSupported ? (
            <button
              type="button"
              onClick={() => {
                void openFloatingBreakTimer({
                  breakStartAt: activeBreak.breakStartAt,
                  status: 'active'
                });
              }}
              className="mt-3 text-sm font-semibold text-[color:var(--brand-deep)] underline underline-offset-4 hover:opacity-80"
            >
              Show floating timer
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export function EssShell({
  user,
  initialDateTimeSettings = null,
  initialAttendance,
  children
}: EssShellProps) {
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
                  { label: 'Celebrations', href: '/ess/celebrations', icon: 'bell' as const },
                  { label: 'Announcements', href: '/ess/announcements', icon: 'layers' as const },
                  { label: 'Performance Review', href: '/ess/performance', icon: 'folder' as const },
                  ...(user.canAccessProjects
                    ? [{ label: 'Projects', href: '/ess/projects', icon: 'layers' as const }]
                    : []),
                  { label: 'Profile', href: '/ess/profile', icon: 'users' as const },
                  { label: 'HR Policies', href: '/ess/hr-policies', icon: 'folder' as const },
                  { label: 'Investments', badge: 'Soon', icon: 'grid' as const },
                  { label: 'Helpdesk', href: '/ess/helpdesk', icon: 'message' as const }
                ]
              }
      ]
    },
    ...(user.canAccessWorkspaces || user.canAccessWorkManagement
      ? [{
          label: 'Workspaces',
          items: [{
            label: 'Workspaces',
            icon: 'folder' as const,
            children: [
              ...(user.canAccessWorkspaces ? [
                { label: 'Dashboard', href: '/ess/workspaces', icon: 'home' as const },
                { label: 'Clients', href: '/ess/workspaces/clients', icon: 'building' as const },
                { label: 'Projects', href: '/ess/workspaces/projects', icon: 'folder' as const }
              ] : []),
              ...(user.canAccessWorkManagement ? [{ label: 'Work Management', href: '/ess/work-management', icon: 'grid' as const }] : [])
            ]
          }]
        }]
      : []),
    ...(user.canAccessHire
      ? [
          {
            label: 'Hire',
            items: [
              {
                label: 'Hire',
                icon: 'users' as const,
                children: [
                  { label: 'Dashboard', href: '/ess/hire', icon: 'home' as const },
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireClients) ? [{ label: 'Clients', href: '/ess/hire/clients', icon: 'building' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireRecruitment) ? [{ label: 'Requisitions', href: '/ess/hire/requisitions', icon: 'layers' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireRecruitment) ? [{ label: 'Candidates', href: '/ess/hire/candidates', icon: 'users' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireContracts) ? [{ label: 'Placements', href: '/ess/hire/placements', icon: 'grid' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireContracts) ? [{ label: 'Contracts', href: '/ess/hire/contracts', icon: 'folder' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canRunHireFinance) ? [{ label: 'Finance', href: '/ess/hire/finance', icon: 'grid' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canAccessHireOperations) ? [{ label: 'Reports', href: '/ess/hire/reports', icon: 'grid' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireOnboarding || user.hireCapabilities?.canManageHireRecruitment) ? [{ label: 'Onboarding', href: '/ess/hire/onboarding', icon: 'folder' as const }] : []),
                  ...(hasHireCapability(user.hireCapabilities?.canManageHireMasters) ? [{ label: 'Masters', href: '/ess/hire/settings/masters', icon: 'settings' as const }] : [])
                ]
              }
            ]
          }
        ]
      : []),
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
                  { label: 'Team Tasks', href: '/ess/work-management/team', icon: 'grid' as const },
                  { label: 'Team Helpdesk', href: '/ess/helpdesk/team', icon: 'message' as const }
                ]
              }
            ]
          }
        ]
      : [])
  ];

  return (
    <TenantDateTimeFormatProvider initialSettings={initialDateTimeSettings}>
      <EssAttendanceStatusProvider initialAttendance={initialAttendance}>
        <EssFloatingBreakTimerProvider>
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
              profilePhotoUrl: user.profilePhotoUrl,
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
            profileHref="/ess/profile"
          >
            {children}
          </UnifiedShell>
        </EssFloatingBreakTimerProvider>
      </EssAttendanceStatusProvider>
    </TenantDateTimeFormatProvider>
  );
}

