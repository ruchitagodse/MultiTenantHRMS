import type { ReactNode } from 'react';
import Link from 'next/link';
import { TenantDateTimeFormatProvider } from '@/components/shared/tenant-date-time-format-provider';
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
  initialDateTimeSettings?: {
    dateFormat?: string | null;
    timeFormat?: string | null;
  } | null;
  children: ReactNode;
};

const navigationGroups = [
  {
    label: 'Hire',
    items: [
      {
        label: 'Hire',
        icon: 'layers' as const,
        children: [
          { label: 'Dashboard', href: '/app/hire', icon: 'home' as const },
          { label: 'Clients', href: '/app/hire/clients', icon: 'building' as const },
          { label: 'Requisitions', href: '/app/hire/requisitions', icon: 'layers' as const },
          { label: 'Candidates', href: '/app/hire/candidates', icon: 'users' as const },
          { label: 'Onboarding', href: '/app/hire/onboarding', icon: 'folder' as const },
          { label: 'Placements', href: '/app/hire/placements', icon: 'grid' as const },
          { label: 'Contracts', href: '/app/hire/contracts', icon: 'folder' as const },
          { label: 'Finance', href: '/app/hire/finance', icon: 'grid' as const },
          { label: 'Reports', href: '/app/hire/reports', icon: 'grid' as const },
          { label: 'Masters', href: '/app/hire/settings/masters', icon: 'settings' as const }
        ]
      }
    ]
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
          { label: 'Band Reports', href: '/app/reports/employee-bands', icon: 'grid' as const },
          { label: 'Celebrations', href: '/app/employees/events', icon: 'bell' as const },
          { label: 'User Access', href: '/app/users', icon: 'shield' as const },
          { label: 'HR Policies', href: '/app/documents', icon: 'folder' as const },
          { label: 'Attendance', href: '/app/attendance', icon: 'clock' as const },
          { label: 'Attendance Corrections', href: '/app/attendance/corrections', icon: 'clock' as const },
          { label: 'Attendance Report', href: '/app/attendance/report', icon: 'grid' as const },
          { label: 'Leave', href: '/app/leave', icon: 'calendar' as const },
          { label: 'Payroll', href: '/app/payroll', icon: 'grid' as const },
          { label: 'Announcement', href: '/app/announcements', icon: 'layers' as const },
          { label: 'Helpdesk', href: '/app/helpdesk', icon: 'message' as const },
          { label: 'Scrum Governance', href: '/app/scrum', icon: 'layers' as const }
        ]
      }
    ]
  },
  {
    label: 'Workspaces',
    items: [
      {
        label: 'Workspaces',
        icon: 'grid' as const,
        children: [
          { label: 'Dashboard', href: '/app/workspaces', icon: 'home' as const },
          { label: 'Clients', href: '/app/workspaces/clients', icon: 'building' as const },
          { label: 'Projects', href: '/app/workspaces/projects', icon: 'folder' as const },
          { label: 'Work Management', href: '/app/work-management', icon: 'grid' as const }
        ]
      }
    ]
  },
  {
    label: 'Grow',
    items: [
      {
        label: 'Grow',
        icon: 'folder' as const,
        children: [{ label: 'Performance Review', href: '/app/work/performance', icon: 'folder' as const }]
      }
    ]
  },
  {
    label: 'Exit',
    items: [
      {
        label: 'Exit',
        icon: 'shield' as const,
        children: [
          { label: 'Dashboard', href: '/app/exit', icon: 'home' as const },
          { label: 'Exit cases', href: '/app/exit/cases', icon: 'folder' as const },
          { label: 'Exit settings', href: '/app/exit/document-policy', icon: 'settings' as const }
        ]
      }
    ]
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
          { label: 'Employee Bands', href: '/app/settings/employee-bands', icon: 'folder' as const },
          { label: 'Work Schedule', href: '/app/settings/work-schedules', icon: 'clock' as const },
          { label: 'Attendance', href: '/app/settings/attendance', icon: 'calendar' as const },
          { label: 'Work Management', href: '/app/settings/work-management', icon: 'settings' as const },
          { label: 'Holidays', href: '/app/settings/holidays', icon: 'calendar' as const },
          { label: 'Leave', href: '/app/settings/leave', icon: 'calendar' as const },
          { label: 'Performance Review Setup', href: '/app/settings/performance', icon: 'folder' as const },
          { label: 'Payroll Settings', href: '/app/settings/payroll', icon: 'grid' as const },
          { label: 'Helpdesk', href: '/app/settings/helpdesk', icon: 'message' as const },
          { label: 'Notifications', href: '/app/settings/notifications', icon: 'bell' as const },
          { label: 'Templates', href: '/app/settings/templates', icon: 'layers' as const },
          { label: 'Inventory', href: '/app/settings/inventory', icon: 'grid' as const },
          { label: 'Asset Settings', href: '/app/settings/assets', icon: 'grid' as const },
          { label: 'Vendor Master', href: '/app/settings/vendors', icon: 'grid' as const },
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

export function TenantShell({
  user,
  initialDateTimeSettings = null,
  children
}: TenantShellProps) {
  return (
    <TenantDateTimeFormatProvider initialSettings={initialDateTimeSettings}>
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
        headerActions={
          <Link
            href="/app/helpdesk"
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
          href: '/app/notifications'
        }}
      >
        {children}
      </UnifiedShell>
    </TenantDateTimeFormatProvider>
  );
}
