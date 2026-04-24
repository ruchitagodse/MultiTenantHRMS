import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError } from '@/shared/errors';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import {
  getManagerTeamAttendanceSummary,
  getTodayAttendance
} from '@/modules/attendance';
import { getEmployeePendingLeaveCount } from '@/modules/leave';
import { resolveWorkScheduleForEmployee } from '@/modules/work-schedules';

export type EssPortalContext = {
  employeeId: string;
  displayName: string;
  email: string;
  employeeStatus: string;
  designation: string | null;
  office: string | null;
  departmentName: string | null;
  directReportsCount: number;
  isManager: boolean;
};

export type EssDashboardData = {
  employee: EssPortalContext;
  schedule: Awaited<ReturnType<typeof resolveWorkScheduleForEmployee>> | null;
  attendance: Awaited<ReturnType<typeof getTodayAttendance>>;
  leave: {
    pendingRequests: number;
    label: string;
  };
  team: Awaited<ReturnType<typeof getManagerTeamAttendanceSummary>>;
};

const getEssEmployeeRecord = async (session: TenantScopedSession) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    include: {
      department: {
        select: {
          name: true
        }
      },
      directReports: {
        where: {
          employmentStatus: {
            not: 'terminated'
          }
        },
        select: {
          id: true
        }
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  if (employee.employmentStatus === 'terminated') {
    throw new ForbiddenError('Terminated employees cannot access the ESS workspace');
  }

  return employee;
};

export const getEssPortalContext = async (
  session: TenantScopedSession
): Promise<EssPortalContext> => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required for ESS workspace');
  }

  const employee = await getEssEmployeeRecord(session);
  const directReportsCount = employee.directReports.length;

  return {
    employeeId: employee.id,
    displayName: employee.displayName,
    email: employee.email,
    employeeStatus: employee.employeeStatus,
    designation: employee.designation,
    office: employee.office,
    departmentName: employee.department?.name ?? null,
    directReportsCount,
    isManager: directReportsCount > 0
  };
};

export const getEssDashboardData = async (
  session: TenantScopedSession
): Promise<EssDashboardData> => {
  const employee = await getEssPortalContext(session);
  const [schedule, attendance, pendingRequests, team] = await Promise.all([
    resolveWorkScheduleForEmployee(employee.employeeId, new Date(), session).catch(() => null),
    getTodayAttendance(session),
    getEmployeePendingLeaveCount(session.tenantId, session.membershipId),
    employee.isManager ? getManagerTeamAttendanceSummary(session) : Promise.resolve(null)
  ]);

  return {
    employee,
    schedule,
    attendance,
    leave: {
      pendingRequests,
      label:
        pendingRequests > 0
          ? 'Pending leave requests are waiting for review.'
          : 'No pending leave requests right now.'
    },
    team
  };
};
