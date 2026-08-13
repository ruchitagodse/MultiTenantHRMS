import Link from 'next/link';
import { PageHeader } from '@/components/ui/workspace-primitives';
import type { Membership } from './membership-types';

type MembershipAccessHeaderProps = { membership: Membership };

export function MembershipAccessHeader({ membership }: MembershipAccessHeaderProps) {
  return (
    <>
      <Link href="/app/users" className="text-sm font-semibold text-[color:var(--brand-deep)]">
        ← Back to users
      </Link>
      <PageHeader
        label="Users and access"
        title={membership.user.displayName}
        subtitle={membership.user.email}
        actions={<span className={membership.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>{membership.status}</span>}
      />
    </>
  );
}
