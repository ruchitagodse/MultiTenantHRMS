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
          { label: 'List tenants', href: '/platform/tenants', icon: 'building' as const },
          { label: 'Onboarding status', href: '/platform/tenants/onboarding', icon: 'clock' as const }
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
          { label: 'Roles', href: '/platform/roles', icon: 'users' as const },
          { label: 'Audit and governance', href: '/platform/governance', icon: 'shield' as const }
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
      showWorkspaceIntro={false}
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
