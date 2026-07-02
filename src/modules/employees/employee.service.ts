import { EmploymentStatus, EmploymentType } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import {
  disableMembership,
  provisionTenantAccess
} from '@/modules/memberships-users';

type EmployeeContext = TenantScopedSession | PlatformAdminSession;

const employmentStatusSchema = z.enum([
  'active',
  'inactive',
  'resigned',
  'terminated',
  'absconding'
]);
const employmentTypeSchema = z.enum([
  'full_time',
  'part_time',
  'temporary',
  'contractual',
  'inter'
]);
const employeeNamePrefixSchema = z.enum(['mr', 'ms', 'mrs', 'mx', 'dr', 'prof', 'master', 'miss']);

const createEmployeeSchema = z.object({
  tenantId: z.string().min(1),
  departmentId: z.string().min(1).optional().nullable(),
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code must be at least 2 characters')
    .max(32, 'Employee code must be 32 characters or fewer')
    .optional()
    .nullable(),
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(120, 'Display name must be 120 characters or fewer'),
  namePrefix: employeeNamePrefixSchema.optional().nullable(),
  email: z.string().email(),
  designation: z
    .string()
    .trim()
    .min(2, 'Designation must be at least 2 characters')
    .max(120, 'Designation must be 120 characters or fewer')
    .optional()
    .nullable(),
  employmentStatus: employmentStatusSchema.default('active'),
  employmentType: employmentTypeSchema.default('full_time'),
  loginAccessEnabled: z.boolean().default(false),
  loginEmail: z.string().email().optional().nullable(),
  loginRole: z.enum(['tenant_admin', 'employee']).optional(),
  loginPassword: z
    .string()
    .min(8, 'Temporary password must be at least 8 characters')
    .optional()
});

const updateEmployeeSchema = z.object({
  employeeId: z.string().min(1),
  tenantId: z.string().min(1),
  departmentId: z.string().min(1).optional().nullable(),
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code must be at least 2 characters')
    .max(32, 'Employee code must be 32 characters or fewer')
    .optional()
    .nullable(),
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(120, 'Display name must be 120 characters or fewer')
    .optional(),
  namePrefix: employeeNamePrefixSchema.optional().nullable(),
  email: z.string().email().optional(),
  designation: z
    .string()
    .trim()
    .min(2, 'Designation must be at least 2 characters')
    .max(120, 'Designation must be 120 characters or fewer')
    .optional()
    .nullable(),
  employmentStatus: employmentStatusSchema.optional(),
  employmentType: employmentTypeSchema.optional(),
  loginAccessEnabled: z.boolean().optional(),
  loginEmail: z.string().email().optional().nullable(),
  loginRole: z.enum(['tenant_admin', 'employee']).optional(),
  loginPassword: z
    .string()
    .min(8, 'Temporary password must be at least 8 characters')
    .optional()
});

const ensureTenantScope = (tenantId: string, ctx: EmployeeContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Employee');
  }
};

const ensureTenantAdmin = (ctx: EmployeeContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for employee management');
  }
};

const normalizeEmail = (value: string) => value.trim().toLowerCase();

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeEmployeeCode = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toUpperCase() : null;
};

const formatEmployee = (
  employee: {
    id: string;
    tenantId: string;
    membershipId: string | null;
    departmentId: string | null;
  employeeCode: string | null;
  displayName: string;
  email: string;
  designation: string | null;
  namePrefix: z.infer<typeof employeeNamePrefixSchema> | null;
  employmentStatus: EmploymentStatus;
  employmentType: EmploymentType;
    createdAt: Date;
    updatedAt: Date;
    membership?: {
      id: string;
      role: string;
      status: string;
      user: {
        email: string;
        displayName: string;
      };
    } | null;
    department?: {
      id: string;
      name: string;
      code: string | null;
      status: string;
    } | null;
  }
) => ({
  id: employee.id,
  tenantId: employee.tenantId,
  membershipId: employee.membershipId,
  departmentId: employee.departmentId,
  employeeCode: employee.employeeCode,
  displayName: employee.displayName,
  email: employee.email,
  designation: employee.designation,
  namePrefix: employee.namePrefix,
  employmentStatus: employee.employmentStatus,
  employmentType: employee.employmentType,
  createdAt: employee.createdAt,
  updatedAt: employee.updatedAt,
  membership: employee.membership
    ? {
        id: employee.membership.id,
        role: employee.membership.role,
        status: employee.membership.status,
        user: employee.membership.user
      }
    : null,
  department: employee.department
    ? {
        id: employee.department.id,
        name: employee.department.name,
        code: employee.department.code,
        status: employee.department.status
      }
    : null
});

const logAuditEvent = (
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'employees',
    auditEvent: true,
    message,
    ...payload
  });
};

const resolveDepartment = async (
  departmentId: string | null | undefined,
  tenantId: string
) => {
  if (!departmentId) {
    return null;
  }

  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      tenantId
    }
  });

  if (!department) {
    throw new NotFoundError('Department', departmentId);
  }

  if (department.status !== 'active') {
    throw new ConflictError('Only active departments can be assigned to employees');
  }

  return department;
};

const assertEmployeeUniqueness = async ({
  tenantId,
  email,
  employeeCode,
  employeeId
}: {
  tenantId: string;
  email: string;
  employeeCode: string | null;
  employeeId?: string;
}) => {
  const duplicateEmployee = await prisma.employee.findFirst({
    where: {
      tenantId,
      id: employeeId
        ? {
            not: employeeId
          }
        : undefined,
      OR: [
        { email: { equals: email, mode: 'insensitive' } },
        ...(employeeCode
          ? [{ employeeCode: { equals: employeeCode, mode: 'insensitive' as const } }]
          : [])
      ]
    }
  });

  if (!duplicateEmployee) {
    return;
  }

  if (duplicateEmployee.email.toLowerCase() === email.toLowerCase()) {
    throw new ConflictError('Employee email already exists for this tenant');
  }

  throw new ConflictError('Employee code already exists for this tenant');
};

export const listEmployees = async (
  tenantId: string,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const employees = await prisma.employee.findMany({
    where: {
      tenantId
    },
    include: {
      membership: {
        include: {
          user: true
        }
      },
      department: true
    },
    orderBy: [{ employmentStatus: 'asc' }, { displayName: 'asc' }]
  });

  return employees.map(formatEmployee);
};

export const getEmployeeById = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    include: {
      membership: {
        include: {
          user: true
        }
      },
      department: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return formatEmployee(employee);
};

export const createEmployee = async (
  input: z.input<typeof createEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createEmployeeSchema.parse(input);
  const normalizedEmail = normalizeEmail(parsedInput.email);
  const normalizedEmployeeCode = normalizeEmployeeCode(parsedInput.employeeCode);
  const normalizedDesignation = normalizeValue(parsedInput.designation);

  const department = await resolveDepartment(
    parsedInput.departmentId,
    parsedInput.tenantId
  );

  await assertEmployeeUniqueness({
    tenantId: parsedInput.tenantId,
    email: normalizedEmail,
    employeeCode: normalizedEmployeeCode
  });

  const provisionalEmployee = await prisma.employee.create({
    data: {
      tenantId: parsedInput.tenantId,
      departmentId: department?.id ?? null,
      employeeCode: normalizedEmployeeCode,
      namePrefix: parsedInput.namePrefix ?? null,
      displayName: parsedInput.displayName.trim(),
      email: normalizedEmail,
      designation: normalizedDesignation,
      employmentStatus: parsedInput.employmentStatus,
      employmentType: parsedInput.employmentType
    },
    include: {
      membership: {
        include: {
          user: true
        }
      },
      department: true
    }
  });

  const loginEmail = normalizeEmail(
    parsedInput.loginEmail ?? parsedInput.email
  );
  const shouldProvisionLogin =
    parsedInput.loginAccessEnabled && Boolean(loginEmail);

  const employee = shouldProvisionLogin
    ? await (async () => {
        const membership = await provisionTenantAccess(
          {
            tenantId: parsedInput.tenantId,
            email: loginEmail,
            displayName: parsedInput.displayName.trim(),
            role: parsedInput.loginRole ?? 'employee',
            password: parsedInput.loginPassword
          },
          ctx
        );

        if (!membership) {
          return provisionalEmployee;
        }

        return prisma.employee.update({
          where: {
            id: provisionalEmployee.id
          },
          data: {
            membershipId: membership.id
          },
          include: {
            membership: {
              include: {
                user: true
              }
            },
            department: true
          }
        });
      })()
    : provisionalEmployee;

  logAuditEvent('Employee created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeId: employee.id
  });

  return formatEmployee(employee);
};

export const updateEmployee = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await prisma.employee.findFirst({
    where: {
      id: parsedInput.employeeId,
      tenantId: parsedInput.tenantId
    },
    include: {
      membership: {
        include: {
          user: true
        }
      }
    }
  });

  if (!existingEmployee) {
    throw new NotFoundError('Employee', parsedInput.employeeId);
  }

  const nextEmail = parsedInput.email
    ? normalizeEmail(parsedInput.email)
    : existingEmployee.email;
  const nextEmployeeCode =
    parsedInput.employeeCode === undefined
      ? existingEmployee.employeeCode
      : normalizeEmployeeCode(parsedInput.employeeCode);
  const nextDesignation =
    parsedInput.designation === undefined
      ? existingEmployee.designation
      : normalizeValue(parsedInput.designation);

  const department = await (
    parsedInput.departmentId === undefined
      ? existingEmployee.departmentId
        ? resolveDepartment(existingEmployee.departmentId, parsedInput.tenantId)
        : Promise.resolve(null)
      : resolveDepartment(parsedInput.departmentId, parsedInput.tenantId)
  );

  await assertEmployeeUniqueness({
    tenantId: parsedInput.tenantId,
    email: nextEmail,
    employeeCode: nextEmployeeCode,
    employeeId: existingEmployee.id
  });

  let nextMembershipId = existingEmployee.membershipId;
  const loginEmail = normalizeEmail(parsedInput.loginEmail ?? nextEmail);
  const loginAccessEnabled =
    parsedInput.loginAccessEnabled ??
    Boolean(existingEmployee.membershipId);

  if (loginAccessEnabled) {
        const membership = await provisionTenantAccess(
          {
            tenantId: parsedInput.tenantId,
            email: loginEmail,
            displayName:
              parsedInput.displayName?.trim() ?? existingEmployee.displayName,
            role:
              parsedInput.loginRole ??
              (existingEmployee.membership?.role === 'tenant_admin'
                ? 'tenant_admin'
                : 'employee'),
            password: parsedInput.loginPassword
          },
          ctx
    );

    nextMembershipId = membership?.id ?? existingEmployee.membershipId;
  } else if (existingEmployee.membershipId) {
    await disableMembership(existingEmployee.membershipId, parsedInput.tenantId, ctx);
  }

  const employee = await prisma.employee.update({
    where: {
      id: existingEmployee.id
    },
    data: {
      membershipId: nextMembershipId,
      departmentId: department?.id ?? null,
      employeeCode: nextEmployeeCode,
      namePrefix:
        parsedInput.namePrefix === undefined ? existingEmployee.namePrefix : parsedInput.namePrefix,
      displayName: parsedInput.displayName?.trim() ?? existingEmployee.displayName,
      email: nextEmail,
      designation: nextDesignation,
      employmentType:
        parsedInput.employmentType ?? existingEmployee.employmentType,
      employmentStatus:
        parsedInput.employmentStatus ?? existingEmployee.employmentStatus
    },
    include: {
      membership: {
        include: {
          user: true
        }
      },
      department: true
    }
  });

  logAuditEvent('Employee updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeId: employee.id
  });

  return formatEmployee(employee);
};

export const assignDepartment = async (
  employeeId: string,
  departmentId: string,
  tenantId: string,
  ctx: EmployeeContext
) =>
  updateEmployee(
    {
      employeeId,
      tenantId,
      departmentId
    },
    ctx
  );

export const changeEmploymentStatus = async (
  employeeId: string,
  status: z.infer<typeof employmentStatusSchema>,
  tenantId: string,
  ctx: EmployeeContext
) =>
  updateEmployee(
    {
      employeeId,
      tenantId,
      employmentStatus: status
    },
    ctx
  );

export const employeeUtils = {
  normalizeEmail,
  normalizeEmployeeCode,
  normalizeValue
};

