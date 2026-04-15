import type { ReactNode } from 'react';
import { UnifiedShell } from '@/components/shared/unified-shell';

type PlatformShellProps = {
  user: {
    displayName: string;
    email: string;
  };
  children: ReactNode;
};

const navigationGroups = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', href: '/platform', icon: 'home' as const }]
  },
  {
    label: 'Tenants',
    items: [
      {
        label: 'Tenants',
        icon: 'building' as const,
        children: [
          { label: 'List tenants', href: '/platform/tenants' },
          { label: 'Create tenant', href: '/platform/tenants/create' },
          { label: 'Onboarding status', href: '/platform/tenants/onboarding' }
        ]
      }
    ]
  },
  {
    label: 'Control',
    items: [
      {
        label: 'Control',
        icon: 'shield' as const,
        children: [
          { label: 'Roles', href: '/platform/roles' },
          { label: 'Audit and governance', href: '/platform/governance' }
        ]
      }
    ]
  }
];

export function PlatformShell({ user, children }: PlatformShellProps) {
  return (
    <UnifiedShell
      workspaceLabel="Platform control"
      title="Provision and govern tenant workspaces from one control plane"
      subtitle="The platform side now shares the same product language as the tenant workspace, with tenant lifecycle, onboarding, and future governance modules organized in a consistent navigation model."
      user={{
        displayName: user.displayName,
        email: user.email
      }}
      navGroups={navigationGroups}
    >
      {children}
    </UnifiedShell>
  );
}
