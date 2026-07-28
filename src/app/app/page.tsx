import { headers } from 'next/headers';
import { MembershipStatus, PayrollPeriodStatus } from '@prisma/client';
import { WorkDashboard } from '@/components/tenant/work-dashboard';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listAnnouncements } from '@/modules/announcements';
import { getTenantAttendanceWorkspaceData } from '@/modules/attendance';
import { getUnreadNotificationCount } from '@/modules/notifications';
import { getTenantById } from '@/modules/tenant-resolution';
import { prisma } from '@/shared/db/prisma';

const TODAY = new Date('2026-07-28T00:00:00.000Z');
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const clampProgress = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const actionablePayrollStatuses = new Set<PayrollPeriodStatus>([
  PayrollPeriodStatus.open,
  PayrollPeriodStatus.attendance_frozen,
  PayrollPeriodStatus.input_frozen,
  PayrollPeriodStatus.draft_calculated
]);

const formatPercent = (value: number) => `${value.toFixed(1)}%`;

const formatCompactDate = (value: Date) =>
  new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(value);

const formatRelativeTime = (value: Date) => {
  const diffMs = TODAY.getTime() - value.getTime();
  const diffDays = Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));

  if (diffDays === 0) {
    return 'Today';
  }

  if (diffDays === 1) {
    return '1 day ago';
  }

  if (diffDays < 30) {
    return `${String(diffDays)} days ago`;
  }

  const diffMonths = Math.floor(diffDays / 30);
  return diffMonths <= 1 ? '1 month ago' : `${String(diffMonths)} months ago`;
};

const nextOccurrenceWithinWindow = (
  date: Date | null | undefined,
  windowMs: number
) => {
  if (!date) {
    return false;
  }

  const nextOccurrence = new Date(
    Date.UTC(
      TODAY.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );

  if (nextOccurrence.getTime() < TODAY.getTime()) {
    nextOccurrence.setUTCFullYear(nextOccurrence.getUTCFullYear() + 1);
  }

  return nextOccurrence.getTime() - TODAY.getTime() <= windowMs;
};

export default async function TenantAppPage() {
  const requestHeaders = await headers();
  const hostLabel = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? '';
  const session = assertTenantSession(await getCurrentServerSession());
  const tenant = await getTenantById(session.tenantId);

  const [
    attendanceData,
    announcementsData,
    unreadNotificationCount,
    employees,
    memberships,
    departments,
    documents,
    payrollPeriods,
    helpdeskTickets,
    holidays
  ] = await Promise.all([
    getTenantAttendanceWorkspaceData(session),
    listAnnouncements(
      {
        tenantId: session.tenantId,
        page: 1,
        pageSize: 3
      },
      session
    ),
    getUnreadNotificationCount(session.tenantId, session),
    prisma.employee.findMany({
      where: {
        tenantId: session.tenantId
      },
      select: {
        id: true,
        membershipId: true,
        departmentId: true,
        designation: true,
        joinDate: true,
        employeeStatus: true,
        employmentStatus: true,
        personalDetails: {
          select: {
            dateOfBirth: true
          }
        }
      }
    }),
    prisma.membership.findMany({
      where: {
        tenantId: session.tenantId
      },
      select: {
        status: true
      }
    }),
    prisma.department.findMany({
      where: {
        tenantId: session.tenantId
      },
      select: {
        code: true,
        status: true
      }
    }),
    prisma.tenantDocument.findMany({
      where: {
        tenantId: session.tenantId,
        archivedAt: null
      },
      select: {
        visibleToEmployee: true
      }
    }),
    prisma.payrollPeriod.findMany({
      where: {
        tenantId: session.tenantId
      },
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }],
      select: {
        id: true,
        periodLabel: true,
        startDate: true,
        endDate: true,
        status: true
      }
    }),
    prisma.helpdeskTicket.findMany({
      where: {
        tenantId: session.tenantId
      },
      select: {
        status: true,
        updatedAt: true,
        closedAt: true
      }
    }),
    prisma.holiday.findMany({
      where: {
        tenantId: session.tenantId,
        holidayDate: {
          gte: TODAY,
          lte: new Date(TODAY.getTime() + THIRTY_DAYS_MS)
        }
      },
      select: {
        id: true
      }
    })
  ]);

  const totalEmployees = employees.length;
  const activeEmployees = employees.filter((employee) => employee.employmentStatus === 'active');
  const inactiveEmployees = employees.filter((employee) => employee.employmentStatus !== 'active').length;
  const missingProfileDataCount = employees.filter(
    (employee) => !employee.departmentId || !employee.designation || !employee.joinDate
  ).length;

  const activeAccounts = memberships.filter((membership) => membership.status === MembershipStatus.active).length;
  const accessPendingCount =
    memberships.filter((membership) => membership.status !== MembershipStatus.active).length +
    employees.filter((employee) => !employee.membershipId).length;

  const activeDepartments = departments.filter((department) => department.status === 'active').length;
  const missingDepartmentCodes = departments.filter((department) => !department.code).length;
  const archivedDepartments = departments.filter((department) => department.status === 'archived').length;

  const visiblePolicies = documents.filter((document) => document.visibleToEmployee).length;
  const internalPolicies = documents.length - visiblePolicies;

  const todayPresentCount = attendanceData.reports.filter((report) =>
    ['full_day', 'half_day', 'short_day', 'present', 'logged_in'].includes(report.attendanceState)
  ).length;
  const todayOnLeaveCount = attendanceData.reports.filter(
    (report) => report.attendanceState === 'on_leave'
  ).length;
  const todayMissingCount = attendanceData.summary.pendingCount;
  const pendingAttendanceCorrections = await prisma.attendanceCorrectionRequest.count({
    where: {
      tenantId: session.tenantId,
      status: 'pending'
    }
  });
  const pendingLeaveApprovals = await prisma.leaveRequest.count({
    where: {
      tenantId: session.tenantId,
      status: 'pending'
    }
  });

  const openHelpdeskTickets = helpdeskTickets.filter((ticket) =>
    ticket.status === 'new' || ticket.status === 'open'
  ).length;
  const inProgressHelpdeskTickets = helpdeskTickets.filter(
    (ticket) => ticket.status === 'in_progress'
  ).length;
  const resolvedTodayCount = helpdeskTickets.filter((ticket) => {
    if (!ticket.closedAt) {
      return false;
    }

    return formatCompactDate(ticket.closedAt) === formatCompactDate(TODAY);
  }).length;

  const currentPayrollPeriod = payrollPeriods[0] ?? null;
  const activeSalaryAssignmentEmployees = currentPayrollPeriod
    ? new Set(
        (
          await prisma.employeeSalaryAssignment.findMany({
            where: {
              tenantId: session.tenantId,
              isActive: true,
              effectiveFrom: {
                lte: currentPayrollPeriod.endDate
              },
              OR: [
                {
                  effectiveTo: null
                },
                {
                  effectiveTo: {
                    gte: currentPayrollPeriod.endDate
                  }
                }
              ]
            },
            select: {
              employeeId: true
            }
          })
        ).map((assignment) => assignment.employeeId)
      )
    : new Set<string>();
  const missingPayrollSetupCount = currentPayrollPeriod
    ? activeEmployees.filter((employee) => !activeSalaryAssignmentEmployees.has(employee.id)).length
    : activeEmployees.length;

  const birthdayCount = activeEmployees.filter((employee) =>
    nextOccurrenceWithinWindow(employee.personalDetails?.dateOfBirth, SEVEN_DAYS_MS)
  ).length;
  const anniversaryCount = activeEmployees.filter((employee) =>
    nextOccurrenceWithinWindow(employee.joinDate, SEVEN_DAYS_MS)
  ).length;
  const scheduledAnnouncementsCount = await prisma.announcement.count({
    where: {
      tenantId: session.tenantId,
      status: 'scheduled',
      publishAt: {
        gte: TODAY,
        lte: new Date(TODAY.getTime() + SEVEN_DAYS_MS)
      },
      deletedAt: null
    }
  });
  const importantDatesCount = payrollPeriods.filter((period) => {
    if (!actionablePayrollStatuses.has(period.status)) {
      return false;
    }

    return period.endDate.getTime() - TODAY.getTime() <= THIRTY_DAYS_MS;
  }).length;

  const attendanceRate =
    attendanceData.summary.employeeCount > 0
      ? (attendanceData.summary.markedCount / attendanceData.summary.employeeCount) * 100
      : 0;
  const leaveLoad =
    totalEmployees > 0 ? (todayOnLeaveCount / totalEmployees) * 100 : 0;
  const activeNowRate =
    totalEmployees > 0 ? (attendanceData.summary.activeCount / totalEmployees) * 100 : 0;
  const missingLogRate =
    totalEmployees > 0 ? (todayMissingCount / totalEmployees) * 100 : 0;

  const payrollReadinessStatus =
    missingPayrollSetupCount === 0 &&
    currentPayrollPeriod &&
    currentPayrollPeriod.status !== PayrollPeriodStatus.open
      ? 'Ready'
      : 'Not ready';

  return (
    <WorkDashboard
      kpis={[
        {
          label: 'Total employees',
          value: totalEmployees,
          hint: 'Current employee roster',
          href: '/app/employees',
          tone: 'blue'
        },
        {
          label: 'Present today',
          value: todayPresentCount,
          hint: totalEmployees > 0 ? `${formatPercent((todayPresentCount / totalEmployees) * 100)} of total` : 'No employees yet',
          href: '/app/attendance',
          tone: 'green'
        },
        {
          label: 'Absent / on leave',
          value: todayMissingCount + todayOnLeaveCount,
          hint: `${todayOnLeaveCount} on leave today`,
          href: '/app/leave',
          tone: 'orange'
        },
        {
          label: 'Pending attendance corrections',
          value: pendingAttendanceCorrections,
          hint: 'Needs review',
          href: '/app/attendance/corrections',
          tone: 'purple'
        },
        {
          label: 'Pending leave approvals',
          value: pendingLeaveApprovals,
          hint: 'Awaiting action',
          href: '/app/leave',
          tone: 'amber'
        },
        {
          label: 'Open helpdesk tickets',
          value: openHelpdeskTickets + inProgressHelpdeskTickets,
          hint: 'Requires attention',
          href: '/app/helpdesk',
          tone: 'red'
        },
        {
          label: 'Upcoming birthdays / anniversaries',
          value: birthdayCount + anniversaryCount,
          hint: 'Next 7 days',
          href: '/app/employees/birthdays',
          tone: 'teal'
        }
      ]}
      actionItems={[
        {
          label: 'Leave approvals',
          count: pendingLeaveApprovals,
          priority: pendingLeaveApprovals > 0 ? 'high' : 'normal',
          href: '/app/leave'
        },
        {
          label: 'Attendance corrections to review',
          count: pendingAttendanceCorrections,
          priority: pendingAttendanceCorrections > 0 ? 'high' : 'normal',
          href: '/app/attendance/corrections'
        },
        {
          label: 'Incomplete attendance days',
          count: todayMissingCount,
          priority: todayMissingCount > 0 ? 'high' : 'normal',
          href: '/app/attendance'
        },
        {
          label: 'Payroll blockers',
          count: missingPayrollSetupCount,
          priority: missingPayrollSetupCount > 0 ? 'high' : 'normal',
          href: '/app/settings/payroll'
        },
        {
          label: 'Internal-only policies',
          count: internalPolicies,
          priority: internalPolicies > 0 ? 'medium' : 'normal',
          href: '/app/documents'
        },
        {
          label: 'Unresolved helpdesk tickets',
          count: openHelpdeskTickets + inProgressHelpdeskTickets,
          priority: openHelpdeskTickets + inProgressHelpdeskTickets > 0 ? 'medium' : 'normal',
          href: '/app/helpdesk'
        }
      ]}
      employeeSnapshot={{
        title: 'Employees',
        value: totalEmployees,
        meta: [`${String(inactiveEmployees)} inactive`, `${String(missingProfileDataCount)} missing profile data`],
        href: '/app/employees'
      }}
      accessSnapshot={{
        title: 'User access',
        value: activeAccounts,
        meta: [`${String(accessPendingCount)} access pending`, `${String(hostLabel || tenant?.subdomain || 'workspace')} workspace access`],
        href: '/app/users'
      }}
      departmentSnapshot={{
        title: 'Departments',
        value: activeDepartments,
        meta: [`${String(missingDepartmentCodes)} without code`, `${String(archivedDepartments)} archived`],
        href: '/app/settings/departments'
      }}
      policySnapshot={{
        title: 'HR policies',
        value: documents.length,
        meta: [`${String(visiblePolicies)} visible to employees`, `${String(internalPolicies)} internal only`],
        href: '/app/documents'
      }}
      attendanceLeaveHealth={[
        {
          label: 'Attendance rate',
          value: formatPercent(attendanceRate),
          progress: clampProgress(attendanceRate),
          tone: 'green',
          href: '/app/attendance'
        },
        {
          label: 'Active now',
          value: String(attendanceData.summary.activeCount),
          progress: clampProgress(activeNowRate),
          tone: 'orange',
          href: '/app/attendance'
        },
        {
          label: 'Attendance corrections',
          value: String(pendingAttendanceCorrections),
          progress: clampProgress(totalEmployees > 0 ? (pendingAttendanceCorrections / totalEmployees) * 100 : 0),
          tone: 'purple',
          href: '/app/attendance/corrections'
        },
        {
          label: 'Current leave load',
          value: formatPercent(leaveLoad),
          progress: clampProgress(leaveLoad),
          tone: 'blue',
          href: '/app/leave'
        },
        {
          label: 'Employees with missing logs',
          value: String(todayMissingCount),
          progress: clampProgress(missingLogRate),
          tone: 'red',
          href: '/app/attendance'
        }
      ]}
      payrollReadiness={{
        periodLabel: currentPayrollPeriod?.periodLabel ?? 'No period',
        periodRangeLabel: currentPayrollPeriod
          ? `${formatCompactDate(currentPayrollPeriod.startDate)} - ${formatCompactDate(currentPayrollPeriod.endDate)}`
          : 'No payroll period configured',
        attendanceFrozen: Boolean(
          currentPayrollPeriod && currentPayrollPeriod.status !== PayrollPeriodStatus.open
        ),
        missingSetupCount: missingPayrollSetupCount,
        statusLabel: payrollReadinessStatus
      }}
      announcements={announcementsData.announcements.map((announcement) => ({
        id: announcement.id,
        title: announcement.title,
        meta: `${formatRelativeTime(new Date(announcement.updatedAt))}`
      }))}
      notificationSummary={{
        unreadCount: unreadNotificationCount
      }}
      helpdeskSummary={{
        open: openHelpdeskTickets,
        inProgress: inProgressHelpdeskTickets,
        resolvedToday: resolvedTodayCount
      }}
      upcomingEvents={[
        {
          label: 'Birthdays',
          count: birthdayCount,
          hint: 'Next 7 days'
        },
        {
          label: 'Work anniversaries',
          count: anniversaryCount,
          hint: 'Next 7 days'
        },
        {
          label: 'Holidays',
          count: holidays.length,
          hint: 'Next 30 days'
        },
        {
          label: 'Scheduled announcements',
          count: scheduledAnnouncementsCount,
          hint: 'Next 7 days'
        },
        {
          label: 'Important dates',
          count: importantDatesCount,
          hint: 'Payroll timeline'
        }
      ]}
    />
  );
}
