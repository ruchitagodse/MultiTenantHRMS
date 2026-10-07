import {
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/no-unused-vars -- employee presence is asserted by the scoped helpers; retained project guard establishes authorization. */
  WorkCategoryType,
  WorkspaceClientStatus,
  WorkspaceClientType,
  WorkspaceProjectPriority,
  WorkspaceProjectStatus
} from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import type { WorkspaceClientListOptions } from './workspace.contracts';

const nullableText = (max: number) => z.string().trim().max(max).optional().nullable();
const clientInput = z.object({ clientCode: z.string().trim().min(2).max(30), displayName: z.string().trim().min(2).max(160), clientType: z.nativeEnum(WorkspaceClientType).default(WorkspaceClientType.customer), legalName: nullableText(200), description: nullableText(2000), industry: nullableText(120), website: nullableText(500), primaryEmail: z.string().trim().email().optional().nullable(), primaryPhone: nullableText(40), status: z.nativeEnum(WorkspaceClientStatus).optional() });
const projectInput = z.object({ clientId: z.string().min(1), projectCode: z.string().trim().min(2).max(40), name: z.string().trim().min(2).max(180), description: nullableText(5000), projectType: nullableText(100), deliveryModel: nullableText(100), status: z.nativeEnum(WorkspaceProjectStatus).optional(), priority: z.nativeEnum(WorkspaceProjectPriority).optional().nullable(), startDate: z.string().optional().nullable(), targetDate: z.string().optional().nullable(), managerEmployeeId: z.string().optional(), projectMemberEmployeeIds: z.array(z.string().min(1)).max(100).optional().default([]) });
const memberInput = z.object({ employeeId: z.string().min(1), note: nullableText(1000), canManageCategories: z.boolean().optional(), isDefaultMember: z.boolean().optional() });
const contactInput = z.object({ name: z.string().trim().min(2).max(160), designation: nullableText(120), email: z.string().trim().email().optional().nullable(), phone: nullableText(40), note: nullableText(1000), isPrimary: z.boolean().optional(), isActive: z.boolean().optional() });

const actor = (ctx: TenantScopedSession) => ({ userId: ctx.userId, membershipId: ctx.membershipId, role: ctx.role });
const parseDate = (value: string | null | undefined, field: string) => {
  if (!value) return null;
  const result = new Date(value);
  if (Number.isNaN(result.getTime())) throw new ValidationError(`${field} must be a valid date`);
  return result;
};

const getEmployeeContext = async (ctx: TenantScopedSession) => {
  if (ctx.role === 'tenant_admin') return null;
  const employee = await prisma.employee.findFirst({ where: { tenantId: ctx.tenantId, membershipId: ctx.membershipId, employmentStatus: { not: 'terminated' } }, include: { directReports: { where: { employmentStatus: 'active' }, select: { id: true } } } });
  if (!employee) throw new NotFoundError('Employee');
  return employee;
};

const getWorkspaceProjectAccessScope = async (ctx: TenantScopedSession) => {
  if (ctx.role === 'tenant_admin') {
    return {};
  }

  const employee = await getEmployeeContext(ctx);
  return {
    OR: [
      { managerEmployeeId: employee!.id },
      { members: { some: { employeeId: employee!.id, removedAt: null } } },
      { workTasks: { some: { assigneeEmployeeId: employee!.id, archivedAt: null } } }
    ]
  };
};

const assertTenantAdmin = (ctx: TenantScopedSession) => { if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required'); };
const getManagedProject = async (projectId: string, ctx: TenantScopedSession, mutate = false) => {
  const employee = await getEmployeeContext(ctx);
  const project = await prisma.workspaceProject.findFirst({ where: { id: projectId, tenantId: ctx.tenantId }, include: { members: { where: { removedAt: null }, select: { employeeId: true } }, workTasks: { where: { archivedAt: null }, select: { assigneeEmployeeId: true } } } });
  if (!project) throw new NotFoundError('Workspace project');
  if (ctx.role === 'tenant_admin') return project;
  // Project ownership is explicit and must not depend on the manager currently having direct reports.
  const isManager = project.managerEmployeeId === employee?.id;
  const isMember = project.members.some((member) => member.employeeId === employee?.id) || project.workTasks.some((task) => task.assigneeEmployeeId === employee?.id);
  if (mutate ? !isManager : !isManager && !isMember) throw new ForbiddenError(mutate ? 'Only this project manager may update the project' : 'Project membership required');
  return project;
};

const getProjectCategoryManagerAccess = async (projectId: string, ctx: TenantScopedSession) => {
  if (ctx.role === 'tenant_admin') return true;

  const employee = await getEmployeeContext(ctx);
  if (!employee) return false;

  const project = await prisma.workspaceProject.findFirst({
    where: { id: projectId, tenantId: ctx.tenantId },
    select: {
      managerEmployeeId: true,
      members: {
        where: { employeeId: employee.id, removedAt: null },
        select: { canManageCategories: true }
      }
    }
  });

  if (!project) throw new NotFoundError('Workspace project');
  return project.managerEmployeeId === employee.id || (project.members[0]?.canManageCategories ?? false);
};

const projectInclude = {
  client: true,
  managerEmployee: true,
  members: { where: { removedAt: null }, include: { employee: true, addedByMembership: { include: { employee: true } } } },
  workCategories: {
    where: { archivedAt: null },
    orderBy: { name: 'asc' as const },
    include: {
      tasks: {
        where: { archivedAt: null },
        include: {
          assigneeEmployee: { select: { id: true, displayName: true, email: true } },
          timeLogs: { select: { minutesSpent: true } }
        }
      }
    }
  }
};

export const canAccessWorkspaces = async (ctx: TenantScopedSession) => {
  if (ctx.role === 'tenant_admin') return true;
  const employee = await getEmployeeContext(ctx);
  if (!employee) return false;
  if (employee.directReports.length > 0) return true;
  return Boolean(await prisma.workspaceProject.findFirst({ where: { tenantId: ctx.tenantId, OR: [{ members: { some: { employeeId: employee.id, removedAt: null } } }, { workTasks: { some: { assigneeEmployeeId: employee.id, archivedAt: null } } }] }, select: { id: true } }));
};

export const canManageWorkspaceProject = async (projectId: string, ctx: TenantScopedSession) => {
  if (ctx.role === 'tenant_admin') return true;
  const employee = await getEmployeeContext(ctx);
  if (!employee) return false;
  return Boolean(await prisma.workspaceProject.findFirst({ where: { id: projectId, tenantId: ctx.tenantId, managerEmployeeId: employee.id }, select: { id: true } }));
};

const collectReportingChain = async (tenantId: string, seedEmployeeIds: string[]) => {
  const chain: string[] = [];
  const seen = new Set<string>();
  const pending = [...new Set(seedEmployeeIds.filter(Boolean))];

  while (pending.length) {
    const employeeId = pending.shift();
    if (!employeeId || seen.has(employeeId)) continue;
    seen.add(employeeId);
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, tenantId, employmentStatus: 'active' },
      select: { id: true, managerEmployeeId: true }
    });
    if (!employee) continue;
    chain.push(employee.id);
    if (employee.managerEmployeeId && !seen.has(employee.managerEmployeeId)) pending.push(employee.managerEmployeeId);
  }

  return chain;
};

export const canCreateWorkspaceProjectTask = async (projectId: string, ctx: TenantScopedSession) => {
  if (ctx.role === 'tenant_admin') return true;
  const employee = await getEmployeeContext(ctx);
  if (!employee) return false;
  return Boolean(await prisma.workspaceProject.findFirst({
    where: {
      id: projectId,
      tenantId: ctx.tenantId,
      archivedAt: null,
      OR: [
        { managerEmployeeId: employee.id },
        { members: { some: { employeeId: employee.id, removedAt: null } } }
      ]
    },
    select: { id: true }
  }));
};

export const canManageWorkspaceProjectCategories = async (projectId: string, ctx: TenantScopedSession) =>
  getProjectCategoryManagerAccess(projectId, ctx);

export const listWorkspaceProjects = async (ctx: TenantScopedSession) => {
  const accessScope = await getWorkspaceProjectAccessScope(ctx);
  return prisma.workspaceProject.findMany({ where: { tenantId: ctx.tenantId, ...accessScope }, include: projectInclude, orderBy: { updatedAt: 'desc' } });
};

export const listWorkspaceDashboardProjects = async (ctx: TenantScopedSession, take: number) => {
  const accessScope = await getWorkspaceProjectAccessScope(ctx);
  return prisma.workspaceProject.findMany({
    where: { tenantId: ctx.tenantId, ...accessScope },
    include: projectInclude,
    orderBy: { updatedAt: 'desc' },
    take
  });
};

export const getWorkspaceProject = async (id: string, ctx: TenantScopedSession) => {
  await getManagedProject(id, ctx);
  const project = await prisma.workspaceProject.findFirst({ where: { id, tenantId: ctx.tenantId }, include: projectInclude });
  if (!project) throw new NotFoundError('Workspace project');
  return project;
};

export const getWorkspaceProjectBase = async (id: string, ctx: TenantScopedSession) => {
  await getManagedProject(id, ctx);
  const project = await prisma.workspaceProject.findFirst({
    where: { id, tenantId: ctx.tenantId },
    include: {
      client: true,
      managerEmployee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          employmentStatus: true
        }
      },
      members: {
        include: {
          addedByMembership: {
            include: {
              employee: {
                select: {
                  id: true,
                  displayName: true,
                  email: true
                }
              },
              user: {
                select: {
                  displayName: true,
                  email: true
                }
              }
            }
          },
          employee: {
            select: {
              id: true,
              displayName: true,
              email: true,
              designation: true,
              employmentStatus: true
            }
          }
        }
      }
    }
  });
  if (!project) throw new NotFoundError('Workspace project');
  return project;
};

export const listWorkspaceClients = async (ctx: TenantScopedSession) => {
  const employee = await getEmployeeContext(ctx);
  const accessibleProjects = ctx.role === 'tenant_admin'
    ? {}
    : {
        OR: [
          { managerEmployeeId: employee!.id },
          { members: { some: { employeeId: employee!.id, removedAt: null } } },
          { workTasks: { some: { assigneeEmployeeId: employee!.id, archivedAt: null } } }
        ]
      };

  return prisma.workspaceClient.findMany({
    where: {
      tenantId: ctx.tenantId,
      ...(ctx.role === 'tenant_admin'
        ? {}
        : { projects: { some: accessibleProjects } })
    },
    include: {
      contacts: {
        where: { isActive: true },
        orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }]
      },
      projects: { where: accessibleProjects }
    },
    orderBy: { displayName: 'asc' }
  });
};

const projectListInclude = {
  client: { select: { id: true, clientCode: true, displayName: true } },
  managerEmployee: { select: { id: true, displayName: true, email: true, profilePhotoUrl: true, employmentStatus: true } },
  members: {
    where: { removedAt: null },
    select: {
      id: true,
      canManageCategories: true,
      isDefaultMember: true,
      note: true,
      employee: { select: { id: true, displayName: true, email: true, profilePhotoUrl: true, employmentStatus: true } }
    }
  }
};

export const listWorkspaceProjectPage = async (
  ctx: TenantScopedSession,
  options: {
    page?: number;
    pageSize?: number;
    search?: string;
    memberIds?: string[];
    status?: 'all' | 'planned' | 'active' | 'completed' | 'on_hold';
  } = {}
) => {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(options.pageSize ?? 25)));
  const search = options.search?.trim() ?? '';
  const status = options.status ?? 'all';
  const accessScope = await getWorkspaceProjectAccessScope(ctx);
  const baseWhere = {
    tenantId: ctx.tenantId,
    AND: [
      accessScope,
      ...(search ? [{ OR: [{ name: { contains: search, mode: 'insensitive' as const } }, { projectCode: { contains: search, mode: 'insensitive' as const } }] }] : []),
      ...(options.memberIds?.length ? [{ members: { some: { employeeId: { in: options.memberIds }, removedAt: null } } }] : [])
    ]
  };
  const where = {
    ...baseWhere,
    AND: [
      ...baseWhere.AND,
      ...(status === 'all' ? [] : [{ status }])
    ]
  };
  const [rows, total, summaryCounts] = await Promise.all([
    prisma.workspaceProject.findMany({ where, include: projectListInclude, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.workspaceProject.count({ where }),
    prisma.workspaceProject.groupBy({
      by: ['status'],
      where: baseWhere,
      _count: { _all: true }
    })
  ]);
  const countForStatus = (projectStatus: 'planned' | 'active' | 'completed' | 'on_hold') =>
    summaryCounts.find((row) => row.status === projectStatus)?._count._all ?? 0;
  return {
    data: rows,
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    summary: {
      total: summaryCounts.reduce((sum, row) => sum + row._count._all, 0),
      planned: countForStatus('planned'),
      active: countForStatus('active'),
      completed: countForStatus('completed'),
      onHold: countForStatus('on_hold')
    }
  };
};

const normalizeClientListOptions = (options: WorkspaceClientListOptions = {}) => {
  const positiveInteger = (value: number | undefined, fallback: number) =>
    Number.isFinite(value) && (value ?? 0) > 0 ? Math.floor(value as number) : fallback;
  const page = positiveInteger(options.page, 1);
  const pageSize = Math.min(100, Math.max(10, positiveInteger(options.pageSize, 25)));
  const updatedWithin = options.updatedWithin ?? 'all';
  const updatedDays =
    updatedWithin === '7d'
      ? 7
      : updatedWithin === '30d'
        ? 30
        : updatedWithin === '90d'
          ? 90
          : null;

  return {
    page,
    pageSize,
    search: options.search?.trim() ?? '',
    status: options.status ?? 'all',
    clientType: options.clientType ?? 'all',
    hasActiveProjects: options.hasActiveProjects ?? 'all',
    updatedWithin,
    updatedSince: updatedDays ? new Date(Date.now() - updatedDays * 24 * 60 * 60 * 1000) : null,
    kpi: options.kpi ?? 'all',
    sort: options.sort ?? 'name_asc'
  };
};

export const listWorkspaceClientPage = async (
  ctx: TenantScopedSession,
  options: WorkspaceClientListOptions = {}
) => {
  const {
    page,
    pageSize,
    search,
    status,
    clientType,
    hasActiveProjects,
    updatedSince,
    kpi,
    sort
  } = normalizeClientListOptions(options);
  const employee = await getEmployeeContext(ctx);
  const accessibleProjects = ctx.role === 'tenant_admin'
    ? {}
    : {
        OR: [
          { managerEmployeeId: employee!.id },
          { members: { some: { employeeId: employee!.id, removedAt: null } } },
          { workTasks: { some: { assigneeEmployeeId: employee!.id, archivedAt: null } } }
        ]
      };
  const activeProjectsScope = {
    ...accessibleProjects,
    status: 'active' as const
  };
  const clientScope = {
    tenantId: ctx.tenantId,
    AND: [
      ...(ctx.role === 'tenant_admin' ? [] : [{ projects: { some: accessibleProjects } }]),
      ...(hasActiveProjects === 'yes'
        ? [{ projects: { some: activeProjectsScope } }]
        : hasActiveProjects === 'no'
          ? [{ projects: { none: activeProjectsScope } }]
          : [])
    ],
    ...(status === 'all' ? {} : { status }),
    ...(clientType === 'all' ? {} : { clientType }),
    ...(updatedSince ? { updatedAt: { gte: updatedSince } } : {}),
    ...(search
      ? {
          OR: [
            { clientCode: { contains: search, mode: 'insensitive' as const } },
            { displayName: { contains: search, mode: 'insensitive' as const } },
            { legalName: { contains: search, mode: 'insensitive' as const } },
            { industry: { contains: search, mode: 'insensitive' as const } }
          ]
        }
      : {})
  };
  const focusedClientScope = {
    ...clientScope,
    ...(kpi === 'customer'
      ? { clientType: 'customer' as const }
      : kpi === 'prospect'
        ? { clientType: 'prospect' as const }
        : kpi === 'active_customer'
          ? { clientType: 'customer' as const, status: 'active' as const }
          : {})
  };
  const orderBy = sort === 'name_desc'
    ? { displayName: 'desc' as const }
    : sort === 'updated_desc'
      ? { updatedAt: 'desc' as const }
      : sort === 'updated_asc'
        ? { updatedAt: 'asc' as const }
        : { displayName: 'asc' as const };

  const [clients, total, totalClients, customerClients, prospectClients, activeCustomerClients] = await Promise.all([
    prisma.workspaceClient.findMany({
      where: focusedClientScope,
      select: {
        id: true,
        clientCode: true,
        displayName: true,
        clientType: true,
        legalName: true,
        industry: true,
        website: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        contacts: {
          where: { isActive: true },
          orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
          take: 1,
          select: { id: true, name: true, email: true, phone: true }
        }
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.workspaceClient.count({ where: focusedClientScope }),
    prisma.workspaceClient.count({ where: clientScope }),
    prisma.workspaceClient.count({ where: { ...clientScope, clientType: 'customer' } }),
    prisma.workspaceClient.count({ where: { ...clientScope, clientType: 'prospect' } }),
    prisma.workspaceClient.count({ where: { ...clientScope, clientType: 'customer', status: 'active' } })
  ]);
  const clientIds = clients.map((client) => client.id);
  const projectScope = { tenantId: ctx.tenantId, clientId: { in: clientIds }, ...accessibleProjects };
  const [projectCounts, activeProjectCounts] = clientIds.length
    ? await Promise.all([
        prisma.workspaceProject.groupBy({ by: ['clientId'], where: projectScope, _count: { _all: true } }),
        prisma.workspaceProject.groupBy({ by: ['clientId'], where: { ...projectScope, status: 'active' }, _count: { _all: true } })
      ])
    : [[], []];
  const projectCountByClientId = new Map(projectCounts.map((row) => [row.clientId, row._count._all]));
  const activeProjectCountByClientId = new Map(activeProjectCounts.map((row) => [row.clientId, row._count._all]));

  return {
    data: clients.map((client) => ({
      ...client,
      projectCount: projectCountByClientId.get(client.id) ?? 0,
      activeProjectCount: activeProjectCountByClientId.get(client.id) ?? 0
    })),
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    summary: {
      total: totalClients,
      customer: customerClients,
      prospect: prospectClients,
      activeCustomer: activeCustomerClients
    }
  };
};

export const getWorkspaceClient = async (id: string, ctx: TenantScopedSession) => {
  const employee = await getEmployeeContext(ctx);
  const accessibleProjects = ctx.role === 'tenant_admin'
    ? {}
    : {
        OR: [
          { managerEmployeeId: employee!.id },
          { members: { some: { employeeId: employee!.id, removedAt: null } } },
          { workTasks: { some: { assigneeEmployeeId: employee!.id, archivedAt: null } } }
        ]
      };
  const client = await prisma.workspaceClient.findFirst({
    where: {
      id,
      tenantId: ctx.tenantId,
      ...(ctx.role === 'tenant_admin' ? {} : { projects: { some: accessibleProjects } })
    },
    include: {
      contacts: {
        where: { isActive: true },
        orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }]
      },
      projects: { where: accessibleProjects }
    }
  });
  if (!client) throw new NotFoundError('Workspace client');
  return client;
};

export const createWorkspaceClient = async (input: unknown, ctx: TenantScopedSession) => {
  assertTenantAdmin(ctx); const data = clientInput.parse(input);
  try { return await prisma.$transaction(async (tx) => { const row = await tx.workspaceClient.create({ data: { ...data, clientCode: data.clientCode.toUpperCase(), tenantId: ctx.tenantId, createdByMembershipId: ctx.membershipId } }); await writeAuditEvent(tx, { tenantId: ctx.tenantId, module: 'workspaces', action: 'workspace.client.created', entityType: 'workspace_client', entityId: row.id, summary: `${row.displayName} was created`, actor: actor(ctx), afterData: row }); return row; }); } catch (error) { if ((error as { code?: string }).code === 'P2002') throw new ConflictError('Workspace client code already exists'); throw error; }
};

export const updateWorkspaceClient = async (id: string, input: unknown, ctx: TenantScopedSession) => {
  assertTenantAdmin(ctx); const data = clientInput.partial().parse(input); const before = await prisma.workspaceClient.findFirst({ where: { id, tenantId: ctx.tenantId } }); if (!before) throw new NotFoundError('Workspace client');
  return prisma.$transaction(async (tx) => { const row = await tx.workspaceClient.update({ where: { id }, data: { ...data, ...(data.clientCode ? { clientCode: data.clientCode.toUpperCase() } : {}), archivedAt: data.status === 'archived' ? new Date() : data.status ? null : undefined } }); await writeAuditEvent(tx, { tenantId: ctx.tenantId, module: 'workspaces', action: 'workspace.client.updated', entityType: 'workspace_client', entityId: row.id, summary: `${row.displayName} was updated`, actor: actor(ctx), beforeData: before, afterData: row }); return row; });
};

export const createWorkspaceClientContact = async (clientId: string, input: unknown, ctx: TenantScopedSession) => {
  assertTenantAdmin(ctx);
  const data = contactInput.parse(input);
  const client = await prisma.workspaceClient.findFirst({ where: { id: clientId, tenantId: ctx.tenantId, status: { not: 'archived' } } });
  if (!client) throw new NotFoundError('Active Workspace client');
  return prisma.$transaction(async (tx) => {
    if (data.isPrimary) await tx.workspaceClientContact.updateMany({ where: { tenantId: ctx.tenantId, clientId, isPrimary: true }, data: { isPrimary: false } });
    return tx.workspaceClientContact.create({ data: { ...data, tenantId: ctx.tenantId, clientId, createdByMembershipId: ctx.membershipId } });
  });
};

export const updateWorkspaceClientContact = async (clientId: string, contactId: string, input: unknown, ctx: TenantScopedSession) => {
  assertTenantAdmin(ctx);
  const data = contactInput.partial().parse(input);
  const contact = await prisma.workspaceClientContact.findFirst({ where: { id: contactId, clientId, tenantId: ctx.tenantId } });
  if (!contact) throw new NotFoundError('Workspace client contact');
  return prisma.$transaction(async (tx) => {
    if (data.isPrimary) await tx.workspaceClientContact.updateMany({ where: { tenantId: ctx.tenantId, clientId, isPrimary: true, id: { not: contactId } }, data: { isPrimary: false } });
    return tx.workspaceClientContact.update({ where: { id: contactId }, data });
  });
};

export const listWorkspaceAssignableEmployees = async (ctx: TenantScopedSession) => {
  return prisma.employee.findMany({ where: { tenantId: ctx.tenantId, employmentStatus: 'active', membershipId: { not: null } }, select: { id: true, membershipId: true, displayName: true, email: true, designation: true }, orderBy: { displayName: 'asc' } });
};

export const listWorkspaceTaskAssignableEmployees = async (ctx: TenantScopedSession, projectId?: string) => {
  if (projectId) {
    const project = await getManagedProject(projectId, ctx);
    const employeeIds = [...new Set([project.managerEmployeeId, ...project.members.map((member) => member.employeeId)])];
    return prisma.employee.findMany({
      where: { id: { in: employeeIds }, tenantId: ctx.tenantId, employmentStatus: 'active', membershipId: { not: null } },
      select: { id: true, membershipId: true, displayName: true, email: true, designation: true },
      orderBy: { displayName: 'asc' }
    });
  }
  if (ctx.role === 'tenant_admin') return listWorkspaceAssignableEmployees(ctx);
  const employee = await getEmployeeContext(ctx);
  if (!employee) return [];
  return prisma.employee.findMany({
    where: {
      tenantId: ctx.tenantId,
      employmentStatus: 'active',
      membershipId: { not: null },
      OR: [{ id: employee.id }, { managerEmployeeId: employee.id }]
    },
    select: { id: true, membershipId: true, displayName: true, email: true, designation: true },
    orderBy: { displayName: 'asc' }
  });
};

export const listWorkspaceProjectCreationClients = async (ctx: TenantScopedSession) => {
  const employee = await getEmployeeContext(ctx);
  if (ctx.role !== 'tenant_admin' && !employee?.directReports.length) throw new ForbiddenError('Reporting manager capability required');
  return prisma.workspaceClient.findMany({ where: { tenantId: ctx.tenantId, status: { in: ['active', 'prospect'] } }, select: { id: true, clientCode: true, displayName: true }, orderBy: { displayName: 'asc' } });
};

export const createWorkspaceProject = async (input: unknown, ctx: TenantScopedSession) => {
  const data = projectInput.parse(input);
  const employee = await getEmployeeContext(ctx);
  if (ctx.role !== 'tenant_admin' && !employee?.directReports.length) throw new ForbiddenError('Reporting manager capability required');
  const requestedManagerEmployeeId = data.managerEmployeeId || employee?.id;
  if (ctx.role !== 'tenant_admin' && employee && requestedManagerEmployeeId !== employee.id && !employee.directReports.some((report) => report.id === requestedManagerEmployeeId)) {
    throw new ForbiddenError('You may assign project ownership only to yourself or an active direct report');
  }
  const managerEmployeeId = requestedManagerEmployeeId;
  if (!managerEmployeeId) throw new ValidationError('managerEmployeeId is required');
  const projectMemberEmployeeIds = [...new Set(data.projectMemberEmployeeIds)];
  const [client, manager, defaultMembers] = await Promise.all([
    prisma.workspaceClient.findFirst({ where: { id: data.clientId, tenantId: ctx.tenantId, status: { not: 'archived' } } }),
    prisma.employee.findFirst({ where: { id: managerEmployeeId, tenantId: ctx.tenantId, employmentStatus: 'active', membershipId: { not: null } } }),
    projectMemberEmployeeIds.length
      ? prisma.employee.findMany({ where: { id: { in: projectMemberEmployeeIds }, tenantId: ctx.tenantId, employmentStatus: 'active' }, select: { id: true } })
      : Promise.resolve([])
  ]);
  if (!client) throw new NotFoundError('Active Workspace client');
  if (!manager) throw new NotFoundError('Active project manager with login access');
  if (defaultMembers.length !== projectMemberEmployeeIds.length) throw new NotFoundError('Active project member');
  const reportingChainEmployeeIds = await collectReportingChain(ctx.tenantId, [managerEmployeeId, ...projectMemberEmployeeIds]);
  const startDate = parseDate(data.startDate, 'startDate');
  const targetDate = parseDate(data.targetDate, 'targetDate');
  if (startDate && targetDate && targetDate < startDate) throw new ValidationError('targetDate cannot be earlier than startDate');
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.workspaceProject.create({ data: { tenantId: ctx.tenantId, clientId: data.clientId, projectCode: data.projectCode.toUpperCase(), name: data.name, description: data.description, projectType: data.projectType, deliveryModel: data.deliveryModel, status: data.status, priority: data.priority, startDate, targetDate, managerEmployeeId, createdByMembershipId: ctx.membershipId } });
      await tx.workspaceProjectMember.create({ data: { tenantId: ctx.tenantId, projectId: row.id, employeeId: managerEmployeeId, isDefaultMember: false, addedByMembershipId: ctx.membershipId, note: 'Project manager' } });
      const additionalMemberIds = reportingChainEmployeeIds.filter((employeeId) => employeeId !== managerEmployeeId);
      if (additionalMemberIds.length) {
        await tx.workspaceProjectMember.createMany({ data: additionalMemberIds.map((employeeId) => ({ tenantId: ctx.tenantId, projectId: row.id, employeeId, isDefaultMember: false, addedByMembershipId: ctx.membershipId })) });
      }
      await writeAuditEvent(tx, { tenantId: ctx.tenantId, module: 'workspaces', action: 'workspace.project.created', entityType: 'workspace_project', entityId: row.id, summary: `${row.name} was created`, actor: actor(ctx), afterData: row });
      return row;
    });
  } catch (error) { if ((error as { code?: string }).code === 'P2002') throw new ConflictError('Workspace project code already exists'); throw error; }
};

export const updateWorkspaceProject = async (id: string, input: unknown, ctx: TenantScopedSession) => {
  await getManagedProject(id, ctx, true);
  const data = projectInput.partial().parse(input);
  const before = await prisma.workspaceProject.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!before) throw new NotFoundError('Workspace project');
  const startDate = data.startDate === undefined ? undefined : parseDate(data.startDate, 'startDate');
  const targetDate = data.targetDate === undefined ? undefined : parseDate(data.targetDate, 'targetDate');

  if (data.managerEmployeeId) {
    const manager = await prisma.employee.findFirst({
      where: { id: data.managerEmployeeId, tenantId: ctx.tenantId, employmentStatus: 'active', membershipId: { not: null } },
      select: { id: true }
    });
    if (!manager) throw new NotFoundError('Active project manager employee');
  }

  return prisma.$transaction(async (tx) => {
    const row = await tx.workspaceProject.update({
      where: { id },
      data: {
        ...data,
        ...(data.projectCode ? { projectCode: data.projectCode.toUpperCase() } : {}),
        startDate,
        targetDate,
        archivedAt: data.status === 'archived' ? new Date() : data.status ? null : undefined
      }
    });

    if (data.managerEmployeeId) {
      await tx.workspaceProjectMember.upsert({
        where: { tenantId_projectId_employeeId: { tenantId: ctx.tenantId, projectId: id, employeeId: data.managerEmployeeId } },
        create: { tenantId: ctx.tenantId, projectId: id, employeeId: data.managerEmployeeId, addedByMembershipId: ctx.membershipId, note: 'Project manager' },
        update: { removedAt: null, removedByMembershipId: null, addedByMembershipId: ctx.membershipId, note: 'Project manager' }
      });
      const reportingChainEmployeeIds = await collectReportingChain(ctx.tenantId, [data.managerEmployeeId]);
      for (const employeeId of reportingChainEmployeeIds.filter((id) => id !== data.managerEmployeeId)) {
        await tx.workspaceProjectMember.upsert({
          where: { tenantId_projectId_employeeId: { tenantId: ctx.tenantId, projectId: id, employeeId } },
          create: { tenantId: ctx.tenantId, projectId: id, employeeId, addedByMembershipId: ctx.membershipId, note: 'Line manager' },
          update: { removedAt: null, removedByMembershipId: null }
        });
      }
    }

    await writeAuditEvent(tx, { tenantId: ctx.tenantId, module: 'workspaces', action: 'workspace.project.updated', entityType: 'workspace_project', entityId: id, summary: `${row.name} was updated`, actor: actor(ctx), beforeData: before, afterData: row });
    return row;
  });
};

export const addWorkspaceProjectMember = async (projectId: string, input: unknown, ctx: TenantScopedSession) => {
  const project = await getManagedProject(projectId, ctx, true);
  const data = memberInput.parse(input);
  const employee = await prisma.employee.findFirst({ where: { id: data.employeeId, tenantId: ctx.tenantId, employmentStatus: 'active' } });
  if (!employee) throw new NotFoundError('Active employee');
  const reportingChainEmployeeIds = await collectReportingChain(ctx.tenantId, [data.employeeId]);

  return prisma.$transaction(async (tx) => {
    const member = await tx.workspaceProjectMember.upsert({
      where: { tenantId_projectId_employeeId: { tenantId: ctx.tenantId, projectId, employeeId: data.employeeId } },
      create: { tenantId: ctx.tenantId, projectId, employeeId: data.employeeId, canManageCategories: employee.id === project.managerEmployeeId ? false : data.canManageCategories === true, isDefaultMember: data.isDefaultMember === true, note: data.note, addedByMembershipId: ctx.membershipId },
      update: { canManageCategories: employee.id === project.managerEmployeeId ? false : data.canManageCategories === true, isDefaultMember: data.isDefaultMember === true, note: data.note, removedAt: null, removedByMembershipId: null, addedByMembershipId: ctx.membershipId }
    });

    for (const employeeId of reportingChainEmployeeIds.filter((id) => id !== data.employeeId)) {
      await tx.workspaceProjectMember.upsert({
        where: { tenantId_projectId_employeeId: { tenantId: ctx.tenantId, projectId, employeeId } },
        create: { tenantId: ctx.tenantId, projectId, employeeId, addedByMembershipId: ctx.membershipId, note: 'Line manager' },
        update: { removedAt: null, removedByMembershipId: null }
      });
    }

    return member;
  });
};
export const updateWorkspaceProjectMember = async (projectId: string, memberId: string, input: unknown, ctx: TenantScopedSession) => { const project = await getManagedProject(projectId, ctx, true); const data = memberInput.pick({ note: true, canManageCategories: true, isDefaultMember: true }).partial().parse(input); const member = await prisma.workspaceProjectMember.findFirst({ where: { id: memberId, projectId, tenantId: ctx.tenantId, removedAt: null } }); if (!member) throw new NotFoundError('Project member'); return prisma.workspaceProjectMember.update({ where: { id: memberId }, data: { ...data, ...(member.employeeId === project.managerEmployeeId ? { canManageCategories: false } : {}) } }); };
export const removeWorkspaceProjectMember = async (projectId: string, memberId: string, ctx: TenantScopedSession) => { const project = await getManagedProject(projectId, ctx, true); const member = await prisma.workspaceProjectMember.findFirst({ where: { id: memberId, projectId, tenantId: ctx.tenantId, removedAt: null } }); if (!member) throw new NotFoundError('Project member'); if (member.employeeId === project.managerEmployeeId) throw new ConflictError('Project manager cannot be removed'); return prisma.workspaceProjectMember.update({ where: { id: memberId }, data: { removedAt: new Date(), removedByMembershipId: ctx.membershipId } }); };


const categoryInput = z.object({ name: z.string().trim().min(2).max(180), categoryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffffff'), categoryType: z.nativeEnum(WorkCategoryType).default(WorkCategoryType.work), description: nullableText(5000), shareWithDirectReports: z.boolean().optional() });
const copyCategoriesInput = z.object({ sourceProjectId: z.string().min(1), categoryIds: z.array(z.string().min(1)).min(1).max(100) });

export const copyWorkspaceProjectCategories = async (projectId: string, input: unknown, ctx: TenantScopedSession) => {
  if (!await getProjectCategoryManagerAccess(projectId, ctx)) throw new ForbiddenError('Category management permission is required');
  const data = copyCategoriesInput.parse(input);
  if (data.sourceProjectId === projectId) throw new ConflictError('Choose a different source project');

  const targetProject = await getManagedProject(projectId, ctx);
  await getManagedProject(data.sourceProjectId, ctx);
  const employee = await getEmployeeContext(ctx);

  return prisma.$transaction(async (tx) => {
    const sourceCategories = await tx.workCategory.findMany({
      where: {
        tenantId: ctx.tenantId,
        workspaceProjectId: data.sourceProjectId,
        id: { in: data.categoryIds },
        archivedAt: null
      },
      select: { id: true, name: true, categoryColor: true, categoryType: true, description: true, shareWithDirectReports: true },
      orderBy: { name: 'asc' }
    });
    const existingCategories = await tx.workCategory.findMany({
      where: { tenantId: ctx.tenantId, workspaceProjectId: projectId },
      select: { name: true }
    });
    const existingNames = new Set(existingCategories.map((category) => category.name.toLocaleLowerCase()));
    const skippedNames: string[] = [];
    const categoriesToCreate = sourceCategories.filter((category) => {
      const normalizedName = category.name.toLocaleLowerCase();
      if (existingNames.has(normalizedName)) {
        skippedNames.push(category.name);
        return false;
      }
      existingNames.add(normalizedName);
      return true;
    });

    if (categoriesToCreate.length > 0) {
      await tx.workCategory.createMany({
        data: categoriesToCreate.map((category) => ({
          tenantId: ctx.tenantId,
          workspaceProjectId: projectId,
          name: category.name,
          categoryColor: category.categoryColor,
          categoryType: category.categoryType,
          description: category.description,
          shareWithDirectReports: category.shareWithDirectReports,
          createdByMembershipId: ctx.membershipId,
          createdByEmployeeId: employee?.id ?? targetProject.managerEmployeeId
        }))
      });
    }

    return { createdCount: categoriesToCreate.length, skippedNames, requestedCount: data.categoryIds.length };
  });
};

export const createWorkspaceProjectCategory = async (projectId: string, input: unknown, ctx: TenantScopedSession) => {
  const canManageCategories = await getProjectCategoryManagerAccess(projectId, ctx); if (!canManageCategories) throw new ForbiddenError('Category management permission is required'); const project = await getManagedProject(projectId, ctx); const data = categoryInput.parse(input); const employee = await getEmployeeContext(ctx);
  const duplicate = await prisma.workCategory.findFirst({ where: { tenantId: ctx.tenantId, workspaceProjectId: project.id, name: { equals: data.name, mode: 'insensitive' } } });
  if (duplicate) throw new ConflictError('Category name already exists');
  return prisma.workCategory.create({ data: { tenantId: ctx.tenantId, name: data.name, categoryColor: data.categoryColor, categoryType: data.categoryType, description: data.description ?? null, shareWithDirectReports: data.shareWithDirectReports ?? false, createdByMembershipId: ctx.membershipId, createdByEmployeeId: employee?.id ?? project.managerEmployeeId, workspaceProjectId: project.id } as never });
};

export const updateWorkspaceProjectCategory = async (projectId: string, categoryId: string, input: unknown, ctx: TenantScopedSession) => {
  if (!await getProjectCategoryManagerAccess(projectId, ctx)) throw new ForbiddenError('Category management permission is required'); const data = categoryInput.partial().parse(input); const category = await prisma.workCategory.findFirst({ where: { id: categoryId, tenantId: ctx.tenantId, workspaceProjectId: projectId, archivedAt: null } }); if (!category) throw new NotFoundError('Project category'); return prisma.workCategory.update({ where: { id: categoryId }, data });
};

export const archiveWorkspaceProjectCategory = async (projectId: string, categoryId: string, ctx: TenantScopedSession) => {
  if (!await getProjectCategoryManagerAccess(projectId, ctx)) throw new ForbiddenError('Category management permission is required'); const category = await prisma.workCategory.findFirst({ where: { id: categoryId, tenantId: ctx.tenantId, workspaceProjectId: projectId, archivedAt: null } }); if (!category) throw new NotFoundError('Project category'); const taskCount = await prisma.workTask.count({ where: { tenantId: ctx.tenantId, categoryId } }); if (taskCount > 0) throw new ConflictError('Categories with tasks cannot be archived'); return prisma.workCategory.update({ where: { id: categoryId }, data: { archivedAt: new Date(), status: 'archived' } });
};
