'use client';

import { useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { disableMembership, grantMembershipAccess } from './membership-api';
import type { Membership } from './membership-types';

type MembershipLoginAccessTabProps = { membership: Membership; onChanged: () => void };

export function MembershipLoginAccessTab({ membership, onChanged }: MembershipLoginAccessTabProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmDisable, setConfirmDisable] = useState(false);

  const changeLoginAccess = (enabled: boolean) => {
    startTransition(async () => {
      try {
        if (enabled) {
          await grantMembershipAccess(membership.user.email, membership.role === 'tenant_admin' ? 'tenant_admin' : 'employee');
        } else {
          await disableMembership(membership.id);
        }
        setMessage(enabled ? 'Login access enabled.' : 'Login access disabled.');
        onChanged();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to update login access');
      }
    });
  };

  return (
    <section className="surface-card w-full p-6">
      <p className="section-label">Login access</p>
      <div className="mt-6 grid gap-5 md:grid-cols-2 md:items-stretch">
        <div className="flex flex-col justify-center rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
          <p className="text-sm text-[color:var(--text-muted)]">Sign-in email</p>
          <p className="mt-1 font-semibold text-slate-900">{membership.user.email}</p>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
          <div>
            <p className="font-semibold text-slate-900">Allow login access</p>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">Controls whether this user can sign in to the tenant workspace.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={membership.status === 'active'}
            onClick={() => {
              if (membership.status === 'active') setConfirmDisable(true);
              else changeLoginAccess(true);
            }}
            disabled={pending}
            className={`relative h-7 w-12 rounded-full transition ${membership.status === 'active' ? 'bg-[color:var(--brand)]' : 'bg-slate-300'}`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${membership.status === 'active' ? 'left-6' : 'left-1'}`} />
          </button>
        </div>
        {message ? <p className="feedback-success">{message}</p> : null}
        {error ? <p className="feedback-error">{error}</p> : null}
      </div>
      <ConfirmModal
        open={confirmDisable}
        title="Disable login access?"
        message="This user will no longer be able to sign in to the tenant workspace."
        confirmLabel={pending ? 'Disabling...' : 'Disable access'}
        confirmButtonClassName="btn-danger"
        pending={pending}
        onConfirm={() => { setConfirmDisable(false); changeLoginAccess(false); }}
        onCancel={() => { setConfirmDisable(false); }}
      />
    </section>
  );
}
