import type { ReactNode } from 'react';
import Link from 'next/link';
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
  children: ReactNode;
};

export function EssShell({ user, children }: EssShellProps) {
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
                  { label: 'Announcements', href: '/ess/announcements', icon: 'layers' as const },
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
                  { label: 'Approvals', href: '/ess/approvals', icon: 'layers' as const },
                  { label: 'Team Helpdesk', href: '/ess/helpdesk/team', icon: 'bell' as const }
                ]
              }
            ]
          }
        ]
      : [])
  ];

  return (
    <UnifiedShell
      workspaceLabel="ESS workspace"
      title="Employee self service for daily work, time, and team flow"
      subtitle="This workspace is shared by employees and reporting managers. Manager capability is layered into the same shell when direct reports exist."
      showWorkspaceIntro={false}
      user={{
        displayName: user.displayName,
        email: user.email,
        tertiary: user.isManager
          ? `${user.designation ?? 'Employee'} / manager of ${user.directReportsCount}`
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
  );
}
