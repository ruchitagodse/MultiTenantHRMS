import { HolidayScope, HolidayType } from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError } from '@/shared/errors';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { listEssAnnouncements } from '@/modules/announcements';
import {
  getManagerTeamAttendanceSummary,
  getTodayAttendance
} from '@/modules/attendance';
import {
  getEmployeeLeaveWorkspaceState,
  getEmployeePendingLeaveCount,
  getManagerApprovalWorkspace
} from '@/modules/leave';
import { resolveWorkScheduleForEmployee } from '@/modules/work-schedules';
import {
  listEssEmployeeDocuments,
  listEssEmployeePayslips
} from '@/modules/employees';
import { getEssBirthdaySummary, type BirthdaySummary } from '@/modules/birthdays';
import { listEssEmployeePerformanceReviews } from '@/modules/performance-settings';

type EmployeePerformanceDashboardPayload = Awaited<
  ReturnType<typeof listEssEmployeePerformanceReviews>
>;

export type EssPortalContext = {
  employeeId: string;
  displayName: string;
  profilePhotoUrl: string | null;
  email: string;
  employeeStatus: string;
  designation: string | null;
  office: string | null;
  departmentId: string | null;
  departmentName: string | null;
  directReportsCount: number;
  isManager: boolean;
};

const resolveEmployeeOfficeName = (employee: {
  office: string | null;
  officeRecord?: {
    name: string;
  } | null;
}) => employee.officeRecord?.name ?? employee.office;

export type EssDashboardData = {
  employee: EssPortalContext;
  schedule: Awaited<ReturnType<typeof resolveWorkScheduleForEmployee>> | null;
  attendance: Awaited<ReturnType<typeof getTodayAttendance>>;
  announcements: {
    unreadCount: number;
    items: Array<{
      id: string;
      title: string;
      subject: string;
      announcementType: string;
      publishedAt: string | null;
      readAt: string | null;
    }>;
  };
  leave: {
    pendingRequests: number;
    balanceDays: number | null;
    label: string;
  };
  nextHoliday: {
    name: string;
    holidayDateKey: string;
    isToday: boolean;
  } | null;
  performanceReview: {
    currentScore: number | null;
    currentBand: string | null;
    currentBandColor: string | null;
    assignedCount: number;
    pendingCount: number;
    employeeCompletedCount: number;
    averageScore: number | null;
    latestReviewId: string | null;
    trendSeries: EmployeePerformanceDashboardPayload['trendSeries'];
  };
  managerActions: {
    pendingLeaveApprovals: number;
    reviewsToConduct: number;
  } | null;
  birthdays: BirthdaySummary;
  team: Awaited<ReturnType<typeof getManagerTeamAttendanceSummary>>;
};

export type EssHolidayRecord = {
  id: string;
  name: string;
  holidayDate: string;
  holidayDateKey: string;
  scope: HolidayScope;
  holidayType: HolidayType;
  departmentId: string | null;
  departmentName: string | null;
  appliesToEmployeeDepartment: boolean;
  isToday: boolean;
  isUpcoming: boolean;
};

export type EssHolidayPageData = {
  employee: EssPortalContext;
  holidays: EssHolidayRecord[];
  summary: {
    totalVisible: number;
    tenantWide: number;
    departmentScoped: number;
    nextHoliday: EssHolidayRecord | null;
  };
};

export type EssProfileData = {
  profile: {
    employeeId: string;
    displayName: string;
    profilePhotoUrl: string | null;
    firstName: string | null;
    lastName: string | null;
    email: string;
    phone: string | null;
    currentAddress: {
      streetName: string | null;
      landmark: string | null;
      city: string | null;
      district: string | null;
      state: string | null;
      postalCode: string | null;
      country: string | null;
    };
    commuteAddress: {
      streetName: string | null;
      landmark: string | null;
      city: string | null;
      district: string | null;
      state: string | null;
      postalCode: string | null;
      country: string | null;
    };
    commuteSameAsCurrent: boolean;
    dateOfBirth: string | null;
    gender: string | null;
    timezone: string | null;
    designation: string | null;
    departmentName: string | null;
    office: string | null;
    lineManagerName: string | null;
    employeeCode: string | null;
    joinDate: string | null;
    tenureLabel: string | null;
    employmentStatus: string;
    employeeStatus: string;
    workMode: string | null;
    standardWorkingDays: number | null;
  };
  schedule: Awaited<ReturnType<typeof resolveWorkScheduleForEmployee>> | null;
  documents: Array<{
    id: string;
    title: string;
    fileName: string | null;
    fileUrl: string;
    version: number;
    acknowledgementRequired: boolean;
    acknowledgementStatus: 'not_required' | 'pending' | 'acknowledged';
    acknowledgedAt: string | null;
    createdAt: string;
    category: {
      id: string;
      name: string;
    };
    attachments: Array<{
      id: string;
      fileName: string | null;
      fileUrl: string;
    }>;
  }>;
  payslips: Array<{
    id: string;
    payMonth: number;
    payYear: number;
    title: string;
    fileName: string | null;
    fileUrl: string;
    createdAt: string;
  }>;
};

const toSentenceCase = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const formatDate = (value: Date | null) => (value ? value.toISOString() : null);

const calculateTenure = (joinDate: Date | null) => {
  if (!joinDate) {
    return null;
  }

  const now = new Date();
  let years = now.getUTCFullYear() - joinDate.getUTCFullYear();
  let months = now.getUTCMonth() - joinDate.getUTCMonth();

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years <= 0) {
    return `${String(months || 1)} month${months === 1 ? '' : 's'}`;
  }

  return `${String(years)} year${years === 1 ? '' : 's'}${
    months ? ` ${String(months)} month${months === 1 ? '' : 's'}` : ''
  }`;
};

const emptyBirthdaySummary: BirthdaySummary = {
  settings: {
    enabled: false,
    employeeVisibility: 'hidden',
    hrVisibilityEnabled: false,
    upcomingDays: 30,
    inAppNotificationsEnabled: false,
    emailGreetingsEnabled: false,
    timezone: 'Asia/Calcutta'
  },
  today: [],
  upcoming: [],
  anniversariesToday: [],
  anniversariesUpcoming: [],
  eventsToday: [],
  eventsUpcoming: [],
  currentEmployeeBirthday: null,
  currentEmployeeAnniversary: null,
  receivedWishes: [],
  receivedAnniversaryWishes: []
};

const formatAddressParts  = (fields: {
  streetName: string | null;
  landmark: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
}) => ({
  streetName: fields.streetName,
  landmark: fields.landmark,
  city: fields.city,
  district: fields.district,
  state: fields.state,
  postalCode: fields.postalCode,
  country: fields.country
});

const getEssEmployeeRecord = async (session: TenantScopedSession) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    include: {
      officeRecord: {
        select: {
          name: true
        }
      },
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
      },
      personalDetails: true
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
    profilePhotoUrl: employee.profilePhotoUrl,
    email: employee.email,
    employeeStatus: employee.employeeStatus,
    designation: employee.designation,
    office: resolveEmployeeOfficeName(employee),
    departmentId: employee.departmentId,
    departmentName: employee.department?.name ?? null,
    directReportsCount,
    isManager: directReportsCount > 0
  };
};

export const getEssDashboardData = async (
  session: TenantScopedSession
): Promise<EssDashboardData> => {
  const employee = await getEssPortalContext(session);
  const todayKey = new Date().toISOString().slice(0, 10);
  const startOfTodayUtc = new Date(`${todayKey}T00:00:00.000Z`);
  const [
    schedule,
    attendance,
    pendingRequests,
    leaveBalanceDays,
    nextHolidayRecord,
    pendingLeaveApprovals,
    team,
    announcements,
    birthdays,
    performanceReviews
  ] = await Promise.all([
    resolveWorkScheduleForEmployee(employee.employeeId, new Date(), session).catch(() => null),
    getTodayAttendance(session),
    getEmployeePendingLeaveCount(session.tenantId, session.membershipId),
    getEmployeeLeaveWorkspaceState(session.tenantId, session)
      .then((workspace) => workspace.balance.availablePaid)
      .catch(() => null),
    prisma.holiday
      .findFirst({
        where: {
          tenantId: session.tenantId,
          holidayDate: { gte: startOfTodayUtc },
          OR: [
            { scope: HolidayScope.tenant, departmentId: null },
            ...(employee.departmentId
              ? [
                  {
                    scope: HolidayScope.department,
                    departmentId: employee.departmentId
                  }
                ]
              : [])
          ]
        },
        orderBy: { holidayDate: 'asc' }
      })
      .catch(() => null),
    employee.isManager
      ? getManagerApprovalWorkspace(session.tenantId, session)
          .then((workspace) => workspace.summary.pendingCount)
          .catch(() => 0)
      : Promise.resolve(0),
    employee.isManager ? getManagerTeamAttendanceSummary(session) : Promise.resolve(null),
    listEssAnnouncements(
      {
        tenantId: session.tenantId,
        page: 1,
        pageSize: 4
      },
      session
    ).catch(() => ({
      announcements: [],
      unreadCount: 0
    })),
    getEssBirthdaySummary(session.tenantId, session).catch(() => emptyBirthdaySummary),
    listEssEmployeePerformanceReviews(
      {
        tenantId: session.tenantId
      },
      session
    ).catch(() => ({
      actorEmployee: {
        id: employee.employeeId,
        displayName: employee.displayName,
        employeeCode: null,
        email: employee.email,
        designation: employee.designation
      },
      summary: {
        assignedReviews: 0,
        employeeCompleted: 0,
        employeePending: 0,
        averageScore: null
      },
      seriesOptions: [],
      trendSeries: [],
      performanceReviews: []
    }))
  ]);

  const latestFinalizedReview =
    performanceReviews.performanceReviews.find(
      (review) => review.workflowStatus === 'finalized' && review.finalScore !== null
    ) ?? null;
  const pendingPerformanceReviewCount = performanceReviews.performanceReviews.filter(
    (review) => review.currentStageRole === 'employee'
  ).length;
  const managerReviewsToConduct = performanceReviews.performanceReviews.filter(
    (review) => review.currentStageRole === 'manager'
  ).length;

  return {
    employee,
    schedule,
    attendance,
    announcements: {
      unreadCount: announcements.unreadCount,
      items: announcements.announcements.map((item) => ({
        id: item.id,
        title: item.title,
        subject: item.subject,
        announcementType: item.announcementType,
        publishedAt: item.publishedAt,
        readAt: item.readAt ?? null
      }))
    },
    leave: {
      pendingRequests,
      balanceDays: leaveBalanceDays,
      label:
        pendingRequests > 0
          ? 'Pending leave requests are waiting for review.'
          : 'No pending leave requests right now.'
    },
    nextHoliday: nextHolidayRecord
      ? {
          name: nextHolidayRecord.name,
          holidayDateKey: nextHolidayRecord.holidayDate.toISOString().slice(0, 10),
          isToday: nextHolidayRecord.holidayDate.toISOString().slice(0, 10) === todayKey
        }
      : null,
    performanceReview: {
      currentScore: latestFinalizedReview?.finalScore ?? null,
      currentBand: latestFinalizedReview?.finalScoreBand?.label ?? null,
      currentBandColor: latestFinalizedReview?.finalScoreBand?.color ?? null,
      assignedCount: performanceReviews.summary.assignedReviews,
      pendingCount: pendingPerformanceReviewCount,
      employeeCompletedCount: performanceReviews.summary.employeeCompleted,
      averageScore: performanceReviews.summary.averageScore,
      latestReviewId: latestFinalizedReview?.id ?? null,
      trendSeries: performanceReviews.trendSeries
    },
    managerActions: employee.isManager
      ? {
          pendingLeaveApprovals,
          reviewsToConduct: managerReviewsToConduct
        }
      : null,
    birthdays,
    team
  };
};

export const getEssHolidayPageData = async (
  session: TenantScopedSession
): Promise<EssHolidayPageData> => {
  const employee = await getEssPortalContext(session);
  const todayKey = new Date().toISOString().slice(0, 10);

  const holidays = await prisma.holiday.findMany({
    where: {
      tenantId: session.tenantId,
      OR: [
        {
          scope: HolidayScope.tenant,
          departmentId: null
        },
        ...(employee.departmentId
          ? [
              {
                scope: HolidayScope.department,
                departmentId: employee.departmentId
              }
            ]
          : [])
      ]
    },
    include: {
      department: {
        select: {
          id: true,
          name: true
        }
      }
    },
    orderBy: [{ holidayDate: 'asc' }, { scope: 'asc' }, { name: 'asc' }]
  });

  const holidayRecords = holidays.map((holiday) => {
    const holidayDateKey = holiday.holidayDate.toISOString().slice(0, 10);
    return {
      id: holiday.id,
      name: holiday.name,
      holidayDate: holiday.holidayDate.toISOString(),
      holidayDateKey,
      scope: holiday.scope,
      holidayType: holiday.holidayType,
      departmentId: holiday.departmentId,
      departmentName: holiday.department?.name ?? null,
      appliesToEmployeeDepartment:
        holiday.scope === HolidayScope.department && holiday.departmentId === employee.departmentId,
      isToday: holidayDateKey === todayKey,
      isUpcoming: holidayDateKey >= todayKey
    };
  });

  const nextHoliday = holidayRecords.find((holiday) => holiday.isUpcoming) ?? null;

  return {
    employee,
    holidays: holidayRecords,
    summary: {
      totalVisible: holidayRecords.length,
      tenantWide: holidayRecords.filter((holiday) => holiday.scope === HolidayScope.tenant).length,
      departmentScoped: holidayRecords.filter((holiday) => holiday.scope === HolidayScope.department).length,
      nextHoliday
    }
  };
};

export const getEssProfileData = async (
  session: TenantScopedSession
): Promise<EssProfileData> => {
  const employee = await getEssEmployeeRecord(session);
  const [schedule, documents, payslips] = await Promise.all([
    resolveWorkScheduleForEmployee(employee.id, new Date(), session).catch(() => null),
    listEssEmployeeDocuments(session),
    listEssEmployeePayslips(session)
  ]);

  return {
    profile: {
      employeeId: employee.id,
      displayName: employee.displayName,
      profilePhotoUrl: employee.profilePhotoUrl,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: employee.email,
      phone: employee.personalDetails?.phone ?? null,
      currentAddress: formatAddressParts({
        streetName: employee.personalDetails?.currentAddressStreetName ?? null,
        landmark: employee.personalDetails?.currentAddressLandmark ?? null,
        city: employee.personalDetails?.currentAddressCity ?? null,
        district: employee.personalDetails?.currentAddressDistrict ?? null,
        state: employee.personalDetails?.currentAddressState ?? null,
        postalCode: employee.personalDetails?.currentAddressPostalCode ?? null,
        country: employee.personalDetails?.currentAddressCountry ?? null
      }),
      commuteAddress: formatAddressParts({
        streetName: employee.personalDetails?.commuteAddressStreetName ?? null,
        landmark: employee.personalDetails?.commuteAddressLandmark ?? null,
        city: employee.personalDetails?.commuteAddressCity ?? null,
        district: employee.personalDetails?.commuteAddressDistrict ?? null,
        state: employee.personalDetails?.commuteAddressState ?? null,
        postalCode: employee.personalDetails?.commuteAddressPostalCode ?? null,
        country: employee.personalDetails?.commuteAddressCountry ?? null
      }),
      commuteSameAsCurrent: employee.personalDetails?.commuteAddressSameAsCurrent ?? true,
      dateOfBirth: formatDate(employee.personalDetails?.dateOfBirth ?? null),
      gender: employee.personalDetails?.gender
        ? toSentenceCase(employee.personalDetails.gender)
        : null,
      timezone: employee.timezone,
      designation: employee.designation,
      departmentName: employee.department?.name ?? null,
      office: resolveEmployeeOfficeName(employee),
      lineManagerName: employee.lineManagerName,
      employeeCode: employee.employeeCode,
      joinDate: formatDate(employee.joinDate),
      tenureLabel: calculateTenure(employee.joinDate),
      employmentStatus: toSentenceCase(employee.employmentStatus),
      employeeStatus: toSentenceCase(employee.employeeStatus),
      workMode: employee.workMode ? toSentenceCase(employee.workMode) : null,
      standardWorkingDays: employee.standardWorkingDays
    },
    schedule,
    documents: documents.map((document) => ({
      id: document.id,
      title: document.title,
      fileName: document.fileName,
      fileUrl: document.fileUrl,
      version: document.version,
      acknowledgementRequired: document.acknowledgementRequired,
      acknowledgementStatus: document.acknowledgementStatus,
      acknowledgedAt: document.acknowledgedAt,
      createdAt: document.createdAt,
      category: {
        id: document.category.id,
        name: document.category.name
      },
      attachments: document.attachments
    })),
    payslips: payslips.map((payslip) => ({
      id: payslip.id,
      payMonth: payslip.payMonth,
      payYear: payslip.payYear,
      title: payslip.title,
      fileName: payslip.fileName,
      fileUrl: payslip.fileUrl,
      createdAt: payslip.createdAt.toISOString()
    }))
  };
};

