import {
  AttendanceDeviceAction,
  MembershipRole,
  MembershipStatus
} from '@prisma/client';
import { z } from 'zod';
import { getFirebaseAdminAuth } from '@/modules/auth-session/firebase-admin';
import type {
  PlatformAdminSession,
  TenantScopedSession,
  VerifiedIdentity
} from '@/modules/auth-session/types';
import { writeMembershipAccessState } from '@/modules/auth-session/session-access-state';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { writeAuditEvent } from '@/shared/audit/audit-writer';

type MembershipContext = TenantScopedSession | PlatformAdminSession;

const createMembershipSchema = z.object({
  tenantId: z.string().min(1),
  email: z.string().email(),
  role: z.enum(['tenant_admin', 'employee'])
});

const updateMembershipRoleSchema = z.object({
  membershipId: z.string().min(1),
  tenantId: z.string().min(1),
  role: z.enum(['tenant_admin', 'employee'])
});

const updateMembershipDeviceAccessSchema = z.object({
  membershipId: z.string().min(1),
  tenantId: z.string().min(1),
  desktopOnlyAttendanceActions: z
    .array(z.nativeEnum(AttendanceDeviceAction))
    .max(4)
    .transform((actions) => Array.from(new Set(actions)))
});

const provisionTenantAccessSchema = z.object({
  tenantId: z.string().min(1),
  email: z.string().email(),
  displayName: z.string().trim().min(2).max(120),
  role: z.enum(['tenant_admin', 'employee']),
  employeeId: z.string().min(1).optional(),
  allowPasswordLogin: z.boolean().default(false),
  password: z
    .string()
    .min(8, 'Temporary password must be at least 8 characters')
    .optional()
});

const getUserByFirebaseUid = async (firebaseUid: string) =>
  prisma.user.findUnique({
    where: {
      firebaseUid
    }
  });

const findOrCreateUserFromIdentity = async (identity: VerifiedIdentity) => {
  const userByFirebaseUid = await prisma.user.findUnique({
    where: {
      firebaseUid: identity.firebaseUid
    }
  });

  if (userByFirebaseUid) {
    if (
      userByFirebaseUid.email !== identity.email ||
      userByFirebaseUid.displayName !== identity.displayName
    ) {
      return prisma.user.update({
        where: {
          id: userByFirebaseUid.id
        },
        data: {
          email: identity.email,
          displayName: identity.displayName
        }
      });
    }

    return userByFirebaseUid;
  }

  const userByEmail = await prisma.user.findFirst({
    where: {
      email: {
        equals: identity.email,
        mode: 'insensitive'
      }
    },
    select: {
      id: true,
      firebaseUid: true
    }
  });

  if (userByEmail && userByEmail.firebaseUid !== identity.firebaseUid) {
    // Admin-driven access provisioning should reconcile stale UID mapping for the same email.
    return prisma.user.update({
      where: {
        id: userByEmail.id
      },
      data: {
        firebaseUid: identity.firebaseUid,
        email: identity.email,
        displayName: identity.displayName
      }
    });
  }

  return prisma.user.create({
    data: {
      firebaseUid: identity.firebaseUid,
      email: identity.email,
      displayName: identity.displayName
    }
  });
};

const ensureTenantScope = (tenantId: string, ctx: MembershipContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Membership');
  }
};

const ensureTenantAdmin = (ctx: MembershipContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for user access management');
  }
};

const normalizeEmail = (value: string) => value.trim().toLowerCase();

const employeeAccessLinkMessage =
  'Employee access requires a linked HR employee record. Create the employee first or grant access from the employee workspace.';

const logAuditEvent = (
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'memberships-users',
    auditEvent: true,
    message,
    ...payload
  });
};

const resolveFirebaseIdentityByEmail = async (
  email: string
): Promise<VerifiedIdentity> => {
  try {
    const firebaseUser = await getFirebaseAdminAuth().getUserByEmail(email);

    return {
      firebaseUid: firebaseUser.uid,
      email: firebaseUser.email ?? email,
      displayName:
        firebaseUser.displayName ??
        firebaseUser.email?.split('@')[0] ??
        'Unknown user',
      provider: 'unknown'
    };
  } catch (error) {
    throw new ValidationError('The email must exist in Firebase Authentication before access can be granted', {
      cause: error instanceof Error ? error.message : 'unknown'
    });
  }
};

const formatMembership = (
  membership: {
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
    employee?: {
      id: string;
      displayName: string;
      employmentStatus: string;
    } | null;
  }
) => ({
  id: membership.id,
  tenantId: membership.tenantId,
  userId: membership.userId,
  role: membership.role,
  status: membership.status,
  desktopOnlyAttendanceActions: membership.desktopOnlyAttendanceActions,
  createdAt: membership.createdAt,
  updatedAt: membership.updatedAt,
  user: {
    id: membership.user.id,
    firebaseUid: membership.user.firebaseUid,
    email: membership.user.email,
    displayName: membership.user.displayName
  },
  employee: membership.employee
    ? {
        id: membership.employee.id,
        displayName: membership.employee.displayName,
        employmentStatus: membership.employee.employmentStatus
      }
    : null
});

const getOrCreateFirebaseIdentity = async ({
  email,
  displayName,
  password
}: {
  email: string;
  displayName: string;
  password?: string;
}): Promise<VerifiedIdentity> => {
  const auth = getFirebaseAdminAuth();

  try {
    const firebaseUser = await auth.getUserByEmail(email);

    if (firebaseUser.disabled) {
      await auth.updateUser(firebaseUser.uid, {
        disabled: false,
        displayName
      });
    } else if (firebaseUser.displayName !== displayName) {
      await auth.updateUser(firebaseUser.uid, {
        displayName
      });
    }

    if (password) {
      await auth.updateUser(firebaseUser.uid, {
        password
      });
    }

    return {
      firebaseUid: firebaseUser.uid,
      email: firebaseUser.email ?? email,
      displayName,
      provider: 'password'
    };
  } catch {
    if (!password) {
      throw new ValidationError(
        'Temporary password is required when creating login access for a new Firebase user'
      );
    }

    const firebaseUser = await auth.createUser({
      email,
      password,
      displayName,
      disabled: false
    });

    return {
      firebaseUid: firebaseUser.uid,
      email: firebaseUser.email ?? email,
      displayName: firebaseUser.displayName ?? displayName,
      provider: 'password'
    };
  }
};

const findUserByEmail = async (email: string) =>
  prisma.user.findUnique({
    where: {
      email
    }
  });

const findCurrentMembershipByUserInTenant = async (
  userId: string,
  tenantId: string
) =>
  prisma.membership.findFirst({
    where: {
      tenantId,
      userId,
      archivedAt: null
    },
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }]
  });

const resolveEmployeeForAccessRole = async ({
  tenantId,
  role,
  email,
  employeeId
}: {
  tenantId: string;
  role: 'tenant_admin' | 'employee';
  email: string;
  employeeId?: string;
}) => {
  if (role !== 'employee') {
    return null;
  }

  const employee = employeeId
    ? await prisma.employee.findFirst({
        where: {
          id: employeeId,
          tenantId,
          archivedAt: null
        },
        select: {
          id: true,
          membershipId: true,
          employmentStatus: true
        }
      })
    : await prisma.employee.findFirst({
        where: {
          tenantId,
          archivedAt: null,
          email: {
            equals: email,
            mode: 'insensitive'
          }
        },
        select: {
          id: true,
          membershipId: true,
          employmentStatus: true
        }
      });

  if (!employee) {
    throw new ValidationError(employeeAccessLinkMessage);
  }

  if (employee.employmentStatus === 'terminated') {
    throw new ConflictError('Terminated employees cannot be granted employee access');
  }

  return employee;
};

const linkEmployeeMembership = async ({
  employee,
  membershipId
}: {
  employee: {
    id: string;
    membershipId: string | null;
  };
  membershipId: string;
}) => {
  if (employee.membershipId && employee.membershipId !== membershipId) {
    throw new ConflictError('Employee is already linked to another tenant login');
  }

  if (employee.membershipId === membershipId) {
    return;
  }

  await prisma.employee.update({
    where: {
      id: employee.id
    },
    data: {
      membershipId
    }
  });
};

export const getMembershipForUserInTenant = async (
  userId: string,
  tenantId: string
) => findCurrentMembershipByUserInTenant(userId, tenantId);

export const listMemberships = async (
  tenantId: string,
  ctx: MembershipContext,
  options: {
    search?: string;
    status?: MembershipStatus | 'all';
    page?: number;
    pageSize?: number;
  } = {}
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
  const search = options.search?.trim();
  const status = options.status ?? 'all';
  const archivedFilter = status === 'archived'
    ? { not: null }
    : { equals: null };
  const where = {
    tenantId,
    archivedAt: archivedFilter,
    ...(status !== 'all' && status !== 'archived' ? { status } : {}),
    ...(search ? {
      OR: [
        { user: { displayName: { contains: search, mode: 'insensitive' as const } } },
        { user: { email: { contains: search, mode: 'insensitive' as const } } },
        { employee: { displayName: { contains: search, mode: 'insensitive' as const } } }
      ]
    } : {})
  };

  const [total, memberships] = await Promise.all([
    prisma.membership.count({ where }),
    prisma.membership.findMany({
    where,
    include: {
      user: true,
      employee: true
    },
    skip: (page - 1) * pageSize,
    take: pageSize,
    orderBy: [{ status: 'asc' }, { role: 'asc' }, { user: { displayName: 'asc' } }]
    })
  ]);

  return {
    memberships: memberships.map(formatMembership),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    }
  };
};

export const listEmployeeAccess = async (
  tenantId: string,
  ctx: MembershipContext,
  options: { search?: string; status?: MembershipStatus | 'all' | 'no_access'; role?: 'all' | 'employee' | 'tenant_admin'; page?: number; pageSize?: number } = {}
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
  const search = options.search?.trim();
  const status = options.status ?? 'all';
  const role = options.role ?? 'all';

  if (status !== 'no_access' && (role === 'all' || role === 'employee')) {
    const membershipWhere = {
      tenantId,
      ...(status === 'archived' ? { archivedAt: { not: null } } : { archivedAt: null }),
      ...(status !== 'all' && status !== 'archived' ? { status } : {}),
      ...(role !== 'all' ? { role: 'employee' as const } : {}),
      ...(search ? {
        OR: [
          { user: { displayName: { contains: search, mode: 'insensitive' as const } } },
          { user: { email: { contains: search, mode: 'insensitive' as const } } },
          { employee: { displayName: { contains: search, mode: 'insensitive' as const } } },
          { employee: { email: { contains: search, mode: 'insensitive' as const } } }
        ]
      } : {})
    };
    const [total, memberships, allMemberships, allEmployees] = await Promise.all([
      prisma.membership.count({ where: membershipWhere }),
      prisma.membership.findMany({
        where: membershipWhere,
        include: { user: true, employee: true },
        orderBy: [{ status: 'asc' }, { user: { displayName: 'asc' } }],
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.membership.findMany({ where: { tenantId, archivedAt: null }, select: { status: true, role: true } }),
      prisma.employee.findMany({ where: { tenantId, archivedAt: null }, select: { membershipId: true } })
    ]);
    const summary = allMemberships.reduce((counts, membership) => {
      if (membership.status === 'active') counts.activeAccess += 1;
      else if (membership.status === 'invited') counts.invited += 1;
      else if (membership.status === 'disabled') counts.disabled += 1;
      if (membership.role === 'tenant_admin') counts.tenantAdmins += 1;
      return counts;
    }, { activeAccess: 0, tenantAdmins: 0, invited: 0, disabled: 0 });
    return {
      rows: memberships.map((membership) => ({
        employee: {
          id: membership.employee?.id ?? `membership-${membership.id}`,
          displayName: membership.employee?.displayName ?? membership.user.displayName,
          email: membership.user.email,
          employmentStatus: membership.employee?.employmentStatus ?? 'not linked'
        },
        membership: formatMembership(membership)
      })),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      summary: {
        totalUsers: allMemberships.length,
        activeAccess: summary.activeAccess,
        tenantAdmins: summary.tenantAdmins,
        noAccess: allEmployees.filter((employee) => !employee.membershipId).length,
        invited: summary.invited,
        disabled: summary.disabled
      }
    };
  }

  if (role === 'tenant_admin') {
    const membershipWhere = {
      tenantId,
      archivedAt: null,
      role: 'tenant_admin' as const,
      ...(status !== 'all' && status !== 'no_access' && status !== 'archived' ? { status } : {}),
      ...(search ? {
        OR: [
          { user: { displayName: { contains: search, mode: 'insensitive' as const } } },
          { user: { email: { contains: search, mode: 'insensitive' as const } } }
        ]
      } : {})
    };
    const [total, tenantAdmins] = await Promise.all([
      prisma.membership.count({ where: membershipWhere }),
      prisma.membership.findMany({
        where: membershipWhere,
        include: { user: true, employee: true },
        orderBy: { user: { displayName: 'asc' } },
        skip: (page - 1) * pageSize,
        take: pageSize
      })
    ]);
    const [allMemberships, allEmployees] = await Promise.all([
      prisma.membership.findMany({ where: { tenantId, archivedAt: null }, select: { status: true, role: true } }),
      prisma.employee.findMany({ where: { tenantId, archivedAt: null }, select: { membershipId: true } })
    ]);
    const summary = allMemberships.reduce((counts, membership) => {
      if (membership.status === 'active') counts.activeAccess += 1;
      else if (membership.status === 'invited') counts.invited += 1;
      else if (membership.status === 'disabled') counts.disabled += 1;
      if (membership.role === 'tenant_admin') counts.tenantAdmins += 1;
      return counts;
    }, { activeAccess: 0, tenantAdmins: 0, invited: 0, disabled: 0 });
    return {
      rows: tenantAdmins.map((membership) => ({
        employee: {
          id: membership.employee?.id ?? `membership-${membership.id}`,
          displayName: membership.employee?.displayName ?? membership.user.displayName,
          email: membership.user.email,
          employmentStatus: membership.employee?.employmentStatus ?? 'not linked'
        },
        membership: formatMembership(membership)
      })),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      summary: {
        totalUsers: allMemberships.length,
        activeAccess: summary.activeAccess,
        tenantAdmins: summary.tenantAdmins,
        noAccess: allEmployees.filter((employee) => !employee.membershipId).length,
        invited: summary.invited,
        disabled: summary.disabled
      }
    };
  }
  const membershipWhere = status === 'no_access'
    ? { is: null }
    : {
        is: {
          ...(role !== 'all' ? { role } : {}),
          ...(status === 'archived' ? { archivedAt: { not: null } } : { archivedAt: null }),
          ...(status !== 'all' && status !== 'archived' ? { status } : {})
        }
      };
  const where = {
    tenantId,
    archivedAt: null,
    ...(search ? {
      OR: [
        { displayName: { contains: search, mode: 'insensitive' as const } },
        { email: { contains: search, mode: 'insensitive' as const } },
        { membership: { is: { user: { displayName: { contains: search, mode: 'insensitive' as const } } } } },
        { membership: { is: { user: { email: { contains: search, mode: 'insensitive' as const } } } } }
      ]
    } : {}),
    ...((status !== 'all' || role !== 'all') ? { membership: membershipWhere } : {})
  };
  const overallWhere = { tenantId, archivedAt: null };
  const [total, employees, overallEmployees, overallMemberships] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.employee.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        email: true,
        employmentStatus: true,
        employeeStatus: true,
        designation: true,
        office: true,
        department: { select: { name: true } },
        officeRecord: { select: { name: true } },
        jobTitleRecord: { select: { title: true } },
        manager: { select: { displayName: true } },
        membership: { include: { user: true, employee: true } }
      },
      orderBy: { displayName: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.employee.findMany({
      where: overallWhere,
      select: { membership: { select: { status: true, role: true, archivedAt: true } } }
    }),
    prisma.membership.findMany({
      where: { tenantId, archivedAt: null },
      select: { status: true, role: true }
    })
  ]);
  const summary = overallMemberships.reduce((counts, membership) => {
    if (membership.status === 'active') counts.activeAccess += 1;
    else if (membership.status === 'invited') counts.invited += 1;
    else if (membership.status === 'disabled') counts.disabled += 1;
    if (membership.role === 'tenant_admin') counts.tenantAdmins += 1;
    return counts;
  }, { activeAccess: 0, tenantAdmins: 0, invited: 0, disabled: 0 });
  const noAccess = overallEmployees.filter((employee) => !employee.membership || employee.membership.archivedAt).length;
  return {
    rows: employees.map((employee) => ({
      employee: {
        id: employee.id,
        displayName: employee.displayName,
        email: employee.email,
        employmentStatus: employee.employmentStatus,
        employeeStatus: employee.employeeStatus,
        jobTitle: employee.jobTitleRecord?.title ?? employee.designation,
        manager: employee.manager?.displayName ?? '—',
        department: employee.department?.name ?? '—',
        office: employee.officeRecord?.name ?? employee.office ?? '—'
      },
      membership: employee.membership ? formatMembership(employee.membership) : null
    })),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    summary: { totalUsers: overallMemberships.length, noAccess, ...summary }
  };
};

export const createMembership = async (
  input: z.input<typeof createMembershipSchema>,
  ctx: MembershipContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = createMembershipSchema.parse({
    ...input,
    email: normalizeEmail(input.email)
  });
  const employee = await resolveEmployeeForAccessRole({
    tenantId: parsedInput.tenantId,
    role: parsedInput.role,
    email: parsedInput.email
  });

  const identity = await resolveFirebaseIdentityByEmail(parsedInput.email);
  const user = await findOrCreateUserFromIdentity(identity);
  const existingMembership = await getMembershipForUserInTenant(
    user.id,
    parsedInput.tenantId
  );

  if (existingMembership?.status === 'active') {
    throw new ConflictError('User already has active access in this tenant');
  }

  const membership = existingMembership
    ? await prisma.membership.update({
        where: {
          id: existingMembership.id
        },
        data: {
          role: parsedInput.role,
          status: 'active',
          archivedAt: null
        },
        include: {
          user: true,
          employee: true
        }
      })
    : await prisma.membership.create({
        data: {
          tenantId: parsedInput.tenantId,
          userId: user.id,
          role: parsedInput.role,
          status: 'active'
        },
        include: {
          user: true,
          employee: true
        }
      });

  if (employee) {
    await linkEmployeeMembership({
      employee,
      membershipId: membership.id
    });
  }

  await writeMembershipAccessState({
    membershipId: membership.id,
    tenantId: membership.tenantId,
    role: membership.role,
    status: membership.status
  });

  logAuditEvent('Membership created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    membershipId: membership.id,
    targetUserId: user.id
  });

  return formatMembership(membership);
};

export const updateMembershipRole = async (
  input: z.input<typeof updateMembershipRoleSchema>,
  ctx: MembershipContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updateMembershipRoleSchema.parse(input);

  const membership = await prisma.membership.findFirst({
    where: {
      id: parsedInput.membershipId,
      tenantId: parsedInput.tenantId,
      archivedAt: null
    },
    include: {
      user: true,
      employee: true
    }
  });

  if (!membership) {
    throw new NotFoundError('Membership', parsedInput.membershipId);
  }

  if (membership.status !== 'active') {
    throw new ConflictError('Only active memberships can be reassigned');
  }

  const employee = await resolveEmployeeForAccessRole({
    tenantId: parsedInput.tenantId,
    role: parsedInput.role,
    email: membership.user.email
  });

  const updatedMembership = await prisma.membership.update({
    where: {
      id: membership.id
    },
    data: {
      role: parsedInput.role
    },
    include: {
      user: true,
      employee: true
    }
  });

  if (employee) {
    await linkEmployeeMembership({
      employee,
      membershipId: updatedMembership.id
    });
  }

  await writeMembershipAccessState({
    membershipId: updatedMembership.id,
    tenantId: updatedMembership.tenantId,
    role: updatedMembership.role,
    status: updatedMembership.status
  });

  logAuditEvent('Membership role changed', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    membershipId: membership.id,
    newRole: parsedInput.role
  });

  return formatMembership(updatedMembership);
};

export const updateMembershipDeviceAccess = async (
  input: z.input<typeof updateMembershipDeviceAccessSchema>,
  ctx: MembershipContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updateMembershipDeviceAccessSchema.parse(input);

  const membership = await prisma.membership.findFirst({
    where: {
      id: parsedInput.membershipId,
      tenantId: parsedInput.tenantId,
      archivedAt: null
    },
    include: {
      user: true,
      employee: true
    }
  });

  if (!membership) {
    throw new NotFoundError('Membership', parsedInput.membershipId);
  }

  if (membership.status !== 'active') {
    throw new ConflictError('Device access can be changed only for active memberships');
  }

  const updatedMembership = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.membership.update({
      where: {
        id: membership.id
      },
      data: {
        desktopOnlyAttendanceActions: parsedInput.desktopOnlyAttendanceActions
      },
      include: {
        user: true,
        employee: true
      }
    });

    await writeAuditEvent(transaction, {
      tenantId: parsedInput.tenantId,
      module: 'memberships-users',
      action: 'attendance_device_policy_updated',
      entityType: 'membership',
      entityId: membership.id,
      summary: 'Attendance device restrictions updated',
      actor: {
        userId: ctx.userId,
        membershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        role: ctx.role
      },
      beforeData: {
        desktopOnlyAttendanceActions: membership.desktopOnlyAttendanceActions
      },
      afterData: {
        desktopOnlyAttendanceActions: updated.desktopOnlyAttendanceActions
      },
      metadata: {
        targetUserId: membership.userId
      }
    });

    return updated;
  });

  await writeMembershipAccessState({
    membershipId: updatedMembership.id,
    tenantId: updatedMembership.tenantId,
    role: updatedMembership.role,
    status: updatedMembership.status,
    desktopOnlyAttendanceActions: updatedMembership.desktopOnlyAttendanceActions
  });

  return formatMembership(updatedMembership);
};

export const disableMembership = async (
  membershipId: string,
  tenantId: string,
  ctx: MembershipContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      tenantId,
      archivedAt: null
    },
    include: {
      user: true,
      employee: true
    }
  });

  if (!membership) {
    throw new NotFoundError('Membership', membershipId);
  }

  if (ctx.scope === 'tenant' && membership.userId === ctx.userId) {
    throw new ConflictError('Tenant admins cannot disable their own membership');
  }

  const disabledMembership = await prisma.membership.update({
    where: {
      id: membership.id
    },
    data: {
      status: 'disabled'
    },
    include: {
      user: true
    }
  });

  await writeMembershipAccessState({
    membershipId: disabledMembership.id,
    tenantId: disabledMembership.tenantId,
    role: disabledMembership.role,
    status: disabledMembership.status
  });

  logAuditEvent('Membership disabled', {
    actorUserId: ctx.userId,
    tenantId,
    membershipId: membership.id,
    targetUserId: membership.userId
  });

  return formatMembership(disabledMembership);
};

export const archiveMembership = async ({
  membershipId,
  tenantId
}: {
  membershipId: string;
  tenantId: string;
}) => {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      tenantId,
      archivedAt: null
    }
  });

  if (!membership) {
    throw new NotFoundError('Membership', membershipId);
  }

  if (membership.status === 'archived') {
    throw new ConflictError('Membership is already archived');
  }

  const archivedMembership = await prisma.membership.update({
    where: {
      id: membership.id
    },
    data: {
      status: 'archived',
      archivedAt: new Date()
    },
    include: {
      user: true,
      employee: true
    }
  });

  await writeMembershipAccessState({
    membershipId: archivedMembership.id,
    tenantId: archivedMembership.tenantId,
    role: archivedMembership.role,
    status: archivedMembership.status
  });

  return formatMembership(archivedMembership);
};

export const membershipUserUtils = {
  normalizeEmail,
  employeeAccessLinkMessage
};

export const provisionTenantAccess = async (
  input: z.input<typeof provisionTenantAccessSchema>,
  ctx: MembershipContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = provisionTenantAccessSchema.parse({
    ...input,
    email: normalizeEmail(input.email)
  });
  const employee = await resolveEmployeeForAccessRole({
    tenantId: parsedInput.tenantId,
    role: parsedInput.role,
    email: parsedInput.email,
    employeeId: parsedInput.employeeId
  });
  const user = parsedInput.allowPasswordLogin
    ? await findOrCreateUserFromIdentity(
        await getOrCreateFirebaseIdentity({
          email: parsedInput.email,
          displayName: parsedInput.displayName.trim(),
          password: parsedInput.password
        })
      )
    : await findUserByEmail(parsedInput.email);

  if (!user) {
    return null;
  }

  if (!parsedInput.allowPasswordLogin && user.displayName !== parsedInput.displayName.trim()) {
    await prisma.user.update({
      where: {
        id: user.id
      },
      data: {
        displayName: parsedInput.displayName.trim()
      }
    });
  }

  const existingMembership = await findCurrentMembershipByUserInTenant(
    user.id,
    parsedInput.tenantId
  );
  const membership = existingMembership
    ? await prisma.membership.update({
        where: {
          id: existingMembership.id
        },
        data: {
          role: parsedInput.role,
          status: 'active',
          archivedAt: null
        },
        include: {
          user: true,
          employee: true
        }
      })
    : await prisma.membership.create({
        data: {
          tenantId: parsedInput.tenantId,
          userId: user.id,
          role: parsedInput.role,
          status: 'active'
        },
        include: {
          user: true,
          employee: true
        }
      });

  if (employee) {
    await linkEmployeeMembership({
      employee,
      membershipId: membership.id
    });
  }

  await writeMembershipAccessState({
    membershipId: membership.id,
    tenantId: membership.tenantId,
    role: membership.role,
    status: membership.status
  });

  logAuditEvent('Tenant access provisioned', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    membershipId: membership.id,
    targetUserId: user.id
  });

  return formatMembership(membership);
};

export {
  findOrCreateUserFromIdentity,
  getUserByFirebaseUid
};
