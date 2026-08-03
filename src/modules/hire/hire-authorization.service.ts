import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { resolveModuleCapabilities } from '@/modules/module-access';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError } from '@/shared/errors';

export const HIRE_MODULE_KEY = 'hire';

export const HIRE_ROLES = [
  'recruiter',
  'ta_lead',
  'hiring_manager',
  'account_manager',
  'hr_manager',
  'finance',
  'hire_admin',
  'management'
] as const;

export type HireRole = (typeof HIRE_ROLES)[number];

type HireContext = TenantScopedSession | PlatformAdminSession;

export type HireCapabilitySnapshot = {
  moduleKey: typeof HIRE_MODULE_KEY;
  tenantRole: HireContext['role'];
  roles: HireRole[];
  isTenantAdmin: boolean;
  canAccessHireOperations: boolean;
  canManageHireClients: boolean;
  canRunHireFinance: boolean;
  canManageHireMasters: boolean;
  canViewHireManagement: boolean;
  canManageHireRecruitment: boolean;
  canManageHireOnboarding: boolean;
  canManageHireContracts: boolean;
  canApproveHireInvoice: boolean;
  canDispatchHireInvoice: boolean;
};

const HIRE_ROLE_SET = new Set<string>(HIRE_ROLES);

const normalizeHireRoles = (roles: string[]) =>
  [...new Set(roles)].filter((role): role is HireRole => HIRE_ROLE_SET.has(role));

const hasAnyRole = (roles: HireRole[], allowedRoles: HireRole[]) =>
  allowedRoles.some((role) => roles.includes(role));

export const buildHireCapabilitySnapshot = (
  ctx: HireContext,
  roles: string[]
): HireCapabilitySnapshot => {
  const hireRoles = ctx.scope === 'tenant' ? normalizeHireRoles(roles) : [];
  const isTenantAdmin = ctx.scope === 'tenant' && ctx.role === 'tenant_admin';

  return {
    moduleKey: HIRE_MODULE_KEY,
    tenantRole: ctx.role,
    roles: hireRoles,
    isTenantAdmin,
    canAccessHireOperations: hireRoles.length > 0,
    canManageHireClients: isTenantAdmin || hireRoles.includes('account_manager'),
    canRunHireFinance: isTenantAdmin || hireRoles.includes('finance'),
    canManageHireMasters: isTenantAdmin || hireRoles.includes('hire_admin'),
    canViewHireManagement: isTenantAdmin || hireRoles.includes('management'),
    canManageHireRecruitment:
      hasAnyRole(hireRoles, ['recruiter', 'ta_lead', 'hiring_manager', 'account_manager']) ||
      isTenantAdmin,
    canManageHireOnboarding: isTenantAdmin || hireRoles.includes('hr_manager'),
    canManageHireContracts:
      isTenantAdmin || hasAnyRole(hireRoles, ['account_manager', 'hr_manager']),
    canApproveHireInvoice: false,
    canDispatchHireInvoice: false
  };
};

export const resolveHireCapabilities = async (ctx: HireContext) => {
  const moduleCapabilities = await resolveModuleCapabilities(ctx, HIRE_MODULE_KEY);
  return buildHireCapabilitySnapshot(ctx, moduleCapabilities.roles);
};

export const assertHireCapability = (
  capabilities: HireCapabilitySnapshot,
  capability: keyof Pick<
    HireCapabilitySnapshot,
    | 'canAccessHireOperations'
    | 'canManageHireClients'
    | 'canRunHireFinance'
    | 'canManageHireMasters'
    | 'canViewHireManagement'
    | 'canManageHireRecruitment'
    | 'canManageHireOnboarding'
    | 'canManageHireContracts'
    | 'canApproveHireInvoice'
    | 'canDispatchHireInvoice'
  >
) => {
  if (!capabilities[capability]) {
    throw new ForbiddenError('Hire capability required');
  }
};

export const hireAuthorizationUtils = {
  HIRE_MODULE_KEY,
  HIRE_ROLES,
  buildHireCapabilitySnapshot,
  normalizeHireRoles
};

export const getCandidateVisibilityScope = async (
  tenantId: string,
  ctx: HireContext
): Promise<string[] | null> => {
  if (ctx.scope !== 'tenant' || ctx.role === 'tenant_admin') {
    return null;
  }

  const currentMembershipId = ctx.membershipId;

  const employee = await prisma.employee.findUnique({
    where: { membershipId: currentMembershipId },
    select: {
      id: true,
      managerEmployeeId: true,
      directReports: {
        select: {
          membershipId: true
        }
      }
    }
  });

  if (!employee) {
    return [currentMembershipId];
  }

  const allowedIds = new Set<string>();
  allowedIds.add(currentMembershipId);

  if (employee.directReports && employee.directReports.length > 0) {
    for (const report of employee.directReports) {
      if (report.membershipId) {
        allowedIds.add(report.membershipId);
      }
    }
  }

  if (employee.managerEmployeeId) {
    const teammates = await prisma.employee.findMany({
      where: {
        tenantId,
        managerEmployeeId: employee.managerEmployeeId,
        membershipId: { not: null }
      },
      select: {
        membershipId: true
      }
    });

    for (const teammate of teammates) {
      if (teammate.membershipId) {
        allowedIds.add(teammate.membershipId);
      }
    }
  }

  return Array.from(allowedIds);
};
