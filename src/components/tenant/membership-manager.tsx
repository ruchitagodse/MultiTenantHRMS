'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  FormLabel,
  InfoCard,
  PageHeader,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';

const HIRE_ROLE_TABS_MAPPING: Record<string, string[]> = {
  recruiter: ['Requisitions', 'Candidates', 'Onboarding', 'Reports'],
  ta_lead: ['Requisitions', 'Candidates', 'Onboarding', 'Reports'],
  hiring_manager: ['Requisitions', 'Candidates', 'Onboarding', 'Reports'],
  account_manager: ['Clients', 'Requisitions', 'Candidates', 'Onboarding', 'Placements', 'Contracts', 'Reports'],
  hr_manager: ['Placements', 'Contracts', 'Onboarding', 'Reports'],
  finance: ['Finance', 'Reports'],
  hire_admin: ['Masters', 'Reports'],
  management: ['Reports']
};

type Membership = {
  id: string;
  tenantId: string;
  userId: string;
  role: 'tenant_admin' | 'employee' | 'platform_admin';
  status: 'active' | 'invited' | 'disabled' | 'archived';
  createdAt: string | Date;
  updatedAt: string | Date;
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
  moduleRoles?: ModuleRoleAssignment[];
};

type ModuleRoleAssignment = {
  id: string;
  moduleKey: string;
  roleKey: string;
  status: 'active' | 'revoked';
};

type ModuleRoleDefinition = {
  key: string;
  label: string;
  description: string;
};

type ModuleRoleRegistry = {
  modules: Array<{
    key: string;
    label: string;
    description: string;
    roles: ModuleRoleDefinition[];
  }>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const formatMembershipError = (message: string) => {
  if (message === 'The email must exist in Firebase Authentication before access can be granted') {
    return 'This email does not exist in Firebase yet. Create login access from the employee screen, or ask the user to sign in once with Google or Microsoft first.';
  }

  return message;
};

const buildRoleDrafts = (memberships: Membership[]) =>
  memberships.reduce<Record<string, string[]>>((drafts, membership) => {
    drafts[membership.id] =
      membership.moduleRoles
        ?.filter((role) => role.moduleKey === 'hire' && role.status === 'active')
        .map((role) => role.roleKey) ?? [];

    return drafts;
  }, {});

type MembershipManagerProps = {
  initialMemberships?: Membership[];
  initialModuleRoleRegistry?: ModuleRoleRegistry;
};

export function MembershipManager({
  initialMemberships,
  initialModuleRoleRegistry
}: MembershipManagerProps) {
  const [memberships, setMemberships] = useState<Membership[]>(initialMemberships ?? []);
  const [moduleRoleRegistry, setModuleRoleRegistry] = useState<ModuleRoleRegistry>(
    initialModuleRoleRegistry ?? { modules: [] }
  );
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string[]>>(
    buildRoleDrafts(initialMemberships ?? [])
  );
  const [savingModuleAccessId, setSavingModuleAccessId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'tenant_admin' | 'employee'>('employee');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadMemberships = () => {
    startTransition(async () => {
      setError(null);
      try {
        const [registryResponse, membershipResponse] = await Promise.all([
          requestJson<ModuleRoleRegistry>('/api/tenant/module-roles/registry'),
          requestJson<{ memberships: Membership[] }>('/api/tenant/memberships/module-roles')
        ]);
        setModuleRoleRegistry(registryResponse);
        setMemberships(membershipResponse.memberships);
        setRoleDrafts(buildRoleDrafts(membershipResponse.memberships));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? formatMembershipError(loadError.message)
            : 'Unable to load user access'
        );
      }
    });
  };

  useEffect(() => {
    if (initialMemberships !== undefined && initialModuleRoleRegistry !== undefined) {
      return;
    }

    loadMemberships();
  }, [initialMemberships, initialModuleRoleRegistry]);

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
            ? formatMembershipError(submitError.message)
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
            ? formatMembershipError(updateError.message)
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
            ? formatMembershipError(disableError.message)
            : 'Unable to disable access'
        );
      }
    });
  };

  const setDraftRole = (membershipId: string, roleKey: string, checked: boolean) => {
    setRoleDrafts((currentDrafts) => {
      const currentRoles = currentDrafts[membershipId] ?? [];
      const nextRoles = checked
        ? [...new Set([...currentRoles, roleKey])]
        : currentRoles.filter((currentRole) => currentRole !== roleKey);

      return {
        ...currentDrafts,
        [membershipId]: nextRoles
      };
    });
  };

  const saveHireAccess = (membershipId: string) => {
    setError(null);
    setStatusMessage(null);
    setSavingModuleAccessId(membershipId);

    startTransition(async () => {
      try {
        await requestJson<{ moduleRoles: ModuleRoleAssignment[] }>(
          `/api/tenant/memberships/${membershipId}/module-roles`,
          {
            method: 'PUT',
            body: JSON.stringify({
              moduleKey: 'hire',
              roleKeys: roleDrafts[membershipId] ?? []
            })
          }
        );

        setStatusMessage('Module access updated.');
        loadMemberships();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? formatMembershipError(saveError.message)
            : 'Unable to update module access'
        );
      } finally {
        setSavingModuleAccessId(null);
      }
    });
  };

  const getRoleToggleState = (membership: Membership) => {
    if (membership.role === 'tenant_admin') {
      if (!membership.employee) {
        return {
          nextRole: 'employee' as const,
          label: 'Link employee first',
          disabled: true
        };
      }

      return {
        nextRole: 'employee' as const,
        label: 'Make employee',
        disabled: false
      };
    }

    return {
      nextRole: 'tenant_admin' as const,
      label: 'Make tenant admin',
      disabled: false
    };
  };

  const hireModule = moduleRoleRegistry.modules.find((module) => module.key === 'hire') ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        subtitle="Manage login access, roles, and linked employee accounts."
        actions={
          <button type="button" onClick={loadMemberships} className="btn-secondary">
            Refresh list
          </button>
        }
      />

      <SplitPanel
        main={
          <SectionCard
            title="Current access"
            description="Review each user's access, role, and linked employee record."
          >
            <div className="table-shell">
              {memberships.length === 0 ? (
                <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                  No users yet. Use the panel on the right to grant access.
                </div>
              ) : (
                <>
                  <div className="table-grid-header lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto]">
                    <span>User</span>
                    <span>Employee link</span>
                    <span className="text-right">Actions</span>
                  </div>
                  {memberships.map((membership) => {
                    const toggleState = getRoleToggleState(membership);
                    const canEditModuleAccess =
                      membership.status === 'active' &&
                      membership.employee?.employmentStatus === 'active';
                    const selectedHireRoles = roleDrafts[membership.id] ?? [];
                    const activeHireRoleLabels =
                      hireModule?.roles
                        .filter((roleDefinition) =>
                          membership.moduleRoles?.some(
                            (role) =>
                              role.moduleKey === 'hire' &&
                              role.roleKey === roleDefinition.key &&
                              role.status === 'active'
                          )
                        )
                        .map((roleDefinition) => roleDefinition.label) ?? [];

                    return (
                      <div
                        key={membership.id}
                        className="table-grid-row lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-3">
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
                          <p className="mt-2 break-words text-sm text-[color:var(--text-muted)]">
                            {membership.user.email}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[color:var(--text-muted)]">
                            <span className="rounded-full bg-[color:var(--surface-muted)] px-3 py-1 font-medium text-slate-700">
                              {membership.role === 'tenant_admin' ? 'Tenant admin' : 'Employee'}
                            </span>
                            <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                              access role
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)] lg:hidden">
                            Employee link
                          </p>
                          {membership.employee ? (
                            <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                              <p className="font-semibold text-slate-900">
                                {membership.employee.displayName}
                              </p>
                              <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                {membership.employee.employmentStatus}
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-2xl border border-dashed border-[color:var(--border)] bg-white p-4 text-sm text-[color:var(--text-muted)]">
                              No HR employee linked yet.
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 lg:justify-end">
                          {membership.status === 'active' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  changeRole(membership.id, toggleState.nextRole);
                                }}
                                disabled={toggleState.disabled}
                                className="btn-secondary !rounded-full !px-4 !py-2"
                                title={
                                  toggleState.disabled
                                    ? 'Create or link the HR employee record before switching this user to employee access.'
                                    : undefined
                                }
                              >
                                {toggleState.label}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  disableAccess(membership.id);
                                }}
                                className="btn-accent !rounded-full !px-4 !py-2"
                              >
                                Disable
                              </button>
                            </>
                          ) : (
                            <span className="status-pill-neutral">Disabled</span>
                          )}
                        </div>

                        {hireModule ? (
                          <div className="lg:col-span-3">
                            <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-slate-900">
                                    Module access: {hireModule.label}
                                  </p>
                                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                    {canEditModuleAccess
                                      ? activeHireRoleLabels.length > 0
                                        ? `Current roles: ${activeHireRoleLabels.join(', ')}`
                                        : 'No Hire roles assigned.'
                                      : 'Requires active login access linked to an active employee.'}
                                  </p>
                                </div>
                                {canEditModuleAccess ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      saveHireAccess(membership.id);
                                    }}
                                    disabled={pending || savingModuleAccessId === membership.id}
                                    className="btn-secondary !rounded-full !px-4 !py-2"
                                  >
                                    {savingModuleAccessId === membership.id
                                      ? 'Saving...'
                                      : 'Save hire access'}
                                  </button>
                                ) : null}
                              </div>
                              {canEditModuleAccess ? (
                                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                                  {hireModule.roles.map((roleDefinition) => (
                                    <label
                                      key={roleDefinition.key}
                                      className="flex min-h-24 gap-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3 text-sm"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedHireRoles.includes(roleDefinition.key)}
                                        onChange={(event) => {
                                          setDraftRole(
                                            membership.id,
                                            roleDefinition.key,
                                            event.target.checked
                                          );
                                        }}
                                        className="mt-1 h-4 w-4 rounded border-[color:var(--border-strong)]"
                                      />
                                      <span className="flex flex-col h-full justify-between">
                                        <span>
                                          <span className="block font-semibold text-slate-900">
                                            {roleDefinition.label}
                                          </span>
                                          <span className="mt-1 block leading-5 text-[color:var(--text-muted)]">
                                            {roleDefinition.description}
                                          </span>
                                        </span>
                                        {HIRE_ROLE_TABS_MAPPING[roleDefinition.key] ? (
                                          <div className="mt-2.5 flex flex-wrap gap-1">
                                            {HIRE_ROLE_TABS_MAPPING[roleDefinition.key].map((tab) => (
                                              <span
                                                key={tab}
                                                className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 border border-slate-200"
                                              >
                                                {tab}
                                              </span>
                                            ))}
                                          </div>
                                        ) : null}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </SectionCard>
        }
        aside={
          <>
            <SectionCard
              title="Grant access"
              description="Add new access or reactivate an existing account."
            >
              <div className="space-y-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Work email</FormLabel>
                  <input
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                    }}
                    className="control-input"
                    placeholder="employee@company.com"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Tenant role</FormLabel>
                  <select
                    value={role}
                    onChange={(event) => {
                      setRole(event.target.value as 'tenant_admin' | 'employee');
                    }}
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
                <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                  Use this form for an existing Firebase user. If the person has never signed in before, create their login access from the employee record instead.
                </p>
              </div>
            </SectionCard>
            <InfoCard label="Note">
              Employee access requires a matching HR employee record.
            </InfoCard>
          </>
        }
      />
    </div>
  );
}
