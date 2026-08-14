'use client';

import { useState, useTransition } from 'react';
import { updateMembershipDeviceAccess } from './membership-api';
import type {
  AttendanceDeviceAction,
  Membership
} from './membership-types';

type MembershipDeviceAccessCardProps = {
  membership: Membership;
  onChanged: (changes: Partial<Membership>) => void;
};

const actionOptions: Array<{
  action: AttendanceDeviceAction;
  label: string;
  description: string;
}> = [
  {
    action: 'check_in',
    label: 'Check in',
    description: 'Start the attendance session'
  },
  {
    action: 'check_out',
    label: 'Check out',
    description: 'End the attendance session'
  },
  {
    action: 'break_start',
    label: 'Start break',
    description: 'Begin an attendance break'
  },
  {
    action: 'break_end',
    label: 'End break',
    description: 'Return from an attendance break'
  }
];

export function MembershipDeviceAccessCard({
  membership,
  onChanged
}: MembershipDeviceAccessCardProps) {
  const [restrictedActions, setRestrictedActions] = useState<AttendanceDeviceAction[]>(
    membership.desktopOnlyAttendanceActions ?? []
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const saveActions = (nextActions: AttendanceDeviceAction[]) => {
    setMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const result = await updateMembershipDeviceAccess(membership.id, nextActions);
        const savedActions = result.membership.desktopOnlyAttendanceActions ?? [];
        setRestrictedActions(savedActions);
        onChanged({ desktopOnlyAttendanceActions: savedActions });
        setMessage(
          savedActions.length
            ? 'Computer-only attendance actions updated.'
            : 'Attendance actions are allowed from all supported devices.'
        );
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Unable to update attendance device restrictions'
        );
      }
    });
  };

  const toggleAction = (action: AttendanceDeviceAction) => {
    const nextActions = restrictedActions.includes(action)
      ? restrictedActions.filter((candidate) => candidate !== action)
      : [...restrictedActions, action];
    saveActions(nextActions);
  };

  return (
    <section className="surface-card relative w-full overflow-hidden p-6">
      <p className="section-label">Attendance device restrictions</p>
      <p className="mt-3 text-sm leading-6 text-[color:var(--text-muted)]">
        Select the attendance actions this employee must perform from a laptop or desktop.
        System login and other ESS features remain available from supported phones and tablets.
      </p>

      <div className="mt-6 grid gap-3 md:grid-cols-2" aria-busy={pending}>
        {actionOptions.map((option) => {
          const selected = restrictedActions.includes(option.action);

          return (
            <label
              key={option.action}
              className={`flex cursor-pointer items-start gap-3 rounded-[1.25rem] border p-4 transition ${
                selected
                  ? 'border-red-300 bg-red-50'
                  : 'border-[color:var(--border)] bg-[color:var(--surface-muted)]'
              } ${pending || membership.status !== 'active' ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <input
                type="checkbox"
                checked={selected}
                disabled={pending || membership.status !== 'active'}
                onChange={() => {
                  toggleAction(option.action);
                }}
                className="mt-1 h-4 w-4 accent-red-600"
              />
              <span>
                <span className="block text-sm font-semibold text-slate-900">
                  {option.label} — computer only
                </span>
                <span className="mt-1 block text-sm leading-6 text-[color:var(--text-muted)]">
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {membership.status !== 'active' ? (
        <p className="mt-4 text-sm text-[color:var(--text-muted)]">
          Attendance device restrictions can be changed only while the membership is active.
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
            Updating attendance restrictions...
          </div>
        </div>
      ) : null}
    </section>
  );
}
