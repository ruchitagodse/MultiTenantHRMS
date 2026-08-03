import type { Prisma, PrismaClient } from '@prisma/client';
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
import { writeMembershipAccessState } from '@/modules/auth-session/session-access-state';

type EmployeeContext = TenantScopedSession | PlatformAdminSession;
type PrismaTransaction = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

const rejoinSearchSchema = z.object({
  tenantId: z.string().min(1),
  query: z.string().trim().min(2)
});

const confirmEmployeeRejoinSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  firstName: z.string().trim().min(1).optional(),
  lastName: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  employeeCode: z.string().trim().min(1).optional().nullable(),
  joinDate: z.string().trim().optional().nullable(),
  departmentId: z.string().trim().optional().nullable(),
  designation: z.string().trim().optional().nullable(),
  office: z.string().trim().optional().nullable(),
  managerEmployeeId: z.string().trim().optional().nullable(),
  lineManagerName: z.string().trim().optional().nullable(),
  timezone: z.string().trim().optional().nullable(),
  employmentType: z
    .enum(['full_time', 'part_time', 'temporary', 'contractual', 'inter'])
    .optional(),
  rejoinReason: z.string().trim().max(500).optional().nullable()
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
const normalizePersonName = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  if (!trimmed) {
    return null;
  }

  return trimmed
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};
const toNullableDate = (value: string | null | undefined) =>
  value ? new Date(value) : null;
const formatDate = (value: Date | null | undefined) =>
  value ? value.toISOString() : null;

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'employees-rejoin',
    auditEvent: true,
    message,
    ...payload
  });
};

const rejoinEmployeeSelect = {
  id: true,
  tenantId: true,
  membershipId: true,
  departmentId: true,
  officeId: true,
  jobTitleId: true,
  accessRole: true,
  allowPasswordLogin: true,
  allowGoogleLogin: true,
  allowMicrosoftLogin: true,
  namePrefix: true,
  firstName: true,
  lastName: true,
  employeeCode: true,
  displayName: true,
  email: true,
  profilePhotoUrl: true,
  profilePhotoStoragePath: true,
  profilePhotoUpdatedAt: true,
  joiningCompanyName: true,
  designation: true,
  employeeStatus: true,
  employmentStatus: true,
  employmentType: true,
  joinDate: true,
  workMode: true,
  standardWorkingDays: true,
  plannedConfirmationDate: true,
  actualConfirmationDate: true,
  oneYearCompletionDate: true,
  oneYearSalaryRevisionDate: true,
  office: true,
  lineManagerName: true,
  managerEmployeeId: true,
  timezone: true,
  archivedAt: true,
  membership: {
    select: {
      id: true,
      userId: true,
      role: true,
      status: true,
      archivedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          displayName: true
        }
      }
    }
  },
  personalDetails: true,
  healthDetails: true,
  statutoryDetails: true,
  bankDetails: true
} satisfies Prisma.EmployeeSelect;

type RejoinEmployeeRecord = Prisma.EmployeeGetPayload<{
  select: typeof rejoinEmployeeSelect;
}>;

const getEmployeeRejoinRecord = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: rejoinEmployeeSelect
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const assertNoActiveEmployeeConflict = async ({
  tx,
  tenantId,
  previousEmployeeId,
  email,
  employeeCode
}: {
  tx: PrismaTransaction;
  tenantId: string;
  previousEmployeeId: string;
  email: string;
  employeeCode: string | null;
}) => {
  const duplicateEmployee = await tx.employee.findFirst({
    where: {
      tenantId,
      archivedAt: null,
      id: {
        not: previousEmployeeId
      },
      OR: [
        {
          email: {
            equals: email,
            mode: 'insensitive'
          }
        },
        ...(employeeCode
          ? [
              {
                employeeCode: {
                  equals: employeeCode,
                  mode: 'insensitive' as const
                }
              }
            ]
          : [])
      ]
    },
    select: {
      id: true
    }
  });

  if (!duplicateEmployee) {
    return;
  }

  throw new ConflictError('An active employee cycle already exists for the same email or employee code');
};

const resolveActiveDepartment = async (
  tx: PrismaTransaction,
  tenantId: string,
  departmentId: string | null
) => {
  if (!departmentId) {
    return null;
  }

  const department = await tx.department.findFirst({
    where: {
      id: departmentId,
      tenantId,
      status: 'active'
    },
    select: {
      id: true
    }
  });

  if (!department) {
    throw new NotFoundError('Department', departmentId);
  }

  return department;
};

const resolveActiveManager = async (
  tx: PrismaTransaction,
  tenantId: string,
  managerEmployeeId: string | null
) => {
  if (!managerEmployeeId) {
    return null;
  }

  const manager = await tx.employee.findFirst({
    where: {
      id: managerEmployeeId,
      tenantId,
      archivedAt: null,
      employmentStatus: {
        not: 'terminated'
      }
    },
    select: {
      id: true,
      displayName: true
    }
  });

  if (!manager) {
    throw new NotFoundError('Employee', managerEmployeeId);
  }

  return manager;
};

type RejoinCandidateRecord = {
  id: string;
  displayName: string;
  email: string;
  employeeCode: string | null;
  employeeStatus: RejoinEmployeeRecord['employeeStatus'];
  employmentStatus: RejoinEmployeeRecord['employmentStatus'];
  joinDate: Date | null;
  membershipId: string | null;
  membership: {
    userId: string;
  } | null;
};

const formatRejoinCandidate = (employee: RejoinCandidateRecord) => ({
  id: employee.id,
  displayName: employee.displayName,
  email: employee.email,
  employeeCode: employee.employeeCode,
  employeeStatus: employee.employeeStatus,
  employmentStatus: employee.employmentStatus,
  joinDate: formatDate(employee.joinDate),
  hasLoginIdentity: Boolean(employee.membership?.userId),
  membershipId: employee.membershipId
});

export const findRejoinCandidates = async (
  input: z.input<typeof rejoinSearchSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = rejoinSearchSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const normalizedQuery = normalizeValue(parsedInput.query) ?? parsedInput.query;
  const normalizedEmail = normalizedQuery.includes('@')
    ? normalizeEmail(normalizedQuery)
    : null;
  const normalizedCode = normalizeEmployeeCode(normalizedQuery);

  const [candidates, activeConflict] = await Promise.all([
    prisma.employee.findMany({
      where: {
        tenantId: parsedInput.tenantId,
        archivedAt: null,
        employmentStatus: {
          not: 'active'
        },
        OR: [
          {
            displayName: {
              contains: normalizedQuery,
              mode: 'insensitive'
            }
          },
          {
            email: {
              contains: normalizedQuery,
              mode: 'insensitive'
            }
          },
          ...(normalizedCode
            ? [
                {
                  employeeCode: {
                    equals: normalizedCode,
                    mode: 'insensitive' as const
                  }
                }
              ]
            : [])
        ]
      },
      select: {
        id: true,
        displayName: true,
        email: true,
        employeeCode: true,
        employeeStatus: true,
        employmentStatus: true,
        joinDate: true,
        membershipId: true,
        membership: {
          select: {
            userId: true
          }
        }
      },
      orderBy: [{ updatedAt: 'desc' }, { displayName: 'asc' }],
      take: 10
    }),
    normalizedEmail
      ? prisma.employee.findFirst({
          where: {
            tenantId: parsedInput.tenantId,
            archivedAt: null,
            employmentStatus: 'active',
            email: {
              equals: normalizedEmail,
              mode: 'insensitive'
            }
          },
          select: {
            id: true,
            displayName: true,
            email: true
          }
        })
      : Promise.resolve(null)
  ]);

  return {
    candidates: candidates.map(formatRejoinCandidate),
    activeConflict
  };
};

const buildRejoinEmployeeCreateData = ({
  previousEmployee,
  nextMembershipId,
  parsedInput,
  departmentId,
  manager
}: {
  previousEmployee: RejoinEmployeeRecord;
  nextMembershipId: string | null;
  parsedInput: z.output<typeof confirmEmployeeRejoinSchema>;
  departmentId: string | null;
  manager: { id: string; displayName: string } | null;
}) => {
  const nextFirstName =
    normalizePersonName(parsedInput.firstName) ?? previousEmployee.firstName ?? null;
  const nextLastName =
    normalizePersonName(parsedInput.lastName) ?? previousEmployee.lastName ?? null;
  const nextDisplayName = [nextFirstName, nextLastName].filter(Boolean).join(' ').trim();
  const nextEmail = normalizeEmail(parsedInput.email ?? previousEmployee.email);
  const nextEmployeeCode =
    parsedInput.employeeCode === undefined
      ? previousEmployee.employeeCode
      : normalizeEmployeeCode(parsedInput.employeeCode);

  return {
    tenantId: previousEmployee.tenantId,
    membershipId: nextMembershipId,
    departmentId,
    officeId: previousEmployee.officeId,
    jobTitleId: previousEmployee.jobTitleId,
    accessRole: previousEmployee.accessRole,
    allowPasswordLogin: previousEmployee.allowPasswordLogin,
    allowGoogleLogin: previousEmployee.allowGoogleLogin,
    allowMicrosoftLogin: previousEmployee.allowMicrosoftLogin,
    namePrefix: previousEmployee.namePrefix,
    firstName: nextFirstName,
    lastName: nextLastName,
    employeeCode: nextEmployeeCode,
    displayName: nextDisplayName || previousEmployee.displayName,
    email: nextEmail,
    profilePhotoUrl: previousEmployee.profilePhotoUrl,
    profilePhotoStoragePath: previousEmployee.profilePhotoStoragePath,
    profilePhotoUpdatedAt: previousEmployee.profilePhotoUpdatedAt,
    joiningCompanyName: previousEmployee.joiningCompanyName,
    designation:
      normalizeValue(parsedInput.designation) ?? previousEmployee.designation ?? null,
    employeeStatus: 'active' as const,
    employmentStatus: 'active' as const,
    employmentType: parsedInput.employmentType ?? previousEmployee.employmentType,
    joinDate: toNullableDate(parsedInput.joinDate) ?? new Date(),
    workMode: previousEmployee.workMode,
    standardWorkingDays: previousEmployee.standardWorkingDays,
    plannedConfirmationDate: null,
    actualConfirmationDate: null,
    oneYearCompletionDate: null,
    oneYearSalaryRevisionDate: null,
    office: normalizeValue(parsedInput.office) ?? previousEmployee.office,
    lineManagerName:
      manager?.displayName ??
      normalizePersonName(parsedInput.lineManagerName) ??
      previousEmployee.lineManagerName,
    managerEmployeeId: manager?.id ?? normalizeValue(parsedInput.managerEmployeeId),
    timezone: normalizeValue(parsedInput.timezone) ?? previousEmployee.timezone
  } as Prisma.EmployeeUncheckedCreateInput;
};

export const confirmEmployeeRejoin = async (
  input: z.input<typeof confirmEmployeeRejoinSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = confirmEmployeeRejoinSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const previousEmployee = await getEmployeeRejoinRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );

  if (previousEmployee.archivedAt) {
    throw new ConflictError('Employee cycle has already been archived for rejoin history');
  }

  if (previousEmployee.employmentStatus === 'active') {
    throw new ConflictError('Only inactive employee cycles can be rejoined');
  }

  const result = await prisma.$transaction(async (tx) => {
    const existingChain = await tx.employeeRejoinChain.findFirst({
      where: {
        tenantId: parsedInput.tenantId,
        previousEmployeeId: previousEmployee.id
      },
      select: {
        id: true
      }
    });

    if (existingChain) {
      throw new ConflictError('This employee cycle has already been rejoined');
    }

    const nextEmail = normalizeEmail(parsedInput.email ?? previousEmployee.email);
    const nextEmployeeCode =
      parsedInput.employeeCode === undefined
        ? previousEmployee.employeeCode
        : normalizeEmployeeCode(parsedInput.employeeCode);

    await assertNoActiveEmployeeConflict({
      tx,
      tenantId: parsedInput.tenantId,
      previousEmployeeId: previousEmployee.id,
      email: nextEmail,
      employeeCode: nextEmployeeCode
    });

    const department = await resolveActiveDepartment(
      tx,
      parsedInput.tenantId,
      parsedInput.departmentId ?? previousEmployee.departmentId
    );
    const manager = await resolveActiveManager(
      tx,
      parsedInput.tenantId,
      parsedInput.managerEmployeeId ?? previousEmployee.managerEmployeeId
    );

    const previousMembership = previousEmployee.membershipId
      ? await tx.membership.findFirst({
          where: {
            id: previousEmployee.membershipId,
            tenantId: parsedInput.tenantId,
            archivedAt: null
          },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                displayName: true
              }
            }
          }
        })
      : null;

    if (previousMembership?.userId) {
      const activeMembershipConflict = await tx.membership.findFirst({
        where: {
          tenantId: parsedInput.tenantId,
          userId: previousMembership.userId,
          archivedAt: null,
          id: {
            not: previousMembership.id
          }
        },
        select: {
          id: true
        }
      });

      if (activeMembershipConflict) {
        throw new ConflictError('Another active membership already exists for this user in the tenant');
      }
    }

    if (previousMembership) {
      await tx.membership.update({
        where: {
          id: previousMembership.id
        },
        data: {
          status: 'archived',
          archivedAt: new Date()
        }
      });
    }

    await tx.employee.update({
      where: {
        id: previousEmployee.id
      },
      data: {
        archivedAt: new Date()
      }
    });

    const newMembership = previousMembership
      ? await tx.membership.create({
          data: {
            tenantId: previousEmployee.tenantId,
            userId: previousMembership.userId,
            role: previousMembership.role,
            status: 'active'
          }
        })
      : null;

    const newEmployee = await tx.employee.create({
      data: buildRejoinEmployeeCreateData({
        previousEmployee,
        nextMembershipId: newMembership?.id ?? null,
        parsedInput,
        departmentId: department?.id ?? null,
        manager
      }),
      select: {
        id: true,
        displayName: true,
        email: true,
        employeeCode: true,
        membershipId: true,
        employmentStatus: true,
        employeeStatus: true,
        archivedAt: true
      }
    });

    await tx.employeeRejoinChain.create({
      data: {
        tenantId: parsedInput.tenantId,
        currentEmployeeId: newEmployee.id,
        previousEmployeeId: previousEmployee.id,
        currentMembershipId: newMembership?.id ?? null,
        previousMembershipId: previousMembership?.id ?? null,
        confirmedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        rejoinReason: normalizeValue(parsedInput.rejoinReason)
      }
    });

    return {
      newEmployee,
      newMembership,
      previousMembership
    };
  });

  if (result.previousMembership) {
    await writeMembershipAccessState({
      membershipId: result.previousMembership.id,
      tenantId: parsedInput.tenantId,
      role: result.previousMembership.role,
      status: 'archived'
    });
  }

  if (result.newMembership) {
    await writeMembershipAccessState({
      membershipId: result.newMembership.id,
      tenantId: parsedInput.tenantId,
      role: result.newMembership.role,
      status: result.newMembership.status
    });
  }

  logAuditEvent('Employee rejoined', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    previousEmployeeId: previousEmployee.id,
    currentEmployeeId: result.newEmployee.id,
    previousMembershipId: result.previousMembership?.id ?? null,
    currentMembershipId: result.newMembership?.id ?? null
  });

  return result.newEmployee;
};

const getEmployeeChainNode = async (employeeId: string, tenantId: string) =>
  prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true,
      employeeStatus: true,
      employmentStatus: true,
      joinDate: true,
      archivedAt: true
    }
  });

const mapHistoryNode = (node: Awaited<ReturnType<typeof getEmployeeChainNode>>) =>
  node
    ? {
        id: node.id,
        displayName: node.displayName,
        email: node.email,
        employeeCode: node.employeeCode,
        employeeStatus: node.employeeStatus,
        employmentStatus: node.employmentStatus,
        joinDate: formatDate(node.joinDate),
        archivedAt: formatDate(node.archivedAt)
      }
    : null;

export const getEmployeeRejoinHistory = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const employee = await getEmployeeChainNode(employeeId, tenantId);

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  const history: Array<NonNullable<ReturnType<typeof mapHistoryNode>>> = [];
  let cursorEmployeeId: string | null = employeeId;
  let previousLink = await prisma.employeeRejoinChain.findFirst({
    where: {
      tenantId,
      currentEmployeeId: cursorEmployeeId
    },
    select: {
      previousEmployeeId: true
    }
  });

  while (previousLink) {
    const previousNode = await getEmployeeChainNode(previousLink.previousEmployeeId, tenantId);

    if (!previousNode) {
      break;
    }

    history.unshift(mapHistoryNode(previousNode)!);
    cursorEmployeeId = previousNode.id;
    previousLink = await prisma.employeeRejoinChain.findFirst({
      where: {
        tenantId,
        currentEmployeeId: cursorEmployeeId
      },
      select: {
        previousEmployeeId: true
      }
    });
  }

  history.push(mapHistoryNode(employee)!);

  cursorEmployeeId = employeeId;
  let nextLink = await prisma.employeeRejoinChain.findFirst({
    where: {
      tenantId,
      previousEmployeeId: cursorEmployeeId
    },
    select: {
      currentEmployeeId: true
    }
  });

  while (nextLink) {
    const nextNode = await getEmployeeChainNode(nextLink.currentEmployeeId, tenantId);

    if (!nextNode) {
      break;
    }

    history.push(mapHistoryNode(nextNode)!);
    cursorEmployeeId = nextNode.id;
    nextLink = await prisma.employeeRejoinChain.findFirst({
      where: {
        tenantId,
        previousEmployeeId: cursorEmployeeId
      },
      select: {
        currentEmployeeId: true
      }
    });
  }

  return {
    employee: mapHistoryNode(employee),
    history
  };
};
