import type {
  EmployeeLoginSettings,
  Membership,
  ModuleRoleAssignment,
  ModuleRoleRegistry
} from './membership-types';

const getErrorMessage = (body: unknown) => {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const error = body.error;
    if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
      return error.message;
    }
  }
  return 'Request failed';
};

export async function requestMembershipJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(getErrorMessage(body));
  return body as T;
}

export const updateMembershipRole = (membershipId: string, role: 'tenant_admin' | 'employee') =>
  requestMembershipJson<{ membership: Membership }>(`/api/tenant/memberships/${membershipId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role })
  });

export const grantMembershipAccess = (email: string, role: 'tenant_admin' | 'employee') =>
  requestMembershipJson<{ membership: Membership }>('/api/tenant/memberships', {
    method: 'POST',
    body: JSON.stringify({ email, role })
  });

export const disableMembership = (membershipId: string) =>
  requestMembershipJson<{ membership: Membership }>(`/api/tenant/memberships/${membershipId}`, {
    method: 'DELETE'
  });

export const updateMembershipDeviceAccess = (
  membershipId: string,
  desktopOnlyAttendanceActions: Array<
    'check_in' | 'check_out' | 'break_start' | 'break_end'
  >
) =>
  requestMembershipJson<{ membership: Membership }>(
    `/api/tenant/memberships/${membershipId}/device-access`,
    {
      method: 'PATCH',
      body: JSON.stringify({ desktopOnlyAttendanceActions })
    }
  );

export const updateEmployeeLoginSettings = (
  employeeId: string,
  input: Omit<EmployeeLoginSettings, 'accountStateLabel'> & {
    loginPassword?: string;
  }
) =>
  requestMembershipJson<{ employee: { settings: EmployeeLoginSettings } }>(
    `/api/tenant/employees/${employeeId}/settings`,
    {
      method: 'PATCH',
      body: JSON.stringify(input)
    }
  );

export const updateModuleRoles = (membershipId: string, moduleKey: string, roleKeys: string[]) =>
  requestMembershipJson<{ moduleRoles: ModuleRoleAssignment[] }>(
    `/api/tenant/memberships/${membershipId}/module-roles`,
    { method: 'PUT', body: JSON.stringify({ moduleKey, roleKeys }) }
  );

export type MembershipAccessData = {
  membership: Membership;
  registry: ModuleRoleRegistry;
};
