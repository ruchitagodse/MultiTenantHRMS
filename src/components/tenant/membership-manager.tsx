'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  FormLabel,
  InfoCard,
  PageHeader,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';

type Membership = {
  id: string;
  tenantId: string;
  userId: string;
  role: 'tenant_admin' | 'employee' | 'platform_admin';
  status: 'active' | 'invited' | 'disabled';
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    firebaseUid: string;
    email: string;
    displayName: string;
  };
  employee: {
    id: string;
    displayName: string;
    employmentStatus: string;
  } | null;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

export function MembershipManager() {
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'tenant_admin' | 'employee'>('employee');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadMemberships = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ memberships: Membership[] }>(
          '/api/tenant/memberships'
        );
        setMemberships(response.memberships);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load user access'
        );
      }
    });
  };

  useEffect(() => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ memberships: Membership[] }>(
          '/api/tenant/memberships'
        );
        setMemberships(response.memberships);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load user access'
        );
      }
    });
  }, []);

  const grantAccess = () => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ membership: Membership }>('/api/tenant/memberships', {
          method: 'POST',
          body: JSON.stringify({
            email,
            role
          })
        });

        setEmail('');
        setRole('employee');
        setStatusMessage('User access granted or reactivated.');
        loadMemberships();
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? submitError.message
            : 'Unable to grant access'
        );
      }
    });
  };

  const changeRole = (
    membershipId: string,
    nextRole: 'tenant_admin' | 'employee'
  ) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ membership: Membership }>(
          `/api/tenant/memberships/${membershipId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              role: nextRole
            })
          }
        );

        setStatusMessage('Membership role updated.');
        loadMemberships();
      } catch (updateError) {
        setError(
          updateError instanceof Error
            ? updateError.message
            : 'Unable to update role'
        );
      }
    });
  };

  const disableAccess = (membershipId: string) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ membership: Membership }>(
          `/api/tenant/memberships/${membershipId}`,
          {
            method: 'DELETE'
          }
        );

        setStatusMessage('Membership disabled.');
        loadMemberships();
      } catch (disableError) {
        setError(
          disableError instanceof Error
            ? disableError.message
            : 'Unable to disable access'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Users and access"
        title="Tenant memberships"
        subtitle="This screen is now the secondary access control surface: useful for review, role changes, and disable actions, while employee setup remains the primary HR workflow."
        actions={
          <button type="button" onClick={loadMemberships} className="btn-secondary">
            Refresh list
          </button>
        }
      />

      <SplitPanel
        main={
          <SectionCard
            label="Membership list"
            title="Current tenant access"
            description="Roles, status, and employee linkage are shown together so admins can review access without losing HR context."
          >
            <div className="table-shell">
              {memberships.length === 0 ? (
                <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                  No tenant users yet. Grant the first employee or admin access from the right-side panel.
                </div>
              ) : (
                memberships.map((membership) => (
                  <div key={membership.id} className="table-row">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {membership.user.displayName}
                        </h3>
                        <span
                          className={
                            membership.status === 'active'
                              ? 'status-pill-success'
                              : membership.status === 'disabled'
                                ? 'status-pill-danger'
                                : 'status-pill-neutral'
                          }
                        >
                          {membership.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {membership.user.email}
                      </p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        role: <strong>{membership.role}</strong>
                      </p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        employee link:{' '}
                        {membership.employee
                          ? `${membership.employee.displayName} (${membership.employee.employmentStatus})`
                          : 'Not linked'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {membership.status === 'active' ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              changeRole(
                                membership.id,
                                membership.role === 'tenant_admin'
                                  ? 'employee'
                                  : 'tenant_admin'
                              )
                            }
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            Make{' '}
                            {membership.role === 'tenant_admin'
                              ? 'employee'
                              : 'tenant admin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => disableAccess(membership.id)}
                            className="btn-accent !rounded-full !px-4 !py-2"
                          >
                            Disable
                          </button>
                        </>
                      ) : (
                        <span className="status-pill-neutral">Disabled</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        }
        aside={
          <>
            <SectionCard
              label="Grant access"
              title="Add or reactivate a membership"
              description="Use this panel when you need direct access control outside the employee setup flow."
            >
              <div className="space-y-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Work email</FormLabel>
                  <input
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="control-input"
                    placeholder="employee@company.com"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Tenant role</FormLabel>
                  <select
                    value={role}
                    onChange={(event) =>
                      setRole(event.target.value as 'tenant_admin' | 'employee')
                    }
                    className="control-input"
                  >
                    <option value="employee">Employee</option>
                    <option value="tenant_admin">Tenant admin</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={grantAccess}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Grant access'}
                </button>
                {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
                {error ? <p className="feedback-error">{error}</p> : null}
              </div>
            </SectionCard>
            <InfoCard label="Access rules in v1">
              <ul className="space-y-3 pl-4">
                <li>Membership status, not just identity, controls tenant access.</li>
                <li>Tenant admins cannot disable their own access from this screen.</li>
                <li>Use employee setup when you want HR record and access to stay linked from the start.</li>
              </ul>
            </InfoCard>
          </>
        }
      />
    </div>
  );
}
