'use client';

import { useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { updateMembershipDeviceAccess } from './membership-api';
import type { Membership } from './membership-types';

type DeviceAccessPolicy = 'any_device' | 'computer_only';

type MembershipDeviceAccessCardProps = {
  membership: Membership;
  onChanged: (changes: Partial<Membership>) => void;
};

export function MembershipDeviceAccessCard({
  membership,
  onChanged
}: MembershipDeviceAccessCardProps) {
  const [policy, setPolicy] = useState<DeviceAccessPolicy>(
    membership.deviceAccessPolicy ?? 'any_device'
  );
  const [confirmRestriction, setConfirmRestriction] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const savePolicy = (nextPolicy: DeviceAccessPolicy) => {
    setMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const result = await updateMembershipDeviceAccess(membership.id, nextPolicy);
        const savedPolicy = result.membership.deviceAccessPolicy ?? nextPolicy;
        setPolicy(savedPolicy);
        onChanged({ deviceAccessPolicy: savedPolicy });
        setMessage(
          savedPolicy === 'computer_only'
            ? 'Computer-only access enabled.'
            : 'Access from all supported devices enabled.'
        );
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to update device access');
      }
    });
  };

  const computerOnly = policy === 'computer_only';

  return (
    <>
      <section className="surface-card relative w-full overflow-hidden p-6">
        <p className="section-label">Device access</p>
        <p className="mt-3 text-sm leading-6 text-[color:var(--text-muted)]">
          Control whether this user can sign in from phones and tablets.
        </p>

        <div
          className="surface-muted mt-6 flex items-center justify-between gap-4 p-5"
          aria-busy={pending}
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Restrict this user to computer access
            </p>
            <p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">
              {computerOnly
                ? 'Only laptop and desktop access is allowed. Phone and tablet access is blocked.'
                : 'This user can access the system from any supported device.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={computerOnly}
            aria-label="Restrict this user to computer access"
            disabled={pending || membership.status !== 'active'}
            onClick={() => {
              if (computerOnly) {
                savePolicy('any_device');
              } else {
                setConfirmRestriction(true);
              }
            }}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${computerOnly ? 'bg-[color:var(--brand)]' : 'bg-slate-300'} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${computerOnly ? 'left-6' : 'left-1'}`}
            />
          </button>
        </div>

        {membership.status !== 'active' ? (
          <p className="mt-4 text-sm text-[color:var(--text-muted)]">
            Device access can be changed only while the membership is active.
          </p>
        ) : null}
        {message ? <p className="feedback-success mt-4">{message}</p> : null}
        {error ? <p className="feedback-error mt-4">{error}</p> : null}
        {pending ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 p-6 backdrop-blur-[1px]"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-3 rounded-full border border-[color:var(--border)] bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-lg">
              <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-[color:var(--border)] border-t-[color:var(--brand)]"
                aria-hidden="true"
              />
              Updating device access...
            </div>
          </div>
        ) : null}
      </section>

      <ConfirmModal
        open={confirmRestriction}
        title="Restrict this user to computer access?"
        message="Phone and tablet access will be blocked. Existing sessions on those devices will be ended."
        confirmLabel="Restrict access"
        confirmButtonClassName="btn-danger"
        pending={pending}
        onConfirm={() => {
          setConfirmRestriction(false);
          savePolicy('computer_only');
        }}
        onCancel={() => { setConfirmRestriction(false); }}
      />
    </>
  );
}
