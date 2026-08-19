import { ExitCaseStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError } from '@/shared/errors';
import { isOpenExitCaseStatus } from '@/modules/exit-dashboard/exit-dashboard-rules';

export const exitDashboardFiltersSchema = z.object({
  search: z.string().trim().max(160).optional(),
  departmentId: z.string().min(1).optional(),
  officeId: z.string().min(1).optional(),
  caseOwnerMembershipId: z.string().min(1).optional(),
  exitReason: z.string().trim().min(1).max(160).optional(),
  status: z.nativeEnum(ExitCaseStatus).optional(),
  lwdFrom: z.string().date().or(z.string().datetime()).optional(),
  lwdTo: z.string().date().or(z.string().datetime()).optional()
});

export type ExitDashboardFilters = z.infer<typeof exitDashboardFiltersSchema>;

export const getExitDashboardSummary = async (
  tenantId: string,
  filters: ExitDashboardFilters = {},
  ctx: TenantScopedSession
) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required for Exit dashboard');
  
  const parsed = exitDashboardFiltersSchema.partial().parse(filters);
  const search = parsed.search?.trim();
  const lwdFromDate = parsed.lwdFrom ? new Date(parsed.lwdFrom) : undefined;
  const lwdToDate = parsed.lwdTo ? new Date(parsed.lwdTo) : undefined;

  const whereClause: Prisma.ExitCaseWhereInput = {
    tenantId,
    status: parsed.status,
    caseOwnerMembershipId: parsed.caseOwnerMembershipId,
    exitReason: parsed.exitReason ? { equals: parsed.exitReason, mode: 'insensitive' } : undefined,
    employee: {
      departmentId: parsed.departmentId,
      officeId: parsed.officeId,
      ...(search ? {
        OR: [
          { displayName: { contains: search, mode: 'insensitive' } },
          { employeeCode: { contains: search, mode: 'insensitive' } }
        ]
      } : {})
    },
    confirmedLastWorkingDay: lwdFromDate || lwdToDate ? {
      gte: lwdFromDate,
      lte: lwdToDate
    } : undefined
  };

  const cases = await prisma.exitCase.findMany({
    where: whereClause,
    include: {
      employee: {
        select: {
          displayName: true,
          employeeCode: true
        }
      }
    },
    orderBy: { confirmedLastWorkingDay: 'asc' }
  });

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const active = cases.filter((item) => isOpenExitCaseStatus(item.status));
  const lwd = (item: typeof cases[number]) => item.confirmedLastWorkingDay ? new Date(item.confirmedLastWorkingDay.getFullYear(), item.confirmedLastWorkingDay.getMonth(), item.confirmedLastWorkingDay.getDate()) : null;
  
  const overdue = active.filter((item) => { const value = lwd(item); return value && value < today; });
  const dueToday = active.filter((item) => { const value = lwd(item); return value && value.getTime() === today.getTime(); });
  const upcoming = active.filter((item) => { const value = lwd(item); return value && value > today; });
  
  const statusSplit = Object.fromEntries(
    Object.values(ExitCaseStatus).map((status) => [
      status,
      cases.filter((item) => item.status === status).length
    ])
  );

  return {
    activeCount: active.length,
    completedCount: cases.filter((item) => item.status === ExitCaseStatus.completed).length,
    pendingClearance: active.filter((item) => item.status === 'pending_clearance').length,
    pendingSettlement: active.filter((item) => item.status === 'pending_settlement').length,
    pendingDocuments: active.filter((item) => item.status === 'pending_documents').length,
    upcomingLwdCount: upcoming.length,
    todayLwdCount: dueToday.length,
    overdueLwdCount: overdue.length,
    statusSplit,
    priorityCases: [...overdue, ...active.filter((item) => item.status.startsWith('pending_') && !overdue.includes(item))].slice(0, 10).map((item) => ({
      id: item.id,
      employee: item.employee,
      status: item.status,
      confirmedLastWorkingDay: item.confirmedLastWorkingDay,
      exitReason: item.exitReason
    }))
  };
};

export const getExitDashboardStatusSplit = async (
  tenantId: string,
  filters: ExitDashboardFilters,
  ctx: TenantScopedSession
) => {
  const summary = await getExitDashboardSummary(tenantId, filters, ctx);
  return summary.statusSplit;
};

export const listUpcomingExitDates = async (
  tenantId: string,
  filters: ExitDashboardFilters,
  ctx: TenantScopedSession
) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
  
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cases = await prisma.exitCase.findMany({
    where: {
      tenantId,
      status: { notIn: [ExitCaseStatus.completed, ExitCaseStatus.cancelled] },
      confirmedLastWorkingDay: { gte: today },
      employee: {
        departmentId: filters.departmentId,
        officeId: filters.officeId
      }
    },
    include: { employee: { select: { displayName: true, employeeCode: true } } },
    orderBy: { confirmedLastWorkingDay: 'asc' }
  });
  return cases;
};

export const listOverdueExitActions = async (
  tenantId: string,
  filters: ExitDashboardFilters,
  ctx: TenantScopedSession
) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cases = await prisma.exitCase.findMany({
    where: {
      tenantId,
      status: { notIn: [ExitCaseStatus.completed, ExitCaseStatus.cancelled] },
      confirmedLastWorkingDay: { lt: today },
      employee: {
        departmentId: filters.departmentId,
        officeId: filters.officeId
      }
    },
    include: { employee: { select: { displayName: true, employeeCode: true } } },
    orderBy: { confirmedLastWorkingDay: 'asc' }
  });
  return cases;
};

export const listEscalatedExitCases = async (
  tenantId: string,
  filters: ExitDashboardFilters,
  ctx: TenantScopedSession
) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
  const cases = await prisma.exitCase.findMany({
    where: {
      tenantId,
      status: { notIn: [ExitCaseStatus.completed, ExitCaseStatus.cancelled] },
      employee: {
        departmentId: filters.departmentId,
        officeId: filters.officeId
      },
      OR: [
        { exitReason: { contains: 'absconding', mode: 'insensitive' } },
        { clearance: { status: 'blocked' } }
      ]
    },
    include: { employee: { select: { displayName: true, employeeCode: true } }, clearance: true },
    orderBy: { confirmedLastWorkingDay: 'asc' }
  });
  return cases;
};
