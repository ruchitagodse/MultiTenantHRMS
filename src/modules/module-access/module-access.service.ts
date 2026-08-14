import {
  AttendanceDeviceAction,
  MembershipRole,
  MembershipStatus,
  ModuleRoleAssignmentStatus
} from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type ModuleAccessContext = TenantScopedSession | PlatformAdminSession;

type ModuleRoleDefinition = {
  key: string;
  label: string;
  description: string;
};

type ModuleDefinition = {
  key: string;
  label: string;
  description: string;
  roles: ModuleRoleDefinition[];
};

const MODULE_ROLE_REGISTRY = [
  {
    key: 'hire',
    label: 'Hire',
    description: 'Recruitment, onboarding, contracts, and hire finance operations.',
    roles: [
      {
        key: 'recruiter',
        label: 'Recruiter',
        description: 'Source candidates, screen, schedule interviews, and record outcomes.'
      },
      {
        key: 'ta_lead',
        label: 'TA Lead',
        description: 'Manage recruiter work across the team and reassign ownership.'
      },
      {
        key: 'hiring_manager',
        label: 'Hiring Manager',
        description: 'Raise internal requirements, interview, and recommend selections.'
      },
      {
        key: 'account_manager',
        label: 'Account Manager',
        description: 'Manage client requirements, SPOCs, submissions, and conversions.'
      },
      {
        key: 'hr_manager',
        label: 'HR Manager',
        description: 'Manage approvals, onboarding oversight, documents, and offboarding.'
      },
      {
        key: 'finance',
        label: 'Finance',
        description: 'Manage fee events, invoices, payments, and credit notes.'
      },
      {
        key: 'hire_admin',
        label: 'Hire Admin',
        description: 'Manage hire masters, templates, and configuration.'
      },
      {
        key: 'management',
        label: 'Management',
        description: 'View dashboards and reports, with approval participation where configured.'
      }
    ]
  }
] as const satisfies ModuleDefinition[];

const moduleRoleUpdateSchema = z.object({
  tenantId: z.string().min(1),
  membershipId: z.string().min(1),
  moduleKey: z.string().trim().min(1),
  roleKeys: z.array(z.string().trim().min(1)).default([])
});

const membershipRolesSchema = z.object({
  tenantId: z.string().min(1),
  membershipId: z.string().min(1)
});

const moduleKeySchema = z.string().trim().min(1);

const ensureTenantScope = (tenantId: string, ctx: ModuleAccessContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Module role assignment');
  }
};

const ensureModuleRoleAdmin = (ctx: ModuleAccessContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for module access management');
  }
};

const ensureCanReadMembershipRoles = (membershipId: string, ctx: ModuleAccessContext) => {
  if (ctx.scope === 'platform' || ctx.role === 'tenant_admin' || ctx.membershipId === membershipId) {
    return;
  }

  throw new ForbiddenError('Module access can only be viewed by tenant admins or the assigned member');
};

const getModuleDefinition = (moduleKey: string) => {
  const moduleDefinition = MODULE_ROLE_REGISTRY.find((item) => item.key === moduleKey);

  if (!moduleDefinition) {
    throw new ValidationError(`Unknown module: ${moduleKey}`);
  }

  return moduleDefinition;
};

const assertRoleKeysBelongToModule = (moduleKey: string, roleKeys: string[]) => {
  const moduleDefinition = getModuleDefinition(moduleKey);
  const allowedRoleKeys = new Set<string>(moduleDefinition.roles.map((role) => role.key));
  const invalidRoleKey = roleKeys.find((roleKey) => !allowedRoleKeys.has(roleKey));

  if (invalidRoleKey) {
    throw new ValidationError(`Unknown role for ${moduleDefinition.label}: ${invalidRoleKey}`);
  }
};

const uniqueRoleKeys = (roleKeys: string[]) => [...new Set(roleKeys.map((roleKey) => roleKey.trim()))];

const formatAssignment = (assignment: {
  id: string;
  tenantId: string;
  membershipId: string;
  moduleKey: string;
  roleKey: string;
  status: ModuleRoleAssignmentStatus;
  assignedByMembershipId: string | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: assignment.id,
  tenantId: assignment.tenantId,
  membershipId: assignment.membershipId,
  moduleKey: assignment.moduleKey,
  roleKey: assignment.roleKey,
  status: assignment.status,
  assignedByMembershipId: assignment.assignedByMembershipId,
  revokedAt: assignment.revokedAt,
  createdAt: assignment.createdAt,
  updatedAt: assignment.updatedAt
});

const formatMembershipWithRoles = (membership: {
  id: string;
  tenantId: string;
  userId: string;
  role: MembershipRole;
  status: MembershipStatus;
  desktopOnlyAttendanceActions: AttendanceDeviceAction[];
  createdAt: Date;
  updatedAt: Date;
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
  moduleRoleAssignments: Array<{
    id: string;
    tenantId: string;
    membershipId: string;
    moduleKey: string;
    roleKey: string;
    status: ModuleRoleAssignmentStatus;
    assignedByMembershipId: string | null;
    revokedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
}) => ({
  id: membership.id,
  tenantId: membership.tenantId,
  userId: membership.userId,
  role: membership.role,
  status: membership.status,
  desktopOnlyAttendanceActions: membership.desktopOnlyAttendanceActions,
  createdAt: membership.createdAt,
  updatedAt: membership.updatedAt,
  user: membership.user,
  employee: membership.employee,
  moduleRoles: membership.moduleRoleAssignments.map(formatAssignment)
});

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'module-access',
    auditEvent: true,
    message,
    ...payload
  });
};

const getAssignableMembership = async (tenantId: string, membershipId: string) => {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      tenantId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          employmentStatus: true
        }
      }
    }
  });

  if (!membership) {
    throw new NotFoundError('Membership', membershipId);
  }

  if (membership.status !== 'active') {
    throw new ConflictError('Only active memberships can receive module access');
  }

  if (!membership.employee || membership.employee.employmentStatus !== 'active') {
    throw new ConflictError('Module access requires a linked active employee record');
  }

  return membership;
};

export const listModuleRoleRegistry = () => ({
  modules: MODULE_ROLE_REGISTRY.map((moduleDefinition) => ({
    key: moduleDefinition.key,
    label: moduleDefinition.label,
    description: moduleDefinition.description,
    roles: moduleDefinition.roles.map((role) => ({ ...role }))
  }))
});

export const listModuleRolesForMembership = async (
  tenantId: string,
  membershipId: string,
  ctx: ModuleAccessContext
) => {
  const parsedInput = membershipRolesSchema.parse({ tenantId, membershipId });
  ensureTenantScope(parsedInput.tenantId, ctx);
  ensureCanReadMembershipRoles(parsedInput.membershipId, ctx);

  const membership = await prisma.membership.findFirst({
    where: {
      id: parsedInput.membershipId,
      tenantId: parsedInput.tenantId
    },
    select: {
      id: true
    }
  });

  if (!membership) {
    throw new NotFoundError('Membership', parsedInput.membershipId);
  }

  const assignments = await prisma.moduleRoleAssignment.findMany({
    where: {
      tenantId: parsedInput.tenantId,
      membershipId: parsedInput.membershipId,
      status: 'active'
    },
    orderBy: [{ moduleKey: 'asc' }, { roleKey: 'asc' }]
  });

  return {
    moduleRoles: assignments.map(formatAssignment)
  };
};

export const listMembershipsWithModuleRoles = async (
  tenantId: string,
  ctx: ModuleAccessContext
) => {
  ensureModuleRoleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const memberships = await prisma.membership.findMany({
    where: {
      tenantId
    },
    include: {
      user: true,
      employee: {
        select: {
          id: true,
          displayName: true,
          employmentStatus: true
        }
      },
      moduleRoleAssignments: {
        where: {
          status: 'active'
        },
        orderBy: [{ moduleKey: 'asc' }, { roleKey: 'asc' }]
      }
    },
    orderBy: [{ status: 'asc' }, { role: 'asc' }, { user: { displayName: 'asc' } }]
  });

  return {
    memberships: memberships.map(formatMembershipWithRoles)
  };
};

export const setMembershipModuleRoles = async (
  input: z.input<typeof moduleRoleUpdateSchema>,
  ctx: ModuleAccessContext
) => {
  ensureModuleRoleAdmin(ctx);

  const parsedInput = moduleRoleUpdateSchema.parse({
    ...input,
    moduleKey: input.moduleKey.trim(),
    roleKeys: uniqueRoleKeys(input.roleKeys ?? [])
  });
  ensureTenantScope(parsedInput.tenantId, ctx);
  assertRoleKeysBelongToModule(parsedInput.moduleKey, parsedInput.roleKeys);
  await getAssignableMembership(parsedInput.tenantId, parsedInput.membershipId);

  const now = new Date();
  const actorMembershipId = ctx.scope === 'tenant' ? ctx.membershipId : null;

  const assignments = await prisma.$transaction(async (tx) => {
    if (parsedInput.roleKeys.length === 0) {
      await tx.moduleRoleAssignment.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          membershipId: parsedInput.membershipId,
          moduleKey: parsedInput.moduleKey,
          status: 'active'
        },
        data: {
          status: 'revoked',
          revokedAt: now
        }
      });
    } else {
      await tx.moduleRoleAssignment.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          membershipId: parsedInput.membershipId,
          moduleKey: parsedInput.moduleKey,
          status: 'active',
          roleKey: {
            notIn: parsedInput.roleKeys
          }
        },
        data: {
          status: 'revoked',
          revokedAt: now
        }
      });
    }

    await Promise.all(
      parsedInput.roleKeys.map((roleKey) =>
        tx.moduleRoleAssignment.upsert({
          where: {
            tenantId_membershipId_moduleKey_roleKey: {
              tenantId: parsedInput.tenantId,
              membershipId: parsedInput.membershipId,
              moduleKey: parsedInput.moduleKey,
              roleKey
            }
          },
          update: {
            status: 'active',
            assignedByMembershipId: actorMembershipId,
            revokedAt: null
          },
          create: {
            tenantId: parsedInput.tenantId,
            membershipId: parsedInput.membershipId,
            moduleKey: parsedInput.moduleKey,
            roleKey,
            status: 'active',
            assignedByMembershipId: actorMembershipId
          }
        })
      )
    );

    return tx.moduleRoleAssignment.findMany({
      where: {
        tenantId: parsedInput.tenantId,
        membershipId: parsedInput.membershipId,
        moduleKey: parsedInput.moduleKey,
        status: 'active'
      },
      orderBy: {
        roleKey: 'asc'
      }
    });
  });

  logAuditEvent('Module roles updated', {
    actorUserId: ctx.userId,
    actorMembershipId,
    tenantId: parsedInput.tenantId,
    membershipId: parsedInput.membershipId,
    moduleKey: parsedInput.moduleKey,
    roleKeys: parsedInput.roleKeys
  });

  return {
    moduleRoles: assignments.map(formatAssignment)
  };
};

export const resolveModuleCapabilities = async (
  ctx: ModuleAccessContext,
  moduleKeyInput: string
) => {
  const moduleKey = moduleKeySchema.parse(moduleKeyInput);
  getModuleDefinition(moduleKey);

  if (ctx.scope !== 'tenant') {
    return {
      moduleKey,
      roles: [] as string[],
      canAccess: false
    };
  }

  const assignments = await prisma.moduleRoleAssignment.findMany({
    where: {
      tenantId: ctx.tenantId,
      membershipId: ctx.membershipId,
      moduleKey,
      status: 'active'
    },
    select: {
      roleKey: true
    },
    orderBy: {
      roleKey: 'asc'
    }
  });

  const roles = assignments.map((assignment) => assignment.roleKey);

  return {
    moduleKey,
    roles,
    canAccess: roles.length > 0
  };
};

export const hasModuleRole = async (
  ctx: ModuleAccessContext,
  moduleKey: string,
  roleKey: string
) => {
  const capabilities = await resolveModuleCapabilities(ctx, moduleKey);
  return capabilities.roles.includes(roleKey);
};

export const hasAnyModuleRole = async (
  ctx: ModuleAccessContext,
  moduleKey: string,
  roleKeys: string[]
) => {
  const capabilities = await resolveModuleCapabilities(ctx, moduleKey);
  return roleKeys.some((roleKey) => capabilities.roles.includes(roleKey));
};

export const moduleAccessUtils = {
  getModuleDefinition,
  assertRoleKeysBelongToModule,
  uniqueRoleKeys
};
