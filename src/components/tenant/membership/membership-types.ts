export type Membership = {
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

export type ModuleRoleAssignment = {
  id: string;
  moduleKey: string;
  roleKey: string;
  status: 'active' | 'revoked';
};

export type ModuleRoleDefinition = {
  key: string;
  label: string;
  description: string;
};

export type ModuleRoleRegistry = {
  modules: Array<{
    key: string;
    label: string;
    description: string;
    roles: ModuleRoleDefinition[];
  }>;
};

export type MembershipAccessTab = 'overview' | 'login' | 'role' | 'hire';

export const isMembershipAccessTab = (
  value: string | null | undefined
): value is MembershipAccessTab =>
  value === 'overview' || value === 'login' || value === 'role' || value === 'hire';
