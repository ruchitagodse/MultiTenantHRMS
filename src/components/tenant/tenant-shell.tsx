import type { ReactNode } from 'react';
import { UnifiedShell } from '@/components/shared/unified-shell';

type TenantShellProps = {
  user: {
    displayName: string;
    email: string;
    tenantStatus: string;
    onboardingCompleted: boolean;
    tenantId: string;
    membershipId: string;
  };
  children: ReactNode;
};

const navigationGroups = [
  {
    label: 'Hire',
    items: [{ label: 'Hire', icon: 'layers' as const }]
  },
  {
    label: 'Work',
    items: [
      {
        label: 'Work',
        icon: 'users' as const,
        children: [
          { label: 'Dashboard', href: '/app', icon: 'home' as const },
          { label: 'Employees', href: '/app/employees', icon: 'users' as const },
          { label: 'User Access', href: '/app/users', icon: 'shield' as const },
          { label: 'HR Documents', href: '/app/documents', icon: 'folder' as const },
          { label: 'Attendance', href: '/app/attendance', icon: 'clock' as const },
          { label: 'Leave', href: '/app/leave', icon: 'calendar' as const },
          { label: 'Scrum Governance', href: '/app/scrum', icon: 'layers' as const }
        ]
      }
    ]
  },
  {
    label: 'Grow',
    items: [{ label: 'Grow', icon: 'folder' as const }]
  },
  {
    label: 'Exit',
    items: [{ label: 'Exit', icon: 'shield' as const }]
  },
  {
    label: 'System',
    items: [
      {
        label: 'System',
        icon: 'settings' as const,
        children: [
          { label: 'Company Info', href: '/app/settings/company', icon: 'building' as const },
          { label: 'Offices', href: '/app/settings/offices', icon: 'building' as const },
          { label: 'Department', href: '/app/settings/departments', icon: 'layers' as const },
          { label: 'Job Titles', href: '/app/settings/job-titles', icon: 'folder' as const },
          { label: 'Work Schedule', href: '/app/settings/work-schedules', icon: 'clock' as const },
          { label: 'Holidays', href: '/app/settings/holidays', icon: 'calendar' as const },
          { label: 'Leave', href: '/app/settings/leave', icon: 'calendar' as const },
          { label: 'Notifications', href: '/app/settings/notifications', icon: 'bell' as const },
          { label: 'Templates', href: '/app/settings/templates', icon: 'layers' as const },
          { label: 'Asset Master', href: '/app/settings/assets', icon: 'grid' as const },
          { label: 'Document Categories', href: '/app/settings/document-categories', icon: 'folder' as const },
          { label: 'Subscription', href: '/app/settings/subscription', icon: 'grid' as const },
          { label: 'Password', href: '/app/settings/password', icon: 'shield' as const },
          { label: 'Integration', href: '/app/settings/integrations', icon: 'layers' as const },
          { label: 'Permission', href: '/app/settings/permissions', icon: 'shield' as const }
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
      notificationContext={{
        tenantId: user.tenantId,
        membershipId: user.membershipId,
        href: '/app/notifications'
      }}
    >
      {children}
    </UnifiedShell>
  );
}
