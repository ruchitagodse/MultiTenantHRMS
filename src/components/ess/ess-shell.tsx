import type { ReactNode } from 'react';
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
                  { label: 'Payslips', href: '/ess/payslips', icon: 'folder' as const },
                  { label: 'Leave', href: '/ess/leave', icon: 'calendar' as const },
                  { label: 'Attendance', href: '/ess/attendance', icon: 'clock' as const },
                  ...(user.canAccessProjects
                    ? [{ label: 'Projects', href: '/ess/projects', icon: 'layers' as const }]
                    : []),
                  { label: 'Profile', href: '/ess/profile', icon: 'users' as const },
                  { label: 'Documents', href: '/ess/documents', icon: 'folder' as const },
                  { label: 'Investments', badge: 'Soon', icon: 'grid' as const },
                  { label: 'Help Desk', badge: 'Phase 1', icon: 'bell' as const }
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
                  { label: 'Approvals', href: '/ess/approvals', icon: 'layers' as const }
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
