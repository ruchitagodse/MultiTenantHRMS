import { HolidayScope, HolidayType } from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { ForbiddenError, NotFoundError } from '@/shared/errors';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { listEssAnnouncements } from '@/modules/announcements';
import {
  getManagerTeamAttendanceSummary,
  getTodayAttendance
} from '@/modules/attendance';
import { getEmployeePendingLeaveCount } from '@/modules/leave';
import { resolveWorkScheduleForEmployee } from '@/modules/work-schedules';
import {
  listEssEmployeeDocuments,
  listEssEmployeePayslips
} from '@/modules/employees';
import { getEssBirthdaySummary, type BirthdaySummary } from '@/modules/birthdays';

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
    label: string;
  };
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
    address: string | null;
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
    notes: string | null;
    createdAt: string;
    category: {
      id: string;
      name: string;
    };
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

const DEFAULT_PHONE_COUNTRY: CountryCode = 'IN';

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
  currentEmployeeBirthday: null,
  currentEmployeeAnniversary: null,
  receivedWishes: [],
  receivedAnniversaryWishes: []
};

const normalizePhoneValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }

  const parsedPhoneNumber = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : parsePhoneNumberFromString(trimmed, DEFAULT_PHONE_COUNTRY);

  if (!parsedPhoneNumber || !parsedPhoneNumber.isValid()) {
    throw new ForbiddenError('Phone number must include a valid country code and number');
  }

  return parsedPhoneNumber.number;
};

const parseAddressText = (value: string | null | undefined) => {
  const parts = (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  return {
    streetName: parts[0] ?? null,
    landmark: parts[1] ?? null,
    city: parts[2] ?? null,
    state: parts[3] ?? null,
    postalCode: parts[4] ?? null,
    country: parts[5] ?? null
  };
};

const formatAddressText = (fields: {
  streetName: string | null;
  landmark: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
}) =>
  [
    fields.streetName,
    fields.landmark,
    fields.city,
    fields.state,
    fields.postalCode,
    fields.country
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(', ');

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
    profilePhotoUrl: employee.profilePhotoUrl,
    email: employee.email,
    employeeStatus: employee.employeeStatus,
    designation: employee.designation,
    office: employee.office,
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
  const [schedule, attendance, pendingRequests, team, announcements, birthdays] = await Promise.all([
    resolveWorkScheduleForEmployee(employee.employeeId, new Date(), session).catch(() => null),
    getTodayAttendance(session),
    getEmployeePendingLeaveCount(session.tenantId, session.membershipId),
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
    getEssBirthdaySummary(session.tenantId, session).catch(() => emptyBirthdaySummary)
  ]);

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
      label:
        pendingRequests > 0
          ? 'Pending leave requests are waiting for review.'
          : 'No pending leave requests right now.'
    },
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
      phone: employee.phone,
      address: formatAddressText({
        streetName: employee.currentAddressStreetName,
        landmark: employee.currentAddressLandmark,
        city: employee.currentAddressCity,
        state: employee.currentAddressState,
        postalCode: employee.currentAddressPostalCode,
        country: employee.currentAddressCountry
      }),
      dateOfBirth: formatDate(employee.dateOfBirth),
      gender: employee.gender ? toSentenceCase(employee.gender) : null,
      timezone: employee.timezone,
      designation: employee.designation,
      departmentName: employee.department?.name ?? null,
      office: employee.office,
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
      notes: document.notes,
      createdAt: document.createdAt,
      category: {
        id: document.category.id,
        name: document.category.name
      }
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

export const updateEssProfile = async (
  input: {
    phone?: string | null;
    address?: string | null;
  },
  session: TenantScopedSession
): Promise<EssProfileData> => {
  const employee = await getEssEmployeeRecord(session);

  await prisma.employee.update({
    where: {
      id: employee.id
    },
    data: {
      phone: normalizePhoneValue(input.phone),
      ...(() => {
        const parsedAddress = parseAddressText(input.address);
        return {
          currentAddressStreetName: parsedAddress.streetName,
          currentAddressLandmark: parsedAddress.landmark,
          currentAddressCity: parsedAddress.city,
          currentAddressState: parsedAddress.state,
          currentAddressPostalCode: parsedAddress.postalCode,
          currentAddressCountry: parsedAddress.country,
          commuteAddressStreetName: parsedAddress.streetName,
          commuteAddressLandmark: parsedAddress.landmark,
          commuteAddressCity: parsedAddress.city,
          commuteAddressState: parsedAddress.state,
          commuteAddressPostalCode: parsedAddress.postalCode,
          commuteAddressCountry: parsedAddress.country,
          commuteAddressSameAsCurrent: true
        };
      })()
    }
  });

  return getEssProfileData(session);
};
