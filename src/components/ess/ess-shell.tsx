import type { ReactNode } from 'react';
import { UnifiedShell } from '@/components/shared/unified-shell';

type EssShellProps = {
  user: {
    displayName: string;
    email: string;
    designation: string | null;
    isManager: boolean;
    directReportsCount: number;
  };
  children: ReactNode;
};

export function EssShell({ user, children }: EssShellProps) {
  const navigationGroups = [
    {
      label: 'Self service',
      items: [
        { label: 'Home', href: '/ess', icon: 'home' as const },
        { label: 'Attendance', href: '/ess/attendance', icon: 'clock' as const },
        { label: 'Leave', href: '/ess/leave', icon: 'calendar' as const },
        { label: 'My Profile', href: '/ess/profile', icon: 'users' as const }
      ]
    },
    ...(user.isManager
      ? [
          {
            label: 'Manager tools',
            items: [
              {
                label: 'Manager tools',
                icon: 'layers' as const,
                children: [
                  { label: 'Team Attendance', href: '/ess/team-attendance' },
                  { label: 'Approvals', href: '/ess/approvals' }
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
    >
      {children}
    </UnifiedShell>
  );
}
