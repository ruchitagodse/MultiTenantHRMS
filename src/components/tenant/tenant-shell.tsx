import type { ReactNode } from 'react';
import { UnifiedShell } from '@/components/shared/unified-shell';

type TenantShellProps = {
  user: {
    displayName: string;
    email: string;
    tenantStatus: string;
    onboardingCompleted: boolean;
  };
  children: ReactNode;
};

const navigationGroups = [
  {
    label: 'Overview',
    items: [{ label: 'Workspace home', href: '/app', icon: 'home' as const }]
  },
  {
    label: 'Organization',
    items: [
      {
        label: 'Organization',
        icon: 'building' as const,
        children: [
          { label: 'Departments', href: '/app/departments' },
          { label: 'Users and access', href: '/app/users' },
          { label: 'Employees', href: '/app/employees' }
        ]
      }
    ]
  },
  {
    label: 'Setup',
    items: [
      {
        label: 'Setup',
        icon: 'settings' as const,
        children: [
          { label: 'Company Info', href: '/app/settings/company' },
          { label: 'Offices', href: '/app/settings/offices' },
          { label: 'Department', href: '/app/settings/departments' },
          { label: 'Job Titles', href: '/app/settings/job-titles' },
          { label: 'Work Schedule', href: '/app/settings/work-schedules' },
          { label: 'Notification Preferences', href: '/app/settings/notifications' },
          { label: 'Subscription', href: '/app/settings/subscription' },
          { label: 'Password', href: '/app/settings/password' },
          { label: 'Integration', href: '/app/settings/integrations' },
          { label: 'Permission', href: '/app/settings/permissions' }
        ]
      }
    ]
  },
  {
    label: 'Operations',
    items: [
      {
        label: 'Operations',
        icon: 'clock' as const,
        children: [
          { label: 'Attendance', href: '/app/attendance' },
          { label: 'Leave', href: '/app/leave' },
          { label: 'Holidays', href: '/app/holidays' },
          { label: 'Documents', href: '/app/documents' }
        ]
      }
    ]
  }
];

export function TenantShell({ user, children }: TenantShellProps) {
  return (
    <UnifiedShell
      workspaceLabel="Tenant workspace"
      title="Operations, people, and organization in one admin frame"
      subtitle="The tenant side now follows a white-first control plane. Use the left navigation to move between setup, people operations, and future HR modules without leaving the same product system."
      showWorkspaceIntro={false}
      user={{
        displayName: user.displayName,
        email: user.email,
        tertiary: `${user.tenantStatus} / ${user.onboardingCompleted ? 'ready' : 'setup pending'}`
      }}
      navGroups={navigationGroups}
    >
      {children}
    </UnifiedShell>
  );
}
