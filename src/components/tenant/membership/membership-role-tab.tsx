'use client';

import { useState, useTransition } from 'react';
import { FormLabel } from '@/components/ui/workspace-primitives';
import { updateMembershipRole } from './membership-api';
import type { Membership } from './membership-types';

type MembershipRoleTabProps = { membership: Membership; onChanged: (changes: Partial<Membership>) => void };

export function MembershipRoleTab({ membership, onChanged }: MembershipRoleTabProps) {
  const [role, setRole] = useState<'tenant_admin' | 'employee'>(membership.role === 'tenant_admin' ? 'tenant_admin' : 'employee');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = () => { startTransition(async () => { try { const result = await updateMembershipRole(membership.id, role); setMessage('User role updated.'); onChanged(result.membership); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update user role'); } }); };

  return <section className="surface-card w-full p-6"><p className="section-label">Role</p><p className="mt-3 text-sm leading-6 text-[color:var(--text-muted)]">Choose the user’s organization-level role. Module permissions are managed separately in the Hire tab.</p><div className="mt-6 grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end"><label className="grid gap-2"><FormLabel required>Tenant role</FormLabel><select value={role} onChange={(event) => { setRole(event.target.value as typeof role); }} className="control-input"><option value="employee">Employee</option><option value="tenant_admin">Tenant admin</option></select></label><button type="button" onClick={save} disabled={pending} className="btn-primary">{pending ? 'Saving...' : 'Save role'}</button></div><div className="mt-5 space-y-3">{message ? <p className="feedback-success">{message}</p> : null}{error ? <p className="feedback-error">{error}</p> : null}</div></section>;
}
