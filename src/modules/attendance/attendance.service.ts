import {
  AttendanceBreakSource,
  CelebrationEventAudienceScope,
  EmployeeWorkMode,
  WorkScheduleAssigneeType,
  type AttendanceWorkMode,
  type Prisma
} from '@prisma/client';
import { cache } from 'react';
import { calculateLoginLateMinutes, validateLateLoginReason } from './late-login-policy';
import { getAllowedAttendanceWorkModes } from '@/shared/attendance/work-mode';
import { createEmptyAttendanceReportCell, distributeApprovedLeave, summarizeAttendanceAccounting } from './attendance-accounting';
import type { ReportDayOverride } from './attendance-report-store.logic';
import { HolidayType } from '@prisma/client';
import {
  buildHolidayLookupMap,
  buildHolidaySnapshot,
  resolveHolidayLookupMapsForRanges,
  resolveMonthHolidayLookupMap,
  type HolidayRangeRequest,
  type HolidaySnapshot
} from '@/modules/work-schedule-resolution/holiday-resolution.service';
import {
  addUtcDays,
  buildBusinessDateKeysInRange,
  getBusinessDateKey,
  parseBusinessDateKey,
  toBusinessDateReference
} from '@/modules/work-schedule-resolution/business-date';
import {
  buildScheduleResolutionLayers,
  getEmployeeOffice,
  getFormattedWorkSchedule,
  getOccurrenceNumberInMonth,
  getScheduleDaySnapshot,
  getWeekdayFromBusinessDateKey,
  formatMinutesAsHours,
  resolveMonthScheduleContextMap,
  resolveMonthScheduleContextMapsBatch,
  resolveScheduleResolutionForDate,
  type MonthScheduleResolutionRequest,
  type ResolvedMonthScheduleContext,
  type WorkScheduleResolutionSnapshot
} from '@/modules/work-schedule-resolution/schedule-resolution.service';
import { resolveHolidayForDepartment } from '@/modules/holidays';
import type { PlatformAdminSession, TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { writeAuditEvent, type AuditWriterClient } from '@/shared/audit/audit-writer';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { measureAsync } from '@/shared/perf/timing';
import { formatWorkSchedule, resolveWorkScheduleForEmployee } from '@/modules/work-schedules';
import { notifyEvent } from '@/modules/notifications';
import {
  DEVICE_ACCESS_AUDIT_ACTIONS,
  TENANT_ATTENDANCE_AUDIT_ACTIONS,
  type AttendanceAuditEntityType,
  type TenantAttendanceAuditAction,
  type TenantAttendanceAuditEvent,
  tenantAttendanceAuditActionLabels
} from './attendance-audit.types';
import { markAttendanceReportChanged } from './attendance-report-flag';

type EmployeeEssSession = TenantScopedSession & {
  scope: 'tenant';
  role: 'employee';
};

const ATTENDANCE_WORK_MODES = {
  wfo: 'wfo',
  wfh: 'wfh'
} as const satisfies Record<'wfo' | 'wfh', AttendanceWorkMode>;

type EmployeeAttendanceRecord = Awaited<ReturnType<typeof getEmployeeBySession>>;
type AttendanceContext = Awaited<ReturnType<typeof resolveAttendanceContext>>;

type AttendanceResolutionSnapshot = WorkScheduleResolutionSnapshot;

type AttendanceBreakRecord = {
  id: string;
  breakStartAt: Date;
  breakEndAt: Date | null;
  source?: AttendanceBreakSource;
};

type AttendanceBreakSkipLogRecord = {
  id: string;
  scheduledBreakName: string;
  scheduledBreakStartTime: string;
  scheduledBreakEndTime: string;
  reason: string;
  createdAt: Date;
};

type AttendanceSessionRecord = {
  id: string;
  loginAt: Date;
  lateLoginReason?: string | null;
  logoutAt: Date | null;
  breaks: AttendanceBreakRecord[];
  breakSkipLogs?: AttendanceBreakSkipLogRecord[];
};

type AttendanceDayRecord = {
  id: string;
  businessDate: Date;
  businessDateKey: string;
  timezone: string;
  workScheduleName: string | null;
  workScheduleSourceLabel: string | null;
  workScheduleId: string | null;
  workScheduleAssignmentId: string | null;
  workScheduleSource: WorkScheduleAssigneeType | null;
  workMode: AttendanceWorkMode | null;
  workModeChangedAt: Date | null;
  workModeChangedByMembershipId: string | null;
  isHoliday: boolean;
  holidayId: string | null;
  holidayName: string | null;
  createdAt: Date;
  updatedAt: Date;
  sessions: AttendanceSessionRecord[];
};

type AttendanceCorrectionBreakSnapshot = {
  id: string | null;
  breakStartAt: string;
  breakEndAt: string;
};

type AttendanceCorrectionSnapshot = {
  loginAt: string;
  logoutAt: string | null;
  breaks: AttendanceCorrectionBreakSnapshot[];
};

type AttendanceCorrectionRequestRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  attendanceDayId: string;
  attendanceSessionId: string;
  businessDateKey: string;
  originalSnapshot: Prisma.JsonValue;
  requestedSnapshot: Prisma.JsonValue;
  finalSnapshot: Prisma.JsonValue | null;
  employeeReason: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedByMembershipId: string;
  approvedByMembershipId: string | null;
  rejectedByMembershipId: string | null;
  hrRemarks: string | null;
  submittedAt: Date;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  employee: {
    id: string;
    employeeCode: string | null;
    displayName: string;
  };
  submittedBy?: {
    user: {
      displayName: string;
      email: string;
    };
  };
  approvedBy?: {
    user: {
      displayName: string;
      email: string;
    };
  } | null;
  rejectedBy?: {
    user: {
      displayName: string;
      email: string;
    };
  } | null;
};

type AttendanceState = 'not_marked' | 'active_session' | 'on_break' | 'completed';
type AttendanceDayResult = 'not_marked' | 'full_day' | 'half_day' | 'short_day';

type TenantAttendanceStatusKey =
  | 'full_day'
  | 'half_day'
  | 'short_day'
  | 'present'
  | 'logged_in'
  | 'on_leave'
  | 'holiday'
  | 'off_day'
  | 'missed'
  | 'attendance_not_marked';

type TenantAttendanceLiveActivityKey =
  | 'working'
  | 'on_break'
  | 'logged_out'
  | 'not_started'
  | 'on_leave'
  | 'holiday'
  | 'off_day'
  | 'missed';

type AttendanceReportLateMarkPolicy = {
  enabled: boolean;
  graceMinutes: number | null;
  allowedLateMarksPerMonth: number | null;
  penaltyMode: 'lop' | 'lop_half_day' | null;
};

type AttendanceHolidaySnapshot = HolidaySnapshot;


const ensureEmployeeSession = (session: TenantScopedSession): EmployeeEssSession => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required for attendance self-service');
  }

  return session as EmployeeEssSession;
};

const ensureAttendanceCorrectionAuthority = async (
  session: TenantScopedSession,
  targetEmployeeId: string
) => {
  if (session.role !== 'employee') {
    return;
  }

  const actorEmployee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true,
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

  if (!actorEmployee) {
    throw new ForbiddenError('Attendance correction is allowed only for reporting managers');
  }

  const hasAccess = actorEmployee.directReports.some(
    (directReport) => directReport.id === targetEmployeeId
  );

  if (!hasAccess) {
    throw new ForbiddenError('You can correct attendance only for your direct reports');
  }
};

const ensureAttendanceCorrectionReviewAuthority = async (
  session: TenantScopedSession,
  targetEmployeeId: string
) => {
  if (session.role === 'tenant_admin') {
    return;
  }

  const actorEmployee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true,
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

  if (!actorEmployee) {
    throw new ForbiddenError('Attendance correction review is allowed only for tenant admins and reporting managers');
  }

  const hasAccess = actorEmployee.directReports.some(
    (directReport) => directReport.id === targetEmployeeId
  );

  if (!hasAccess) {
    throw new ForbiddenError('You can review attendance corrections only for your direct reports');
  }
};

const getReviewableEmployeeIds = async (session: TenantScopedSession) => {
  if (session.role === 'tenant_admin') {
    return null;
  }

  const actorEmployee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    select: {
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

  if (!actorEmployee?.directReports.length) {
    return [];
  }

  return actorEmployee.directReports.map((employee) => employee.id);
};

const getEmployeeBySession = async (session: EmployeeEssSession) => {
  return getEmployeeBySessionCached(session.tenantId, session.membershipId);
};

const getEmployeeBySessionCached = cache(
  async (tenantId: string, membershipId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId,
      membershipId
    },
    include: {
      department: {
        select: {
          id: true,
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
          id: true,
          displayName: true,
          designation: true,
          officeId: true,
          office: true
        }
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  if (employee.employmentStatus === 'terminated') {
    throw new ForbiddenError('Terminated employees cannot mark attendance');
  }

  return employee;
  }
);

const resolveDailyAttendanceWorkMode = (
  employeeWorkMode: EmployeeWorkMode | null,
  requestedWorkMode?: string | null
): AttendanceWorkMode => {
  const normalizedRequestedMode = requestedWorkMode?.trim().toLowerCase() ?? '';
  const defaultMode =
    employeeWorkMode === EmployeeWorkMode.wfo
      ? ATTENDANCE_WORK_MODES.wfo
      : employeeWorkMode === EmployeeWorkMode.wfh
        ? ATTENDANCE_WORK_MODES.wfh
        : null;

  if (!normalizedRequestedMode && defaultMode) {
    return defaultMode;
  }

  if (
    normalizedRequestedMode !== ATTENDANCE_WORK_MODES.wfo &&
    normalizedRequestedMode !== ATTENDANCE_WORK_MODES.wfh
  ) {
    throw new ValidationError('Select Work from home or Office for today');
  }

  const selectedMode = normalizedRequestedMode as AttendanceWorkMode;

  if (employeeWorkMode === EmployeeWorkMode.wfo && selectedMode !== ATTENDANCE_WORK_MODES.wfo) {
    throw new ValidationError('This employee is assigned to Work from office');
  }

  if (employeeWorkMode === EmployeeWorkMode.wfh && selectedMode !== ATTENDANCE_WORK_MODES.wfh) {
    throw new ValidationError('This employee is assigned to Work from home');
  }

  return selectedMode;
};

const getEmployeeDefaultAttendanceWorkMode = (
  employeeWorkMode: EmployeeWorkMode | null
): AttendanceWorkMode | null =>
  employeeWorkMode === EmployeeWorkMode.wfo
    ? ATTENDANCE_WORK_MODES.wfo
    : employeeWorkMode === EmployeeWorkMode.wfh
      ? ATTENDANCE_WORK_MODES.wfh
      : null;

const toBusinessDate = (businessDateKey: string) =>
  new Date(`${businessDateKey}T00:00:00.000Z`);

// Building an Intl.DateTimeFormat is expensive and these helpers run for every employee-day
// in the monthly report, so build one formatter per timezone and reuse it.
const timezoneOffsetFormatters = new Map<string, Intl.DateTimeFormat>();

const getTimezoneOffsetFormatter = (timeZone: string) => {
  let formatter = timezoneOffsetFormatters.get(timeZone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    timezoneOffsetFormatters.set(timeZone, formatter);
  }

  return formatter;
};

const getTimezoneOffsetMinutes = (date: Date, timeZone: string) => {
  const parts = getTimezoneOffsetFormatter(timeZone).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)])
  );
  const utcAsLocal = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return (utcAsLocal - date.getTime()) / 60000;
};

const localDateTimeToUtc = (businessDateKey: string, time: string, timeZone: string) => {
  const { year, month, day } = parseBusinessDateKey(businessDateKey);
  const [hour, minute] = time.split(':').map((part) => Number(part));
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  const offsetMinutes = getTimezoneOffsetMinutes(utcGuess, timeZone);
  const utcDate = new Date(utcGuess.getTime() - offsetMinutes * 60000);
  const correctedOffsetMinutes = getTimezoneOffsetMinutes(utcDate, timeZone);

  if (correctedOffsetMinutes !== offsetMinutes) {
    return new Date(utcGuess.getTime() - correctedOffsetMinutes * 60000);
  }

  return utcDate;
};

const toBusinessDateEnd = (businessDateKey: string, timeZone: string) => {
  const end = localDateTimeToUtc(businessDateKey, '23:59', timeZone);
  end.setUTCSeconds(59, 999);
  return end;
};

const breaksOverlap = (
  firstStartAt: Date,
  firstEndAt: Date,
  secondStartAt: Date,
  secondEndAt: Date
) => firstStartAt < secondEndAt && secondStartAt < firstEndAt;

const isAttendanceStatusEligibleForLateMark = (state: TenantAttendanceStatusKey) =>
  state === 'full_day';

const resolveAttendanceReportLateMarkPolicy = (input: {
  resolution: AttendanceResolutionSnapshot | null;
  scheduleDay: ReturnType<typeof getScheduleDaySnapshot> | null;
}): AttendanceReportLateMarkPolicy => {
  const { resolution, scheduleDay } = input;

  if (
    !resolution ||
    !scheduleDay ||
    resolution.workSchedule.scheduleType !== 'clock_based' ||
    !scheduleDay.enabled ||
    !scheduleDay.startTime ||
    !resolution.workSchedule.lateMarkEnabled
  ) {
    return {
      enabled: false,
      graceMinutes: null,
      allowedLateMarksPerMonth: null,
      penaltyMode: null
    };
  }

  return {
    enabled: true,
    graceMinutes: resolution.workSchedule.lateMarkGraceMinutes ?? 0,
    allowedLateMarksPerMonth: resolution.workSchedule.allowedLateMarksPerMonth ?? null,
    penaltyMode: resolution.workSchedule.lateMarkPenaltyMode ?? null
  };
};

const isLateMarkPenaltySequence = (input: {
  sequenceNumber: number | null;
  allowedLateMarksPerMonth: number | null;
  penaltyMode: 'lop' | 'lop_half_day' | null;
}) =>
  input.penaltyMode !== null &&
  input.allowedLateMarksPerMonth !== null &&
  input.sequenceNumber !== null &&
  input.allowedLateMarksPerMonth > 0 &&
  input.sequenceNumber % input.allowedLateMarksPerMonth === 0;

const getConfiguredBreakAllowanceMinutes = (scheduleDay: AttendanceContext['scheduleDay']) =>
  scheduleDay.breaks.reduce(
    (sum, scheduledBreak) => sum + Math.max(0, scheduledBreak.durationMinutes),
    0
  );

const getCreditedAttendanceMinutes = ({
  totalWorkedMinutes,
  totalBreakMinutes,
  scheduleDay
}: {
  totalWorkedMinutes: number;
  totalBreakMinutes: number;
  scheduleDay: AttendanceContext['scheduleDay'];
}) =>
  totalWorkedMinutes +
  Math.min(totalBreakMinutes, getConfiguredBreakAllowanceMinutes(scheduleDay));

const BREAK_EXCEEDED_REMINDER_MINUTES = 60;
const CHECKOUT_REMINDER_GRACE_MINUTES = 30;
const ATTENDANCE_REPORT_BREAK_WARNING_MINUTES = 60;
const INTERNAL_SCHEDULER_CONTEXT: PlatformAdminSession = {
  scope: 'platform',
  userId: 'internal-scheduler',
  role: 'platform_admin',
  email: 'scheduler@internal.local',
  displayName: 'Internal scheduler'
};

const formatTimestamp = (value: Date | null) => (value ? value.toISOString() : null);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const coerceCorrectionSnapshot = (value: Prisma.JsonValue | null): AttendanceCorrectionSnapshot | null => {
  if (!isRecord(value)) {
    return null;
  }

  const rawBreaks: unknown[] = Array.isArray(value.breaks) ? value.breaks : [];
  const breaks = rawBreaks
    .filter((attendanceBreak): attendanceBreak is Record<string, unknown> =>
      isRecord(attendanceBreak)
    )
    .map((attendanceBreak) => ({
      id: typeof attendanceBreak.id === 'string' ? attendanceBreak.id : null,
      breakStartAt:
        typeof attendanceBreak.breakStartAt === 'string' ? attendanceBreak.breakStartAt : '',
      breakEndAt:
        typeof attendanceBreak.breakEndAt === 'string' ? attendanceBreak.breakEndAt : ''
    }))
    .filter((attendanceBreak) => attendanceBreak.breakStartAt && attendanceBreak.breakEndAt);

  return {
    loginAt: typeof value.loginAt === 'string' ? value.loginAt : '',
    logoutAt: typeof value.logoutAt === 'string' ? value.logoutAt : null,
    breaks
  };
};

const formatCorrectionSnapshot = (
  session: AttendanceSessionRecord
): AttendanceCorrectionSnapshot => ({
  loginAt: session.loginAt.toISOString(),
  logoutAt: session.logoutAt?.toISOString() ?? null,
  breaks: session.breaks.map((attendanceBreak) => ({
    id: attendanceBreak.id,
    breakStartAt: attendanceBreak.breakStartAt.toISOString(),
    breakEndAt: attendanceBreak.breakEndAt?.toISOString() ?? ''
  }))
});

const formatCorrectionRequestSummary = (request: {
  id: string;
  businessDateKey: string;
  status: 'pending' | 'approved' | 'rejected';
  employeeReason: string;
  hrRemarks: string | null;
  submittedAt: Date;
  approvedAt: Date | null;
  rejectedAt: Date | null;
}) => ({
  id: request.id,
  businessDateKey: request.businessDateKey,
  status: request.status,
  employeeReason: request.employeeReason,
  hrRemarks: request.hrRemarks,
  submittedAt: request.submittedAt.toISOString(),
  approvedAt: request.approvedAt?.toISOString() ?? null,
  rejectedAt: request.rejectedAt?.toISOString() ?? null
});

const formatCorrectionActor = (
  membership:
    | {
        user: {
          displayName: string;
          email: string;
        };
      }
    | null
    | undefined
) =>
  membership
    ? {
        displayName: membership.user.displayName,
        email: membership.user.email
      }
    : null;

const formatCorrectionRequestDetail = (request: AttendanceCorrectionRequestRecord) => ({
  id: request.id,
  employee: {
    id: request.employee.id,
    employeeCode: request.employee.employeeCode,
    displayName: request.employee.displayName
  },
  attendanceDayId: request.attendanceDayId,
  attendanceSessionId: request.attendanceSessionId,
  businessDateKey: request.businessDateKey,
  originalSnapshot: coerceCorrectionSnapshot(request.originalSnapshot),
  requestedSnapshot: coerceCorrectionSnapshot(request.requestedSnapshot),
  finalSnapshot: coerceCorrectionSnapshot(request.finalSnapshot),
  employeeReason: request.employeeReason,
  status: request.status,
  hrRemarks: request.hrRemarks,
  submittedAt: request.submittedAt.toISOString(),
  approvedAt: request.approvedAt?.toISOString() ?? null,
  rejectedAt: request.rejectedAt?.toISOString() ?? null,
  submittedBy: formatCorrectionActor(request.submittedBy),
  approvedBy: formatCorrectionActor(request.approvedBy),
  rejectedBy: formatCorrectionActor(request.rejectedBy)
});

const formatReviewableCorrectionRequestListItem = (request: {
  id: string;
  employee: {
    id: string;
    employeeCode: string | null;
    displayName: string;
  };
  businessDateKey: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: Date;
  employeeReason: string;
  hrRemarks: string | null;
  requestNumber: number;
}) => ({
  id: request.id,
  employee: request.employee,
  businessDateKey: request.businessDateKey,
  status: request.status,
  submittedAt: request.submittedAt.toISOString(),
  employeeReason: request.employeeReason,
  hrRemarks: request.hrRemarks,
  requestNumber: request.requestNumber
});

const emptyCorrectionRequests: ReturnType<typeof formatCorrectionRequestSummary>[] = [];

const attachCorrectionRequestsToAttendanceDay = <T extends ReturnType<typeof formatAttendanceDay>>(
  attendanceDay: T,
  correctionRequests: ReturnType<typeof formatCorrectionRequestSummary>[] | undefined
) => ({
  ...attendanceDay,
  correctionRequests: correctionRequests ?? emptyCorrectionRequests
});

const timeOnlyFormatters = new Map<string, Intl.DateTimeFormat>();

const formatTimestampTimeOnlyInTimezone = (value: Date | null, timezone: string) => {
  if (!value) {
    return '--';
  }

  let formatter = timeOnlyFormatters.get(timezone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    timeOnlyFormatters.set(timezone, formatter);
  }

  return formatter.format(value);
};

const calculateBreakMinutes = (
  breaks: AttendanceBreakRecord[],
  referenceNow: Date
) =>
  breaks.reduce((sum, attendanceBreak) => {
    const breakEnd = attendanceBreak.breakEndAt ?? referenceNow;
    return sum + Math.max(0, breakEnd.getTime() - attendanceBreak.breakStartAt.getTime());
  }, 0) / 60000;

const calculateSessionWorkedMinutes = (
  session: AttendanceSessionRecord,
  referenceNow: Date
) => {
  const sessionEnd = session.logoutAt ?? referenceNow;
  const sessionDurationMinutes = Math.max(0, sessionEnd.getTime() - session.loginAt.getTime()) / 60000;
  const breakMinutes = calculateBreakMinutes(session.breaks, referenceNow);
  return Math.max(0, Math.round(sessionDurationMinutes - breakMinutes));
};

const parseCorrectionDate = (value: string, label: string) => {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    throw new ValidationError(`${label} is invalid`);
  }

  return date;
};

const normalizeRequestedCorrectionSnapshot = (
  input: {
    loginAt?: string | null;
    logoutAt?: string | null;
    breaks?: Array<{
      id?: string | null;
      breakStartAt?: string | null;
      breakEndAt?: string | null;
    }>;
  },
  attendanceDay: Pick<AttendanceDayRecord, 'businessDateKey' | 'timezone'>
): AttendanceCorrectionSnapshot => {
  const loginAt = parseCorrectionDate(input.loginAt ?? '', 'Login time');
  const logoutAt = parseCorrectionDate(input.logoutAt ?? '', 'Logout time');

  if (logoutAt <= loginAt) {
    throw new ValidationError('Logout time must be after login time');
  }

  if (getBusinessDateKey(loginAt, attendanceDay.timezone) !== attendanceDay.businessDateKey) {
    throw new ValidationError('Login time must stay within the selected attendance date');
  }

  if (getBusinessDateKey(logoutAt, attendanceDay.timezone) !== attendanceDay.businessDateKey) {
    throw new ValidationError('Logout time must stay within the selected attendance date');
  }

  const requestedBreaks = (input.breaks ?? [])
    .filter((attendanceBreak) => {
      const hasStart = Boolean(attendanceBreak.breakStartAt?.trim());
      const hasEnd = Boolean(attendanceBreak.breakEndAt?.trim());

      if (hasStart !== hasEnd) {
        throw new ValidationError('Break rows must include both start and end time');
      }

      return hasStart && hasEnd;
    })
    .map((attendanceBreak, index) => {
      const breakStartAt = parseCorrectionDate(
        attendanceBreak.breakStartAt ?? '',
        `Break ${String(index + 1)} start time`
      );
      const breakEndAt = parseCorrectionDate(
        attendanceBreak.breakEndAt ?? '',
        `Break ${String(index + 1)} end time`
      );

      if (breakEndAt <= breakStartAt) {
        throw new ValidationError(`Break ${String(index + 1)} end time must be after start time`);
      }

      if (breakStartAt < loginAt || breakEndAt > logoutAt) {
        throw new ValidationError('Break timings must stay inside login and logout time');
      }

      if (
        getBusinessDateKey(breakStartAt, attendanceDay.timezone) !== attendanceDay.businessDateKey ||
        getBusinessDateKey(breakEndAt, attendanceDay.timezone) !== attendanceDay.businessDateKey
      ) {
        throw new ValidationError('Break timings must stay within the selected attendance date');
      }

      return {
        id: attendanceBreak.id?.trim() || null,
        breakStartAt: breakStartAt.toISOString(),
        breakEndAt: breakEndAt.toISOString()
      };
    })
    .sort((first, second) => first.breakStartAt.localeCompare(second.breakStartAt));

  for (let index = 1; index < requestedBreaks.length; index += 1) {
    const previousBreakEnd = new Date(requestedBreaks[index - 1].breakEndAt);
    const currentBreakStart = new Date(requestedBreaks[index].breakStartAt);

    if (currentBreakStart < previousBreakEnd) {
      throw new ValidationError('Break rows must not overlap');
    }
  }

  return {
    loginAt: loginAt.toISOString(),
    logoutAt: logoutAt.toISOString(),
    breaks: requestedBreaks
  };
};

const getActiveSession = (day: AttendanceDayRecord | null) =>
  day?.sessions.find((session) => session.logoutAt === null) ?? null;

const lockAttendanceDayRow = async (
  tx: Prisma.TransactionClient,
  attendanceDayId: string
) => {
  await tx.$queryRaw`SELECT id FROM attendance_days WHERE id = ${attendanceDayId} FOR UPDATE`;
};

const getActiveBreak = (session: AttendanceSessionRecord | null) =>
  session?.breaks.find((attendanceBreak) => attendanceBreak.breakEndAt === null) ?? null;

const getAutoLogoutScheduledBreaks = ({
  session,
  scheduleDay,
  businessDateKey,
  timezone,
  logoutAt
}: {
  session: AttendanceSessionRecord;
  scheduleDay: ReturnType<typeof getScheduleDaySnapshot>;
  businessDateKey: string;
  timezone: string;
  logoutAt: Date;
}) =>
  (() => {
    const completedBreakCount = session.breaks.filter(
      (attendanceBreak) =>
        attendanceBreak.breakEndAt !== null && attendanceBreak.breakEndAt > attendanceBreak.breakStartAt
    ).length;

    return scheduleDay.breaks.flatMap((scheduledBreak, scheduledBreakIndex) => {
    if (!scheduledBreak.autoApplyOnLogout) {
      return [];
    }

    // Breaks are flexible: a completed break fulfils the scheduled break in
    // the same sequence, regardless of when the employee took it.
    if (scheduledBreakIndex < completedBreakCount) {
      return [];
    }

    const breakStartAt = localDateTimeToUtc(businessDateKey, scheduledBreak.startTime, timezone);
    const breakEndAt = localDateTimeToUtc(businessDateKey, scheduledBreak.endTime, timezone);

    if (breakStartAt < session.loginAt || breakEndAt > logoutAt || breakEndAt <= breakStartAt) {
      return [];
    }

    return [
      {
        attendanceSessionId: session.id,
        breakStartAt,
        breakEndAt,
        source: 'auto_logout' as const
      }
    ];
    });
  })();

const resolveWorkScheduleForAttendanceEmployee = async (
  employee: EmployeeAttendanceRecord,
  targetDate: Date
) => {
  const office = await measureAsync(
    'attendance.ess.schedule.office',
    () => getEmployeeOffice(employee),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id
    }
  );
  const layers = buildScheduleResolutionLayers(employee, office?.id ?? null);
  const resolvedAssignment = await measureAsync(
    'attendance.ess.schedule.assignments',
    async () => {
      for (const layer of layers) {
        if (layer.assigneeType !== 'tenant' && !layer.assigneeId) {
          continue;
        }

        const assignment = await prisma.workScheduleAssignment.findFirst({
          where: {
            tenantId: employee.tenantId,
            assigneeType: layer.assigneeType,
            assigneeId: layer.assigneeId,
            effectiveFrom: {
              lte: targetDate
            },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: targetDate } }],
            workSchedule: {
              status: 'active'
            }
          },
          select: {
            id: true,
            workScheduleId: true,
            effectiveFrom: true,
            effectiveTo: true
          },
          orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]
        });

        if (assignment) {
          return {
            source: layer.assigneeType,
            sourceLabel: layer.label,
            assignmentId: assignment.id,
            effectiveFrom: assignment.effectiveFrom.toISOString(),
            effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
            workScheduleId: assignment.workScheduleId
          };
        }
      }

      return null;
    },
    {
      tenantId: employee.tenantId,
      employeeId: employee.id
    }
  );

  if (resolvedAssignment) {
    return {
      source: resolvedAssignment.source,
      sourceLabel: resolvedAssignment.sourceLabel,
      assignmentId: resolvedAssignment.assignmentId,
      effectiveFrom: resolvedAssignment.effectiveFrom,
      effectiveTo: resolvedAssignment.effectiveTo,
      workSchedule: await measureAsync(
        'attendance.ess.schedule.assignmentWorkSchedule',
        () =>
          getFormattedWorkSchedule(
            employee.tenantId,
            resolvedAssignment.workScheduleId
          ),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          workScheduleId: resolvedAssignment.workScheduleId
        }
      )
    };
  }

  const defaultSchedule = await measureAsync(
    'attendance.ess.schedule.default',
    () =>
      prisma.workSchedule.findFirst({
        where: {
          tenantId: employee.tenantId,
          isDefault: true,
          status: 'active'
        },
        include: {
          days: {
            include: {
              occurrences: true,
              breaks: {
                orderBy: {
                  sortOrder: 'asc'
                }
              }
            }
          }
        }
      }),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id
    }
  );

  if (defaultSchedule) {
    return {
      source: 'tenant' as const,
      sourceLabel: 'Tenant default schedule',
      assignmentId: null,
      effectiveFrom: defaultSchedule.effectiveFrom.toISOString(),
      effectiveTo: null,
      workSchedule: formatWorkSchedule(defaultSchedule)
    };
  }

  throw new ValidationError('No resolved work schedule is available for this employee and date');
};

const buildAttendanceState = (
  day: AttendanceDayRecord | null,
  referenceNow: Date
): {
  state: AttendanceState;
  label: string;
  nextAction: string;
  activeSessionId: string | null;
  activeBreakId: string | null;
  totalWorkedMinutes: number;
  totalBreakMinutes: number;
} => {
  if (!day || day.sessions.length === 0) {
    return {
      state: 'not_marked',
      label: 'Attendance not marked yet',
      nextAction: day?.isHoliday
        ? 'Today is marked as a holiday. Attendance can still be marked if work happens.'
        : 'Use Check In to start today’s attendance session.',
      activeSessionId: null,
      activeBreakId: null,
      totalWorkedMinutes: 0,
      totalBreakMinutes: 0
    };
  }

  const activeSession = getActiveSession(day);
  const activeBreak = getActiveBreak(activeSession);
  const totalWorkedMinutes = Math.round(
    day.sessions.reduce(
      (sum, session) => sum + calculateSessionWorkedMinutes(session, referenceNow),
      0
    )
  );
  const totalBreakMinutes = Math.round(
    day.sessions.reduce((sum, session) => sum + calculateBreakMinutes(session.breaks, referenceNow), 0)
  );

  if (activeBreak) {
    return {
      state: 'on_break',
      label: 'Break is active',
      nextAction: 'End the current break before checking out.',
      activeSessionId: activeSession?.id ?? null,
      activeBreakId: activeBreak.id,
      totalWorkedMinutes,
      totalBreakMinutes
    };
  }

  if (activeSession) {
    return {
      state: 'active_session',
      label: 'Checked in',
      nextAction: 'Start a break or Check Out when the session ends.',
      activeSessionId: activeSession.id,
      activeBreakId: null,
      totalWorkedMinutes,
      totalBreakMinutes
    };
  }

  return {
    state: 'completed',
    label: 'Attendance completed',
    nextAction: 'Attendance is already completed for today.',
    activeSessionId: null,
    activeBreakId: null,
    totalWorkedMinutes,
    totalBreakMinutes
  };
};

const classifyAttendanceDayResult = ({
  totalWorkedMinutes,
  totalBreakMinutes,
  scheduleDay
}: {
  totalWorkedMinutes: number;
  totalBreakMinutes: number;
  scheduleDay: AttendanceContext['scheduleDay'];
}): {
  dayResult: AttendanceDayResult;
  dayResultLabel: string;
  fullDayMinimumMinutes: number;
  fullDayMinimumLabel: string;
  halfDayMinimumMinutes: number;
  halfDayMinimumLabel: string;
} => {
  const fullDayMinimumMinutes = scheduleDay.resolvedFullDayMinimumMinutes;
  const halfDayMinimumMinutes = Math.min(
    fullDayMinimumMinutes - 1,
    scheduleDay.resolvedHalfDayMinimumMinutes
  );
  const creditedAttendanceMinutes = getCreditedAttendanceMinutes({
    totalWorkedMinutes,
    totalBreakMinutes,
    scheduleDay
  });

  if (creditedAttendanceMinutes >= fullDayMinimumMinutes) {
    return {
      dayResult: 'full_day',
      dayResultLabel: 'Full day',
      fullDayMinimumMinutes,
      fullDayMinimumLabel: formatMinutesAsHours(fullDayMinimumMinutes),
      halfDayMinimumMinutes,
      halfDayMinimumLabel: formatMinutesAsHours(halfDayMinimumMinutes)
    };
  }

  if (creditedAttendanceMinutes >= halfDayMinimumMinutes) {
    return {
      dayResult: 'half_day',
      dayResultLabel: 'Half day',
      fullDayMinimumMinutes,
      fullDayMinimumLabel: formatMinutesAsHours(fullDayMinimumMinutes),
      halfDayMinimumMinutes,
      halfDayMinimumLabel: formatMinutesAsHours(halfDayMinimumMinutes)
    };
  }

  if (creditedAttendanceMinutes > 0) {
    return {
      dayResult: 'short_day',
      dayResultLabel: 'Short day',
      fullDayMinimumMinutes,
      fullDayMinimumLabel: formatMinutesAsHours(fullDayMinimumMinutes),
      halfDayMinimumMinutes,
      halfDayMinimumLabel: formatMinutesAsHours(halfDayMinimumMinutes)
    };
  }

  return {
    dayResult: 'not_marked',
    dayResultLabel: 'Not marked',
    fullDayMinimumMinutes,
    fullDayMinimumLabel: formatMinutesAsHours(fullDayMinimumMinutes),
    halfDayMinimumMinutes,
    halfDayMinimumLabel: formatMinutesAsHours(halfDayMinimumMinutes)
  };
};

const formatAttendanceDay = (
  day: AttendanceDayRecord | null,
  resolution: AttendanceResolutionSnapshot,
  holiday: AttendanceContext['holiday'],
  scheduleDay: AttendanceContext['scheduleDay'],
  referenceNow: Date,
  businessDateKeyOverride?: string
) => {
  const state = buildAttendanceState(day, referenceNow);
  const classification = classifyAttendanceDayResult({
    totalWorkedMinutes: state.totalWorkedMinutes,
    totalBreakMinutes: state.totalBreakMinutes,
    scheduleDay
  });
  const sessions =
    day?.sessions.map((session) => {
      const workedMinutes = calculateSessionWorkedMinutes(session, referenceNow);
      const breakMinutes = Math.round(calculateBreakMinutes(session.breaks, referenceNow));

      return {
        id: session.id,
        loginAt: formatTimestamp(session.loginAt),
        lateLoginReason: session.lateLoginReason ?? null,
        logoutAt: formatTimestamp(session.logoutAt),
        workedMinutes,
        workedLabel: formatMinutesAsHours(workedMinutes),
        breakMinutes,
        breakLabel: formatMinutesAsHours(breakMinutes),
        active: session.logoutAt === null,
        breaks: session.breaks.map((attendanceBreak) => {
          const source = attendanceBreak.source ?? 'manual';

          return {
            id: attendanceBreak.id,
            breakStartAt: formatTimestamp(attendanceBreak.breakStartAt),
            breakEndAt: formatTimestamp(attendanceBreak.breakEndAt),
            source,
            sourceLabel:
              source === 'auto_logout'
                ? 'Auto-applied'
                : source === 'manager'
                  ? 'Manager'
                  : source === 'correction'
                    ? 'Correction'
                    : 'Manual',
            active: attendanceBreak.breakEndAt === null
          };
        }),
        skippedBreaks: (session.breakSkipLogs ?? []).map((skippedBreak) => ({
          id: skippedBreak.id,
          name: skippedBreak.scheduledBreakName,
          startTime: skippedBreak.scheduledBreakStartTime,
          endTime: skippedBreak.scheduledBreakEndTime,
          reason: skippedBreak.reason,
          createdAt: skippedBreak.createdAt.toISOString()
        }))
      };
    }) ?? [];

  return {
    id: day?.id ?? null,
    businessDateKey: day?.businessDateKey ?? businessDateKeyOverride ?? null,
    timezone: day?.timezone ?? resolution.workSchedule.timezone,
    holiday: holiday
      ? {
          id: holiday.id,
          name: holiday.name,
          scope: holiday.scope,
          departmentName: holiday.departmentName
        }
      : null,
    schedule: {
      id: resolution.workSchedule.id,
      name: resolution.workSchedule.name,
      timezone: resolution.workSchedule.timezone,
      source: resolution.source,
      sourceLabel: resolution.sourceLabel,
      effectiveFrom: resolution.effectiveFrom,
      effectiveTo: resolution.effectiveTo,
      totalWeeklyHoursLabel: resolution.workSchedule.totalWeeklyHoursLabel,
      saturdayPattern: resolution.workSchedule.saturdayPattern
    },
    scheduleDay,
    state: state.state,
    label: state.label,
    nextAction: state.nextAction,
    activeSessionId: state.activeSessionId,
    activeBreakId: state.activeBreakId,
    workMode: day?.workMode ?? null,
    workModeChangedAt: day?.workModeChangedAt?.toISOString() ?? null,
    totalWorkedMinutes: state.totalWorkedMinutes,
    totalWorkedLabel: formatMinutesAsHours(state.totalWorkedMinutes),
    totalBreakMinutes: state.totalBreakMinutes,
    totalBreakLabel: formatMinutesAsHours(state.totalBreakMinutes),
    dayResult: classification.dayResult,
    dayResultLabel: classification.dayResultLabel,
    fullDayMinimumMinutes: classification.fullDayMinimumMinutes,
    fullDayMinimumLabel: classification.fullDayMinimumLabel,
    halfDayMinimumMinutes: classification.halfDayMinimumMinutes,
    halfDayMinimumLabel: classification.halfDayMinimumLabel,
    sessions
  };
};

const formatEmployeeAttendanceDay = (
  day: AttendanceDayRecord | null,
  context: AttendanceContext,
  now: Date,
  employeeWorkMode: EmployeeWorkMode | null
) => ({
  ...formatAttendanceDay(day, context.resolution, context.holiday, context.scheduleDay, now, context.businessDateKey),
  allowedWorkModes: getAllowedAttendanceWorkModes(employeeWorkMode)
});

const buildAttendanceResolutionSnapshotFromDay = (
  employeeTenantId: string,
  day: AttendanceDayRecord
): AttendanceResolutionSnapshot => ({
  source: day.workScheduleSource ?? 'tenant',
  sourceLabel: day.workScheduleSourceLabel ?? 'Schedule snapshot',
  assignmentId: day.workScheduleAssignmentId,
  effectiveFrom: day.createdAt.toISOString(),
  effectiveTo: null,
  workSchedule: {
    id: day.workScheduleId ?? '',
    tenantId: employeeTenantId,
    name: day.workScheduleName ?? 'Schedule snapshot unavailable',
    effectiveFrom: day.createdAt.toISOString(),
    timezone: day.timezone,
    standardHoursPerDayMinutes: 0,
    standardHoursPerDayLabel: '0h 00m',
    fullDayMinimumMinutes: 0,
    fullDayMinimumLabel: '0h 00m',
    halfDayMinimumMinutes: 0,
    halfDayMinimumLabel: '0h 00m',
    scheduleType: 'duration_based',
    lateMarkEnabled: false,
    lateMarkGraceMinutes: null,
    logoutGraceMinutes: 15,
    allowedLateMarksPerMonth: null,
    lateMarkPenaltyMode: null,
    isDefault: false,
    status: 'active',
    activeDayCount: 0,
    totalWeeklyMinutes: 0,
    totalWeeklyHoursLabel: '0h 00m',
    saturdayPattern: 'all_off',
    occurrenceRules: [],
    createdAt: day.createdAt.toISOString(),
    updatedAt: day.updatedAt.toISOString(),
    days: []
  }
});

const buildAttendanceHolidaySnapshotFromDay = (
  employeeTenantId: string,
  day: AttendanceDayRecord
) =>
  day.isHoliday && day.holidayName
    ? {
        id: day.holidayId ?? 'snapshot',
        tenantId: employeeTenantId,
        name: day.holidayName,
        holidayDate: day.businessDate,
        holidayDateKey: day.businessDateKey,
        scope: 'tenant' as const,
        holidayType: HolidayType.compulsory,
        departmentId: null,
        departmentName: null,
        createdAt: day.createdAt,
        updatedAt: day.updatedAt
      }
    : null;

const formatAttendanceDayFromSnapshot = (
  employeeTenantId: string,
  day: AttendanceDayRecord,
  referenceNow: Date
) =>
  formatAttendanceDay(
    day,
    buildAttendanceResolutionSnapshotFromDay(employeeTenantId, day),
    buildAttendanceHolidaySnapshotFromDay(employeeTenantId, day),
    {
      weekday: getWeekdayFromBusinessDateKey(day.businessDateKey),
      label: getWeekdayFromBusinessDateKey(day.businessDateKey),
      enabled: true,
      dailyMinutes: 0,
      dailyHoursLabel: '0h 00m',
      startTime: null,
      endTime: null,
      fullDayMinimumMinutes: null,
      fullDayMinimumLabel: null,
      halfDayMinimumMinutes: null,
      halfDayMinimumLabel: null,
      inheritsScheduleThresholds: true,
      resolvedFullDayMinimumMinutes: 0,
      resolvedFullDayMinimumLabel: '0h 00m',
      resolvedHalfDayMinimumMinutes: 0,
      resolvedHalfDayMinimumLabel: '0h 00m',
      occurrenceNumber: null,
      breaks: []
    },
    referenceNow
  );

const logOperationalEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'attendance',
    message,
    ...payload
  });
};

type AttendanceAuditAction =
  | 'check_in'
  | 'check_out'
  | 'work_mode_update'
  | 'break_start'
  | 'break_end'
  | 'correction_request_submit'
  | 'correction_request_approve'
  | 'correction_request_reject'
  | 'session_create'
  | 'session_update'
  | 'session_cancel'
  | 'break_create'
  | 'break_update';

const isTenantAttendanceAuditAction = (value: string): value is TenantAttendanceAuditAction =>
  Object.prototype.hasOwnProperty.call(tenantAttendanceAuditActionLabels, value);

const readJsonString = (value: Prisma.JsonValue, key: string) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const candidate = (value as Record<string, unknown>)[key];

  return typeof candidate === 'string' ? candidate : null;
};

const parseAuditDateFilter = (value?: string | null, bound?: 'start' | 'end') => {
  const trimmed = value?.trim();

  if (!trimmed || !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  return bound === 'end'
    ? new Date(`${trimmed}T23:59:59.999Z`)
    : new Date(`${trimmed}T00:00:00.000Z`);
};

const normalizeAuditLimit = (value?: string | number | null) => {
  if (value === null || value === undefined || value === '') {
    return 100;
  }

  const parsed = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 100;
  }

  return Math.min(Math.floor(parsed), 250);
};

const normalizeAuditOffset = (value?: string | number | null) => {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

type TenantAttendanceAuditFilters = {
  fromDate?: string | null;
  toDate?: string | null;
  action?: string | null;
  limit?: string | number | null;
  offset?: string | number | null;
  employeeSearch?: string | null;
  actorSearch?: string | null;
  entityType?: string | null;
};

const buildTenantAttendanceAuditWhere = async (
  session: TenantScopedSession,
  filters?: TenantAttendanceAuditFilters
) => {
  const requestedAction = filters?.action?.trim();
  const action =
    requestedAction && requestedAction !== 'all' && isTenantAttendanceAuditAction(requestedAction)
      ? requestedAction
      : null;
  const fromDate = parseAuditDateFilter(filters?.fromDate, 'start');
  const toDate = parseAuditDateFilter(filters?.toDate, 'end');
  const employeeSearch = filters?.employeeSearch?.trim();
  const actorSearch = filters?.actorSearch?.trim();
  const entityType = filters?.entityType?.trim();

  const [matchingEmployees, matchingActors] = await Promise.all([
    employeeSearch
      ? prisma.employee.findMany({
          where: {
            tenantId: session.tenantId,
            OR: [
              { id: { contains: employeeSearch, mode: 'insensitive' } },
              { displayName: { contains: employeeSearch, mode: 'insensitive' } },
              { employeeCode: { contains: employeeSearch, mode: 'insensitive' } }
            ]
          },
          select: { id: true }
        })
      : [],
    actorSearch
      ? prisma.user.findMany({
          where: {
            OR: [
              { id: { contains: actorSearch, mode: 'insensitive' } },
              { displayName: { contains: actorSearch, mode: 'insensitive' } },
              { email: { contains: actorSearch, mode: 'insensitive' } }
            ]
          },
          select: { id: true }
        })
      : []
  ]);

  const employeeIds = matchingEmployees.map((employee) => employee.id);
  const actorUserIds = matchingActors.map((actor) => actor.id);

  return {
    tenantId: session.tenantId,
    OR: [
      {
        module: 'attendance',
        action: {
          in: TENANT_ATTENDANCE_AUDIT_ACTIONS.filter(
            (candidate) => !DEVICE_ACCESS_AUDIT_ACTIONS.includes(
              candidate as (typeof DEVICE_ACCESS_AUDIT_ACTIONS)[number]
            )
          )
        }
      },
      {
        module: 'memberships-users',
        action: {
          in: [...DEVICE_ACCESS_AUDIT_ACTIONS]
        }
      }
    ],
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(actorSearch
      ? { actorUserId: { in: actorUserIds.length ? actorUserIds : ['__no_actor_match__'] } }
      : {}),
    ...(employeeSearch
      ? {
          AND: employeeIds.length
            ? employeeIds.map((employeeId) => ({
                metadata: { path: ['employeeId'], equals: employeeId }
              }))
            : [{ id: '__no_employee_match__' }]
        }
      : {}),
    ...(fromDate || toDate
      ? {
          createdAt: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {})
          }
        }
      : {})
  };
};

const recordAttendanceAuditEvent = async (
  client: AuditWriterClient,
  session: TenantScopedSession,
  input: {
    action: AttendanceAuditAction;
    entityType: AttendanceAuditEntityType;
    entityId: string;
    summary: string;
    beforeData?: unknown;
    afterData?: unknown;
    metadata?: Record<string, unknown>;
  }
) => {
  logger.info({
    service: 'attendance',
    auditEvent: true,
    attendanceAuditAction: input.action,
    message: input.summary,
    tenantId: session.tenantId,
    entityType: input.entityType,
    entityId: input.entityId,
    ...input.metadata
  });

  await writeAuditEvent(client, {
    tenantId: session.tenantId,
    module: 'attendance',
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    actor: {
      userId: session.userId,
      membershipId: session.membershipId,
      role: session.role
    },
    beforeData: input.beforeData,
    afterData: input.afterData,
    metadata: input.metadata
  });
};

export const listTenantAttendanceAuditEvents = async (
  session: TenantScopedSession,
  filters?: TenantAttendanceAuditFilters
): Promise<TenantAttendanceAuditEvent[]> => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for attendance audit logs');
  }

  const limit = normalizeAuditLimit(filters?.limit);
  const offset = normalizeAuditOffset(filters?.offset);
  const where = await buildTenantAttendanceAuditWhere(session, filters);

  const auditEvents = await prisma.auditEvent.findMany({
    where,
    orderBy: {
      createdAt: 'desc'
    },
    ...(offset ? { skip: offset } : {}),
    take: limit
  });

  const actorUserIds = Array.from(new Set(auditEvents.map((auditEvent) => auditEvent.actorUserId)));
  const employeeIds = Array.from(
    new Set(
      auditEvents
        .map((auditEvent) => readJsonString(auditEvent.metadata, 'employeeId'))
        .filter((employeeId): employeeId is string => Boolean(employeeId))
    )
  );
  const membershipIds = Array.from(
    new Set(
      auditEvents
        .filter((auditEvent) => auditEvent.entityType === 'membership')
        .map((auditEvent) => auditEvent.entityId)
    )
  );

  const [users, employees] = await Promise.all([
    actorUserIds.length
      ? prisma.user.findMany({
          where: {
            id: {
              in: actorUserIds
            }
          },
          select: {
            id: true,
            displayName: true,
            email: true
          }
        })
      : [],
    employeeIds.length || membershipIds.length
      ? prisma.employee.findMany({
          where: {
            tenantId: session.tenantId,
            OR: [
              ...(employeeIds.length ? [{ id: { in: employeeIds } }] : []),
              ...(membershipIds.length ? [{ membershipId: { in: membershipIds } }] : [])
            ]
          },
          select: {
            id: true,
            membershipId: true,
            displayName: true,
            employeeCode: true
          }
        })
      : []
  ]);

  const actorLookup = new Map(
    users.map((user) => [
      user.id,
      {
        displayName: user.displayName,
        email: user.email
      }
    ])
  );
  const employeeLookup = new Map(
    employees.map((employee) => [
      employee.id,
      {
        id: employee.id,
        displayName: employee.displayName,
        employeeCode: employee.employeeCode
      }
    ])
  );
  const membershipEmployeeLookup = new Map(
    employees
      .filter((employee) => Boolean(employee.membershipId))
      .map((employee) => [
        employee.membershipId as string,
        {
          id: employee.id,
          displayName: employee.displayName,
          employeeCode: employee.employeeCode
        }
      ])
  );

  return auditEvents.map((auditEvent) => {
    const metadataEmployeeId = readJsonString(auditEvent.metadata, 'employeeId');
    const membershipEmployee =
      auditEvent.entityType === 'membership'
        ? membershipEmployeeLookup.get(auditEvent.entityId)
        : null;
    const employee = employeeLookup.get(metadataEmployeeId ?? '') ?? membershipEmployee;

    return {
      id: auditEvent.id,
      createdAt: auditEvent.createdAt,
      action: auditEvent.action as TenantAttendanceAuditAction,
      entityType: auditEvent.entityType as AttendanceAuditEntityType,
      entityId: auditEvent.entityId,
      summary: auditEvent.summary,
      actorUserId: auditEvent.actorUserId,
      actorDisplayName: actorLookup.get(auditEvent.actorUserId)?.displayName ?? null,
      actorEmail: actorLookup.get(auditEvent.actorUserId)?.email ?? null,
      actorMembershipId: auditEvent.actorMembershipId,
      actorRole: auditEvent.actorRole,
      correlationId: auditEvent.correlationId,
      requestMethod: auditEvent.requestMethod,
      requestPath: auditEvent.requestPath,
      ipAddress: auditEvent.ipAddress,
      userAgent: auditEvent.userAgent,
      beforeData: auditEvent.beforeData,
      afterData: auditEvent.afterData,
      metadata: auditEvent.metadata,
      businessDateKey: readJsonString(auditEvent.metadata, 'businessDateKey'),
      employeeId: metadataEmployeeId ?? employee?.id ?? null,
      employeeDisplayName: employee?.displayName ?? null,
      employeeCode: employee?.employeeCode ?? null,
      sessionId: readJsonString(auditEvent.metadata, 'sessionId'),
      breakId: readJsonString(auditEvent.metadata, 'breakId')
    };
  });
};

export const countTenantAttendanceAuditEvents = async (
  session: TenantScopedSession,
  filters?: TenantAttendanceAuditFilters
) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for attendance audit logs');
  }

  const where = await buildTenantAttendanceAuditWhere(session, filters);

  return prisma.auditEvent.count({
    where
  });
};

const resolveAttendanceContext = async (
  employee: Awaited<ReturnType<typeof getEmployeeBySession>>,
  targetDate: Date
) => {
  const resolution = await measureAsync(
    'attendance.ess.context.schedule',
    () => resolveWorkScheduleForAttendanceEmployee(employee, targetDate),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id
    }
  );
  const businessDateKey = getBusinessDateKey(targetDate, resolution.workSchedule.timezone);
  const businessDate = toBusinessDate(businessDateKey);
  const holiday = await measureAsync(
    'attendance.ess.context.holiday',
    () =>
      resolveHolidayForDepartment(employee.departmentId, toBusinessDateReference(businessDateKey), {
        tenantId: employee.tenantId,
        timeZone: resolution.workSchedule.timezone
      }),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      businessDateKey
    }
  );
  const scheduleDay = getScheduleDaySnapshot(resolution, businessDateKey);

  return {
    resolution,
    businessDate,
    businessDateKey,
    holiday,
    scheduleDay
  };
};

const getAttendanceDayRecord = async (
  tenantId: string,
  employeeId: string,
  businessDateKey: string
): Promise<AttendanceDayRecord | null> =>
  prisma.attendanceDay.findFirst({
    where: {
      tenantId,
      employeeId,
      businessDateKey
    },
    include: {
      sessions: {
        include: {
          breaks: {
            orderBy: {
              breakStartAt: 'asc'
            }
          },
          breakSkipLogs: {
            orderBy: {
              createdAt: 'asc'
            }
          }
        },
        orderBy: {
          loginAt: 'asc'
        }
      }
    }
  });

const closeStaleAttendanceSessions = async (
  employee: Awaited<ReturnType<typeof getEmployeeBySession>>,
  currentBusinessDateKey: string
) => {
  const staleDays = await prisma.attendanceDay.findMany({
    where: {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      businessDateKey: {
        lt: currentBusinessDateKey
      },
      sessions: {
        some: {
          logoutAt: null
        }
      }
    },
    include: {
      sessions: {
        include: {
          breaks: true
        }
      }
    }
  });

  if (!staleDays.length) {
    return;
  }

  await prisma.$transaction(async (transaction) => {
    for (const day of staleDays) {
      const staleSession = day.sessions.find((session) => session.logoutAt === null);

      if (!staleSession) {
        continue;
      }

      const autoCloseAt = toBusinessDateEnd(day.businessDateKey, day.timezone);

      const activeBreaks = staleSession.breaks.filter((attendanceBreak) => attendanceBreak.breakEndAt === null);

      for (const attendanceBreak of activeBreaks) {
        await transaction.attendanceBreak.update({
          where: {
            id: attendanceBreak.id
          },
          data: {
            breakEndAt: autoCloseAt
          }
        });
      }

      await transaction.attendanceSession.update({
        where: {
          id: staleSession.id
        },
        data: {
          logoutAt: autoCloseAt
        }
      });
    }
  });
};

export const resolveAttendanceTimezone = async (
  session: TenantScopedSession,
  targetDate = new Date()
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const resolution = await resolveWorkScheduleForEmployee(
    employee.id,
    targetDate,
    employeeSession
  );

  return {
    timezone: resolution.workSchedule.timezone,
    businessDateKey: getBusinessDateKey(targetDate, resolution.workSchedule.timezone),
    workScheduleId: resolution.workSchedule.id,
    workScheduleName: resolution.workSchedule.name,
    source: resolution.source,
    sourceLabel: resolution.sourceLabel
  };
};

const getTodayAttendanceForEmployee = async (
  employee: EmployeeAttendanceRecord,
  session: EmployeeEssSession,
  now: Date
) => {
  ensureEmployeeSession(session);
  const context = await resolveAttendanceContext(employee, now);
  const day = await measureAsync(
    'attendance.ess.today.dayRecord',
    () => getAttendanceDayRecord(employee.tenantId, employee.id, context.businessDateKey),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      businessDateKey: context.businessDateKey
    }
  );
  const correctionRequests = await prisma.attendanceCorrectionRequest.findMany({
    where: {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      businessDateKey: context.businessDateKey
    },
    orderBy: {
      submittedAt: 'desc'
    }
  });

  const formattedToday = formatEmployeeAttendanceDay(day, context, now, employee.workMode);

  return attachCorrectionRequestsToAttendanceDay(
    {
      ...formattedToday,
      workMode: formattedToday.workMode ?? getEmployeeDefaultAttendanceWorkMode(employee.workMode)
    },
    correctionRequests.map((request) =>
      formatCorrectionRequestSummary({
        ...request,
        status: request.status
      })
    )
  );
};

export const getTodayAttendance = async (session: TenantScopedSession) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  return getTodayAttendanceForEmployee(employee, employeeSession, new Date());
};

export const listAttendanceHistory = async (
  session: TenantScopedSession,
  filters?: {
    limit?: number;
  }
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const limit = Math.min(Math.max(filters?.limit ?? 14, 1), 60);

  const days = await prisma.attendanceDay.findMany({
    where: {
      tenantId: employee.tenantId,
      employeeId: employee.id
    },
    include: {
      sessions: {
        include: {
          breaks: {
            orderBy: {
              breakStartAt: 'asc'
            }
          },
          breakSkipLogs: {
            orderBy: {
              createdAt: 'asc'
            }
          }
        },
        orderBy: {
          loginAt: 'asc'
        }
      }
    },
    orderBy: {
      businessDate: 'desc'
    },
    take: limit
  });

  return days.map((day) =>
    formatAttendanceDayFromSnapshot(employee.tenantId, day, new Date())
  );
};

const parseMonthKey = (monthKey: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);

  if (!match) {
    throw new ValidationError('Month key is invalid');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) {
    throw new ValidationError('Month key is invalid');
  }

  return { year, month };
};

const getMonthBounds = (monthKey: string) => {
  const { year, month } = parseMonthKey(monthKey);

  return {
    monthStart: new Date(Date.UTC(year, month - 1, 1, 12)),
    monthEnd: new Date(Date.UTC(year, month, 0, 12))
  };
};

const getMonthQueryBounds = (monthKey: string) => {
  const { year, month } = parseMonthKey(monthKey);

  return {
    monthStart: new Date(Date.UTC(year, month - 1, 1)),
    monthEnd: new Date(Date.UTC(year, month, 0))
  };
};

const formatMonthData = async (
  employee: EmployeeAttendanceRecord,
  session: EmployeeEssSession,
  monthKey: string,
  referenceNow: Date
) => {
  const { monthStart, monthEnd } = getMonthBounds(monthKey);
  const { monthStart: monthQueryStart, monthEnd: monthQueryEnd } = getMonthQueryBounds(monthKey);
  const monthStartKey = `${monthKey}-01`;
  const monthStartCursor = toBusinessDateReference(monthStartKey);
  const monthEndKey = monthEnd.toISOString().slice(0, 10);
  const monthEndCursor = toBusinessDateReference(monthEndKey);
  const joinMonthKey = employee.joinDate
    ? `${String(employee.joinDate.getUTCFullYear())}-${String(employee.joinDate.getUTCMonth() + 1).padStart(2, '0')}`
    : monthKey;
  const currentBusinessDateKey = getBusinessDateKey(referenceNow, 'UTC');
  const currentMonthKey = currentBusinessDateKey.slice(0, 7);

  if (monthKey < joinMonthKey || monthKey > currentMonthKey) {
    throw new ValidationError('Requested month is outside the allowed attendance range');
  }

  const eventQueryStart = addUtcDays(monthQueryStart, -1);
  const eventQueryEnd = addUtcDays(monthQueryEnd, 2);
  const [attendanceDays, approvedLeaveRequests, correctionRequests, scheduleContextByDateKey, holidayByDateKey, celebrationEvents] =
    await Promise.all([
      measureAsync(
        'attendance.ess.month.attendanceDays',
        () =>
          prisma.attendanceDay.findMany({
            where: {
              tenantId: employee.tenantId,
              employeeId: employee.id,
              businessDate: {
                gte: monthQueryStart,
                lte: monthQueryEnd
              }
            },
            include: {
              sessions: {
                include: {
                  breaks: {
                    orderBy: {
                      breakStartAt: 'asc'
                    }
                  }
                },
                orderBy: {
                  loginAt: 'asc'
                }
              }
            },
            orderBy: {
              businessDate: 'desc'
            }
          }),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          monthKey
        }
      ),
      measureAsync(
        'attendance.ess.month.leaveRequests',
        () =>
          prisma.leaveRequest.findMany({
            where: {
              tenantId: employee.tenantId,
              employeeId: employee.id,
              status: 'approved',
              startDate: {
                lte: monthQueryEnd
              },
              endDate: {
                gte: monthQueryStart
              }
            },
            select: {
              leaveType: true,
              startDate: true,
              endDate: true
            }
          }),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          monthKey
        }
      ),
      measureAsync(
        'attendance.ess.month.correctionRequests',
        () =>
          prisma.attendanceCorrectionRequest.findMany({
            where: {
              tenantId: employee.tenantId,
              employeeId: employee.id,
              businessDateKey: {
                gte: monthStartKey,
                lte: monthEndKey
              }
            },
            orderBy: {
              submittedAt: 'desc'
            }
          }),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          monthKey
        }
      ),
      measureAsync(
        'attendance.ess.month.scheduleContext',
        () =>
          resolveMonthScheduleContextMap(
            employee,
            monthStartCursor,
            monthEndCursor,
            monthQueryStart,
            monthQueryEnd
          ),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          monthKey
        }
      ),
      measureAsync(
        'attendance.ess.month.holidayLookup',
        () => resolveMonthHolidayLookupMap(employee, monthQueryStart, monthQueryEnd),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          monthKey
        }
      ),
      measureAsync(
        'attendance.ess.month.celebrationEvents',
        () =>
          prisma.celebrationEvent.findMany({
            where: {
              tenantId: employee.tenantId,
              startsAt: { gte: eventQueryStart, lt: eventQueryEnd },
              OR: [
                { audienceScope: 'company' as CelebrationEventAudienceScope },
                ...(employee.departmentId
                  ? [{ audienceScope: 'department' as CelebrationEventAudienceScope, departmentId: employee.departmentId }]
                  : []),
                ...(employee.officeId
                  ? [{ audienceScope: 'office' as CelebrationEventAudienceScope, officeId: employee.officeId }]
                  : [])
              ]
            },
            select: { id: true, title: true, eventType: true, startsAt: true },
            orderBy: [{ startsAt: 'asc' }, { title: 'asc' }]
          }),
        {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          monthKey
        }
      )
    ]);

  const celebrationEventsByBusinessDateKey = new Map<string, Array<{ id: string; title: string; eventType: string }>>();
  for (const event of celebrationEvents) {
    const businessDateKey = getBusinessDateKey(event.startsAt, employee.timezone ?? 'UTC');
    if (!businessDateKey.startsWith(monthKey)) continue;
    const eventsForDate = celebrationEventsByBusinessDateKey.get(businessDateKey) ?? [];
    eventsForDate.push({ id: event.id, title: event.title, eventType: event.eventType });
    celebrationEventsByBusinessDateKey.set(businessDateKey, eventsForDate);
  }

  const correctionRequestsByDateKey = new Map<
    string,
    ReturnType<typeof formatCorrectionRequestSummary>[]
  >();

  for (const request of correctionRequests) {
    const requestsForDate = correctionRequestsByDateKey.get(request.businessDateKey) ?? [];
    requestsForDate.push(
      formatCorrectionRequestSummary({
        ...request,
        status: request.status
      })
    );
    correctionRequestsByDateKey.set(request.businessDateKey, requestsForDate);
  }

  const attendanceEntries: Array<
    ReturnType<typeof attachCorrectionRequestsToAttendanceDay>
  > = await measureAsync(
    'attendance.ess.month.entries',
    () =>
      Promise.resolve(
        attendanceDays.map((day) => {
          const scheduleContext = scheduleContextByDateKey.get(day.businessDateKey);

          if (!scheduleContext) {
            throw new ValidationError(
              'Schedule context could not be resolved for an attendance entry'
            );
          }

          return attachCorrectionRequestsToAttendanceDay(
            formatAttendanceDay(
              day,
              buildAttendanceResolutionSnapshotFromDay(employee.tenantId, day),
              buildAttendanceHolidaySnapshotFromDay(employee.tenantId, day),
              scheduleContext.scheduleDay,
              referenceNow
            ),
            correctionRequestsByDateKey.get(day.businessDateKey)
          );
        })
      ),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      monthKey
    }
  );
  const leaveByBusinessDateKey = new Map<string, { leaveType: string }>();
  const attendancePenaltyByDateKey = new Map<
    string,
    {
      isLateMark: boolean;
      isLateMarkPenalty: boolean;
      lateMarkPenaltyMode: 'lop' | 'lop_half_day' | null;
    }
  >();

  const attendanceDaysInSequence = [...attendanceDays].sort((left, right) =>
    left.businessDateKey.localeCompare(right.businessDateKey)
  );
  let monthlyLateMarkCount = 0;

  for (const day of attendanceDaysInSequence) {
    const scheduleContext = scheduleContextByDateKey.get(day.businessDateKey);

    if (!scheduleContext) {
      throw new ValidationError('Schedule context could not be resolved for attendance penalties');
    }

    const dayState = buildAttendanceState(
      day,
      day.businessDateKey === currentBusinessDateKey
        ? referenceNow
        : toBusinessDateEnd(day.businessDateKey, day.timezone)
    );
    const classification = classifyAttendanceDayResult({
      totalWorkedMinutes: dayState.totalWorkedMinutes,
      totalBreakMinutes: dayState.totalBreakMinutes,
      scheduleDay: scheduleContext.scheduleDay
    });
    const firstLoginAt =
      day.sessions.reduce<Date | null>(
        (earliest, sessionRecord) =>
          !earliest || sessionRecord.loginAt < earliest ? sessionRecord.loginAt : earliest,
        null
      ) ?? null;
    const loginLateMinutes =
      firstLoginAt && scheduleContext.scheduleDay.startTime
        ? calculateLoginLateMinutes(
            firstLoginAt,
            localDateTimeToUtc(day.businessDateKey, scheduleContext.scheduleDay.startTime, day.timezone)
          )
        : null;
    const lateMarkPolicy = resolveAttendanceReportLateMarkPolicy({
      resolution: scheduleContext.resolution,
      scheduleDay: scheduleContext.scheduleDay
    });
    const hasActiveSession = day.sessions.some((sessionRecord) => sessionRecord.logoutAt === null);
    const isLateMark =
      lateMarkPolicy.enabled &&
      isAttendanceStatusEligibleForLateMark(
        classification.dayResult === 'full_day' ? 'full_day' : 'attendance_not_marked'
      ) &&
      !hasActiveSession &&
      (loginLateMinutes ?? 0) > (lateMarkPolicy.graceMinutes ?? 0);
    const lateMarkSequenceNumber = isLateMark ? monthlyLateMarkCount + 1 : null;
    const isLateMarkPenalty = isLateMark
      ? isLateMarkPenaltySequence({
          sequenceNumber: lateMarkSequenceNumber,
          allowedLateMarksPerMonth: lateMarkPolicy.allowedLateMarksPerMonth,
          penaltyMode: lateMarkPolicy.penaltyMode
        })
      : false;

    if (isLateMark && lateMarkSequenceNumber !== null) {
      monthlyLateMarkCount = lateMarkSequenceNumber;
    }

    attendancePenaltyByDateKey.set(day.businessDateKey, {
      isLateMark,
      isLateMarkPenalty,
      lateMarkPenaltyMode: lateMarkPolicy.penaltyMode
    });
  }

  await measureAsync(
    'attendance.ess.month.leaveMap',
    () =>
      Promise.resolve().then(() => {
        for (const leaveRequest of approvedLeaveRequests) {
          const clampedStart =
            leaveRequest.startDate < monthStart ? monthStart : leaveRequest.startDate;
          const clampedEnd = leaveRequest.endDate > monthEnd ? monthEnd : leaveRequest.endDate;
          const leaveKeys = buildBusinessDateKeysInRange(clampedStart, clampedEnd);

          for (const key of leaveKeys) {
            if (!leaveByBusinessDateKey.has(key)) {
              leaveByBusinessDateKey.set(key, { leaveType: leaveRequest.leaveType });
            }
          }
        }
      }),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      monthKey
    }
  );

  const calendarDays: Array<{
    businessDateKey: string;
    holidayName: string | null;
    isHoliday: boolean;
    hasApprovedLeave: boolean;
    leaveType: string | null;
    isWorkingDay: boolean;
    isLateMark: boolean;
    isLateMarkPenalty: boolean;
    lateMarkPenaltyMode: 'lop' | 'lop_half_day' | null;
    celebrationEvents: Array<{ id: string; title: string; eventType: string }>;
    scheduleDay: {
      weekday: string;
      label: string;
      enabled: boolean;
      dailyHoursLabel: string;
      occurrenceNumber: number | null;
    };
  }> = [];

  await measureAsync(
    'attendance.ess.month.calendarDays',
    () =>
      Promise.resolve().then(() => {
        for (
          let cursor = monthStartCursor;
          cursor <= monthEndCursor;
          cursor = addUtcDays(cursor, 1)
        ) {
          const businessDateKey = getBusinessDateKey(cursor, 'UTC');
          const scheduleContext = scheduleContextByDateKey.get(businessDateKey);

          if (!scheduleContext) {
            throw new ValidationError(
              'Schedule context could not be resolved for the attendance month'
            );
          }

          const holiday = holidayByDateKey.get(scheduleContext.holidayLookupKey) ?? null;
          const { scheduleDay } = scheduleContext;
          const penaltyState = attendancePenaltyByDateKey.get(businessDateKey) ?? {
            isLateMark: false,
            isLateMarkPenalty: false,
            lateMarkPenaltyMode: null
          };

          calendarDays.push({
            businessDateKey,
            holidayName: holiday?.name ?? null,
            isHoliday: Boolean(holiday),
            hasApprovedLeave: leaveByBusinessDateKey.has(businessDateKey),
            leaveType: leaveByBusinessDateKey.get(businessDateKey)?.leaveType ?? null,
            isWorkingDay: scheduleDay.enabled,
            isLateMark: penaltyState.isLateMark,
            isLateMarkPenalty: penaltyState.isLateMarkPenalty,
            lateMarkPenaltyMode: penaltyState.lateMarkPenaltyMode,
            celebrationEvents: celebrationEventsByBusinessDateKey.get(businessDateKey) ?? [],
            scheduleDay: {
              weekday: scheduleDay.weekday,
              label: scheduleDay.label,
              enabled: scheduleDay.enabled,
              dailyHoursLabel: scheduleDay.dailyHoursLabel,
              occurrenceNumber: scheduleDay.occurrenceNumber
            }
          });
        }
      }),
    {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      monthKey
    }
  );

  return {
    monthKey,
    entries: attendanceEntries,
    calendarDays,
    earliestMonthKey: joinMonthKey,
    latestMonthKey: currentMonthKey,
    defaultSelectedDateKey:
      attendanceEntries[0]?.businessDateKey ??
      (monthKey === currentMonthKey ? currentBusinessDateKey : monthStartKey)
  };
};

export const markAttendanceLogin = async (
  session: TenantScopedSession,
  requestedWorkMode?: string | null,
  requestedLateLoginReason?: unknown
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const now = new Date();
  const workMode = resolveDailyAttendanceWorkMode(employee.workMode, requestedWorkMode);
  const context = await resolveAttendanceContext(employee, now);
  await closeStaleAttendanceSessions(employee, context.businessDateKey);

  const day = await prisma.$transaction(async (transaction) => {
    const attendanceDay = await transaction.attendanceDay.upsert({
      where: {
        tenantId_employeeId_businessDateKey: {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          businessDateKey: context.businessDateKey
        }
      },
      create: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        businessDate: context.businessDate,
        businessDateKey: context.businessDateKey,
        timezone: context.resolution.workSchedule.timezone,
        workScheduleId: context.resolution.workSchedule.id,
        workScheduleName: context.resolution.workSchedule.name,
        workScheduleSource: context.resolution.source,
        workScheduleSourceLabel: context.resolution.sourceLabel,
        workScheduleAssignmentId: context.resolution.assignmentId,
        workMode,
        workModeChangedAt: now,
        workModeChangedByMembershipId: employeeSession.membershipId,
        isHoliday: Boolean(context.holiday),
        holidayId: context.holiday?.id ?? null,
        holidayName: context.holiday?.name ?? null
      },
      update: {
        timezone: context.resolution.workSchedule.timezone,
        workScheduleId: context.resolution.workSchedule.id,
        workScheduleName: context.resolution.workSchedule.name,
        workScheduleSource: context.resolution.source,
        workScheduleSourceLabel: context.resolution.sourceLabel,
        workScheduleAssignmentId: context.resolution.assignmentId,
        workMode,
        workModeChangedAt: now,
        workModeChangedByMembershipId: employeeSession.membershipId,
        isHoliday: Boolean(context.holiday),
        holidayId: context.holiday?.id ?? null,
        holidayName: context.holiday?.name ?? null
      }
    });

    await lockAttendanceDayRow(transaction, attendanceDay.id);

    const lockedDay = await transaction.attendanceDay.findFirst({
      where: {
        id: attendanceDay.id
      },
      include: {
        sessions: {
          include: {
            breaks: true,
            breakSkipLogs: true
          },
          orderBy: {
            loginAt: 'asc'
          }
        }
      }
    });

    if (!lockedDay) {
      throw new NotFoundError('Attendance day', attendanceDay.id);
    }

    if (getActiveSession(lockedDay as AttendanceDayRecord)) {
      throw new ConflictError('Attendance is already checked in for the current business date');
    }

    if (lockedDay.sessions.length > 0) {
      throw new ConflictError('Attendance has already been completed for the current business date');
    }

    const lateMarkPolicy = resolveAttendanceReportLateMarkPolicy({
      resolution: context.resolution,
      scheduleDay: context.scheduleDay
    });
    const lateLoginReason = validateLateLoginReason({
      loginAt: now,
      scheduledStartAt: context.scheduleDay.startTime
        ? localDateTimeToUtc(context.businessDateKey, context.scheduleDay.startTime, context.resolution.workSchedule.timezone)
        : null,
      enabled: lateMarkPolicy.enabled && !context.holiday,
      graceMinutes: lateMarkPolicy.graceMinutes ?? 0,
      reason: requestedLateLoginReason
    });

    const createdSession = await transaction.attendanceSession.create({
      data: {
        attendanceDayId: attendanceDay.id,
        loginAt: now,
        lateLoginReason
      }
    });

    await recordAttendanceAuditEvent(transaction, session, {
      action: 'check_in',
      entityType: 'attendance_session',
      entityId: createdSession.id,
      summary: 'Attendance checked in',
      afterData: {
        attendanceDayId: attendanceDay.id,
        businessDateKey: context.businessDateKey,
        sessionId: createdSession.id,
        loginAt: createdSession.loginAt.toISOString(),
        lateLoginReason,
        workMode
      },
      metadata: {
        attendanceDayId: attendanceDay.id,
        businessDateKey: context.businessDateKey,
        employeeId: employee.id,
        sessionId: createdSession.id
      }
    });

    return transaction.attendanceDay.findFirst({
      where: {
        id: attendanceDay.id
      },
      include: {
        sessions: {
          include: {
            breaks: {
              orderBy: {
                breakStartAt: 'asc'
              }
            },
            breakSkipLogs: {
              orderBy: {
                createdAt: 'asc'
              }
            }
          },
          orderBy: {
            loginAt: 'asc'
          }
        }
      }
    });
  });

  logOperationalEvent('Attendance checked in', {
    tenantId: employee.tenantId,
    employeeId: employee.id,
    userId: employeeSession.userId,
    businessDateKey: context.businessDateKey
  });

  if (!day) {
    throw new ValidationError('Attendance day could not be loaded after check-in');
  }

  return formatEmployeeAttendanceDay(day, context, now, employee.workMode);
};

export const updateAttendanceWorkMode = async (
  session: TenantScopedSession,
  requestedWorkMode: string | null | undefined
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const now = new Date();
  const context = await resolveAttendanceContext(employee, now);
  await closeStaleAttendanceSessions(employee, context.businessDateKey);

  const day = await getAttendanceDayRecord(employee.tenantId, employee.id, context.businessDateKey);
  const activeSession = getActiveSession(day);

  if (!day || !activeSession) {
    throw new ConflictError('Check in before changing today\'s work mode');
  }

  const workMode = resolveDailyAttendanceWorkMode(employee.workMode, requestedWorkMode);

  if (day.workMode === workMode) {
    return formatEmployeeAttendanceDay(day, context, now, employee.workMode);
  }

  await prisma.$transaction(async (transaction) => {
    await transaction.attendanceDay.update({
      where: { id: day.id },
      data: {
        workMode,
        workModeChangedAt: now,
        workModeChangedByMembershipId: employeeSession.membershipId
      }
    });

    await recordAttendanceAuditEvent(transaction, session, {
      action: 'work_mode_update',
      entityType: 'attendance_day',
      entityId: day.id,
      summary: 'Attendance work mode updated',
      beforeData: {
        workMode: day.workMode,
        workModeChangedAt: day.workModeChangedAt?.toISOString() ?? null
      },
      afterData: {
        workMode,
        workModeChangedAt: now.toISOString()
      },
      metadata: {
        attendanceDayId: day.id,
        businessDateKey: day.businessDateKey,
        employeeId: employee.id,
        workMode
      }
    });
  });

  const updatedDay = await getAttendanceDayRecord(
    employee.tenantId,
    employee.id,
    context.businessDateKey
  );

  if (!updatedDay) {
    throw new ValidationError('Attendance day could not be loaded after work mode update');
  }

  return formatEmployeeAttendanceDay(updatedDay, context, now, employee.workMode);
};

const normalizeLogoutBreaks = (
  input: Array<{ breakStartAt?: string | null; breakEndAt?: string | null }> | undefined,
  activeSession: AttendanceSessionRecord,
  logoutAt: Date
) => {
  const normalizedBreaks = (input ?? [])
    .filter((attendanceBreak) => attendanceBreak.breakStartAt || attendanceBreak.breakEndAt)
    .map((attendanceBreak, index) => {
      const breakStartAt = new Date(attendanceBreak.breakStartAt ?? '');
      const breakEndAt = new Date(attendanceBreak.breakEndAt ?? '');

      if (Number.isNaN(breakStartAt.getTime())) {
        throw new ValidationError(`Break ${String(index + 1)} start time is invalid`);
      }

      if (Number.isNaN(breakEndAt.getTime())) {
        throw new ValidationError(`Break ${String(index + 1)} end time is invalid`);
      }

      if (breakEndAt <= breakStartAt) {
        throw new ValidationError(`Break ${String(index + 1)} end time must be after start time`);
      }

      if (breakStartAt < activeSession.loginAt) {
        throw new ValidationError('Break timing must stay inside the attendance session');
      }

      if (breakEndAt > logoutAt) {
        throw new ValidationError('Break timing must stay inside the attendance session');
      }

      const overlapsExistingBreak = activeSession.breaks.some((existingBreak) => {
        if (!existingBreak.breakEndAt) {
          return false;
        }

        return breaksOverlap(
          breakStartAt,
          breakEndAt,
          existingBreak.breakStartAt,
          existingBreak.breakEndAt
        );
      });

      if (overlapsExistingBreak) {
        throw new ConflictError('Entered break timing overlaps another break in this session');
      }

      return {
        breakStartAt,
        breakEndAt
      };
    })
    .sort((first, second) => first.breakStartAt.getTime() - second.breakStartAt.getTime());

  for (let index = 1; index < normalizedBreaks.length; index += 1) {
    if (
      breaksOverlap(
        normalizedBreaks[index - 1].breakStartAt,
        normalizedBreaks[index - 1].breakEndAt,
        normalizedBreaks[index].breakStartAt,
        normalizedBreaks[index].breakEndAt
      )
    ) {
      throw new ValidationError('Break rows must not overlap');
    }
  }

  return normalizedBreaks;
};

const normalizeSkippedScheduledBreaks = ({
  input,
  scheduleDay,
  activeSession,
  logoutAt,
  businessDateKey,
  timezone
}: {
  input:
    | Array<{
        scheduledBreakId?: string | null;
        name?: string | null;
        startTime?: string | null;
        endTime?: string | null;
        reason?: string | null;
      }>
    | undefined;
  scheduleDay: ReturnType<typeof getScheduleDaySnapshot>;
  activeSession: AttendanceSessionRecord;
  logoutAt: Date;
  businessDateKey: string;
  timezone: string;
}) => {
  const skippedBreaks = input ?? [];

  if (!skippedBreaks.length) {
    return [];
  }

  const seenBreakIds = new Set<string>();
  return skippedBreaks.map((skippedBreak, index) => {
    const reason = skippedBreak.reason?.trim() ?? '';

    if (reason.length < 3) {
      throw new ValidationError('Reason is required when skipping a scheduled break');
    }

    if (reason.length > 500) {
      throw new ValidationError('Skip break reason must be 500 characters or fewer');
    }

    const scheduledBreak =
      scheduleDay.breaks.find((workBreak) => workBreak.id === skippedBreak.scheduledBreakId) ??
      scheduleDay.breaks.find(
        (workBreak) =>
          workBreak.name === skippedBreak.name &&
          workBreak.startTime === skippedBreak.startTime &&
          workBreak.endTime === skippedBreak.endTime
      );

    if (!scheduledBreak) {
      throw new ValidationError(`Skipped break ${String(index + 1)} does not match the schedule`);
    }

    if (!scheduledBreak.autoApplyOnLogout) {
      throw new ValidationError(
        `Skipped break "${scheduledBreak.name}" is not configured for checkout confirmation`
      );
    }

    if (seenBreakIds.has(scheduledBreak.id)) {
      throw new ValidationError(`Skipped break "${scheduledBreak.name}" was submitted more than once`);
    }

    seenBreakIds.add(scheduledBreak.id);

    const breakStartAt = localDateTimeToUtc(
      businessDateKey,
      scheduledBreak.startTime,
      timezone
    );
    const breakEndAt = localDateTimeToUtc(
      businessDateKey,
      scheduledBreak.endTime,
      timezone
    );

    if (breakStartAt < activeSession.loginAt || breakEndAt > logoutAt || breakEndAt <= breakStartAt) {
      throw new ValidationError(
        `Skipped break "${scheduledBreak.name}" must stay inside the attendance session`
      );
    }

    const hasExistingBreak = activeSession.breaks.some((attendanceBreak) => {
      if (!attendanceBreak.breakEndAt) {
        return false;
      }

      return breaksOverlap(
        breakStartAt,
        breakEndAt,
        attendanceBreak.breakStartAt,
        attendanceBreak.breakEndAt
      );
    });

    if (hasExistingBreak) {
      throw new ConflictError(
        `Skipped break "${scheduledBreak.name}" overlaps an already recorded break`
      );
    }

    return {
      scheduledBreakName: scheduledBreak.name,
      scheduledBreakStartTime: scheduledBreak.startTime,
      scheduledBreakEndTime: scheduledBreak.endTime,
      reason
    };
  });
};

export const markAttendanceLogout = async (
  session: TenantScopedSession,
  input?: {
    breaks?: Array<{ breakStartAt?: string | null; breakEndAt?: string | null }>;
    skippedScheduledBreaks?: Array<{
      scheduledBreakId?: string | null;
      name?: string | null;
      startTime?: string | null;
      endTime?: string | null;
      reason?: string | null;
    }>;
  }
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const now = new Date();
  const context = await resolveAttendanceContext(employee, now);
  await closeStaleAttendanceSessions(employee, context.businessDateKey);
  const day = await getAttendanceDayRecord(employee.tenantId, employee.id, context.businessDateKey);
  const activeSession = getActiveSession(day);

  if (!day || !activeSession) {
    throw new ConflictError('No active attendance session is available to check out');
  }

  if (getActiveBreak(activeSession)) {
    throw new ConflictError('End the active break before checking out');
  }

  const logoutBreaks = normalizeLogoutBreaks(input?.breaks, activeSession, now);
  const skippedScheduledBreaks = normalizeSkippedScheduledBreaks({
    input: input?.skippedScheduledBreaks,
    scheduleDay: context.scheduleDay,
    activeSession,
    logoutAt: now,
    businessDateKey: context.businessDateKey,
    timezone: day.timezone
  });

  if (logoutBreaks.length && skippedScheduledBreaks.length) {
    throw new ValidationError('Apply breaks or skip scheduled breaks, not both');
  }

  const updatedDay = await prisma.$transaction(async (transaction) => {
    if (logoutBreaks.length) {
      await transaction.attendanceBreak.createMany({
        data: logoutBreaks.map((attendanceBreak) => ({
          attendanceSessionId: activeSession.id,
          breakStartAt: attendanceBreak.breakStartAt,
          breakEndAt: attendanceBreak.breakEndAt,
          source: 'auto_logout'
        }))
      });
    }

    if (skippedScheduledBreaks.length) {
      await transaction.attendanceBreakSkipLog.createMany({
        data: skippedScheduledBreaks.map((skippedBreak) => ({
          tenantId: employee.tenantId,
          employeeId: employee.id,
          attendanceDayId: day.id,
          attendanceSessionId: activeSession.id,
          businessDateKey: context.businessDateKey,
          scheduledBreakName: skippedBreak.scheduledBreakName,
          scheduledBreakStartTime: skippedBreak.scheduledBreakStartTime,
          scheduledBreakEndTime: skippedBreak.scheduledBreakEndTime,
          reason: skippedBreak.reason
        }))
      });
    }

    await transaction.attendanceSession.update({
      where: {
        id: activeSession.id
      },
      data: {
        logoutAt: now
      }
    });

    await recordAttendanceAuditEvent(transaction, session, {
      action: 'check_out',
      entityType: 'attendance_session',
      entityId: activeSession.id,
      summary: 'Attendance checked out',
      beforeData: {
        sessionId: activeSession.id,
        loginAt: activeSession.loginAt.toISOString(),
        logoutAt: activeSession.logoutAt?.toISOString() ?? null
      },
      afterData: {
        sessionId: activeSession.id,
        loginAt: activeSession.loginAt.toISOString(),
        logoutAt: now.toISOString(),
        breakCount: logoutBreaks.length,
        skippedScheduledBreakCount: skippedScheduledBreaks.length
      },
      metadata: {
        attendanceDayId: day.id,
        businessDateKey: context.businessDateKey,
        employeeId: employee.id,
        sessionId: activeSession.id,
        breakCount: logoutBreaks.length,
        skippedScheduledBreakCount: skippedScheduledBreaks.length
      }
    });

    return transaction.attendanceDay.findFirst({
      where: {
        id: day.id
      },
      include: {
        sessions: {
          include: {
            breaks: {
              orderBy: {
                breakStartAt: 'asc'
              }
            },
            breakSkipLogs: {
              orderBy: {
                createdAt: 'asc'
              }
            }
          },
          orderBy: {
            loginAt: 'asc'
          }
        }
      }
    });
  });

  logOperationalEvent('Attendance checked out', {
    tenantId: employee.tenantId,
    employeeId: employee.id,
    userId: employeeSession.userId,
    businessDateKey: context.businessDateKey
  });

  if (!updatedDay) {
    throw new ValidationError('Attendance day could not be loaded after check-out');
  }

  return formatEmployeeAttendanceDay(updatedDay, context, now, employee.workMode);
};

export const startBreak = async (session: TenantScopedSession) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const now = new Date();
  const context = await resolveAttendanceContext(employee, now);
  await closeStaleAttendanceSessions(employee, context.businessDateKey);
  const day = await getAttendanceDayRecord(employee.tenantId, employee.id, context.businessDateKey);
  const activeSession = getActiveSession(day);

  if (!day || !activeSession) {
    throw new ConflictError('Check in before starting a break');
  }

  if (getActiveBreak(activeSession)) {
    throw new ConflictError('A break is already active for this session');
  }

  const updatedDay = await prisma.$transaction(async (transaction) => {
    const createdBreak = await transaction.attendanceBreak.create({
      data: {
        attendanceSessionId: activeSession.id,
        breakStartAt: now,
        source: 'manual'
      }
    });

    await recordAttendanceAuditEvent(transaction, session, {
      action: 'break_start',
      entityType: 'attendance_break',
      entityId: createdBreak.id,
      summary: 'Attendance break started',
      afterData: {
        breakId: createdBreak.id,
        sessionId: activeSession.id,
        breakStartAt: createdBreak.breakStartAt.toISOString(),
        breakEndAt: createdBreak.breakEndAt?.toISOString() ?? null
      },
      metadata: {
        attendanceDayId: day.id,
        businessDateKey: context.businessDateKey,
        employeeId: employee.id,
        sessionId: activeSession.id,
        breakId: createdBreak.id
      }
    });

    return transaction.attendanceDay.findFirst({
      where: {
        id: day.id
      },
      include: {
        sessions: {
          include: {
            breaks: {
              orderBy: {
                breakStartAt: 'asc'
              }
            },
            breakSkipLogs: {
              orderBy: {
                createdAt: 'asc'
              }
            }
          },
          orderBy: {
            loginAt: 'asc'
          }
        }
      }
    });
  });

  logOperationalEvent('Attendance break started', {
    tenantId: employee.tenantId,
    employeeId: employee.id,
    userId: employeeSession.userId,
    businessDateKey: context.businessDateKey
  });

  if (!updatedDay) {
    throw new ValidationError('Attendance day could not be loaded after break start');
  }

  return formatEmployeeAttendanceDay(updatedDay, context, now, employee.workMode);
};

export const endBreak = async (session: TenantScopedSession) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const now = new Date();
  const context = await resolveAttendanceContext(employee, now);
  await closeStaleAttendanceSessions(employee, context.businessDateKey);
  const day = await getAttendanceDayRecord(employee.tenantId, employee.id, context.businessDateKey);
  const activeSession = getActiveSession(day);
  const activeBreak = getActiveBreak(activeSession);

  if (!day || !activeSession || !activeBreak) {
    throw new ConflictError('No active break is available to end');
  }

  const updatedDay = await prisma.$transaction(async (transaction) => {
    const endedBreak = await transaction.attendanceBreak.update({
      where: {
        id: activeBreak.id
      },
      data: {
        breakEndAt: now
      }
    });

    await recordAttendanceAuditEvent(transaction, session, {
      action: 'break_end',
      entityType: 'attendance_break',
      entityId: activeBreak.id,
      summary: 'Attendance break ended',
      beforeData: {
        breakId: activeBreak.id,
        breakStartAt: activeBreak.breakStartAt.toISOString(),
        breakEndAt: activeBreak.breakEndAt?.toISOString() ?? null
      },
      afterData: {
        breakId: endedBreak.id,
        breakStartAt: endedBreak.breakStartAt.toISOString(),
        breakEndAt: endedBreak.breakEndAt?.toISOString() ?? null
      },
      metadata: {
        attendanceDayId: day.id,
        businessDateKey: context.businessDateKey,
        employeeId: employee.id,
        sessionId: activeSession.id,
        breakId: activeBreak.id
      }
    });

    return transaction.attendanceDay.findFirst({
      where: {
        id: day.id
      },
      include: {
        sessions: {
          include: {
            breaks: {
              orderBy: {
                breakStartAt: 'asc'
              }
            },
            breakSkipLogs: {
              orderBy: {
                createdAt: 'asc'
              }
            }
          },
          orderBy: {
            loginAt: 'asc'
          }
        }
      }
    });
  });

  logOperationalEvent('Attendance break ended', {
    tenantId: employee.tenantId,
    employeeId: employee.id,
    userId: employeeSession.userId,
    businessDateKey: context.businessDateKey
  });

  if (!updatedDay) {
    throw new ValidationError('Attendance day could not be loaded after break end');
  }

  return formatEmployeeAttendanceDay(updatedDay, context, now, employee.workMode);
};

export const getEssAttendanceWorkspaceData = async (session: TenantScopedSession) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const referenceNow = new Date();
  const today = await getTodayAttendanceForEmployee(employee, employeeSession, referenceNow);
  const currentMonthKey =
    (today.businessDateKey ?? getBusinessDateKey(referenceNow, 'UTC')).slice(0, 7);
  const calendarMonth = await formatMonthData(
    employee,
    employeeSession,
    currentMonthKey,
    referenceNow
  );

  return {
    employee: {
      id: employee.id,
      displayName: employee.displayName,
      designation: employee.designation,
      joinDate: employee.joinDate?.toISOString() ?? null,
      directReportsCount: employee.directReports.length,
      isManager: employee.directReports.length > 0,
      office: employee.office,
      departmentName: employee.department?.name ?? null
    },
    today,
    calendarMonth
  };
};

export const getEssAttendancePageShellData = async (session: TenantScopedSession) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await measureAsync(
    'attendance.ess.shell.employee',
    () => getEmployeeBySession(employeeSession),
    {
      tenantId: employeeSession.tenantId,
      membershipId: employeeSession.membershipId
    }
  );
  const referenceNow = new Date();
  const today = await measureAsync(
    'attendance.ess.shell.today',
    () => getTodayAttendanceForEmployee(employee, employeeSession, referenceNow),
    {
      tenantId: employeeSession.tenantId,
      employeeId: employee.id
    }
  );

  return {
    employee: {
      id: employee.id,
      displayName: employee.displayName,
      designation: employee.designation,
      joinDate: employee.joinDate?.toISOString() ?? null,
      directReportsCount: employee.directReports.length,
      isManager: employee.directReports.length > 0,
      office: employee.office,
      departmentName: employee.department?.name ?? null
    },
    today,
    currentMonthKey:
      (today.businessDateKey ?? getBusinessDateKey(referenceNow, 'UTC')).slice(0, 7)
  };
};

export const getEssAttendanceCalendarMonthData = async (
  session: TenantScopedSession,
  monthKey: string
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await measureAsync(
    'attendance.ess.month.employee',
    () => getEmployeeBySession(employeeSession),
    {
      tenantId: employeeSession.tenantId,
      membershipId: employeeSession.membershipId,
      monthKey
    }
  );

  return measureAsync(
    'attendance.ess.month.format',
    () => formatMonthData(employee, employeeSession, monthKey, new Date()),
    {
      tenantId: employeeSession.tenantId,
      employeeId: employee.id,
      monthKey
    }
  );
};

export const getManagerTeamAttendanceSummary = async (
  session: TenantScopedSession,
  filters?: {
    fromDate?: string;
    toDate?: string;
    search?: string;
    attendanceState?: string;
    page?: number;
    pageSize?: number;
  }
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);

  if (!employee.directReports.length) {
    return null;
  }

  const directReportIds = new Set(employee.directReports.map((report) => report.id));
  const pageSize = [10, 25, 50].includes(filters?.pageSize ?? 25)
    ? filters?.pageSize ?? 25
    : 25;
  const requestedPage = Number.isInteger(filters?.page) && (filters?.page ?? 0) > 0
    ? filters?.page ?? 1
    : 1;
  const tenantData = await getTenantAttendanceWorkspaceData(employeeSession, {
    fromDate: filters?.fromDate,
    toDate: filters?.toDate
  });
  const searchTerm = filters?.search?.trim().toLowerCase() ?? '';
  const requestedAttendanceState = filters?.attendanceState?.trim() ?? '';
  const filteredReports = tenantData.reports
    .filter((report) => directReportIds.has(report.employeeId))
    .filter((report) => {
      if (!searchTerm) {
        return true;
      }

      return (
        report.displayName.toLowerCase().includes(searchTerm) ||
        (report.designation ?? '').toLowerCase().includes(searchTerm) ||
        (report.office ?? '').toLowerCase().includes(searchTerm) ||
        report.scheduleName.toLowerCase().includes(searchTerm)
      );
    })
    .filter((report) => {
      if (!requestedAttendanceState) {
        return true;
      }

      const legacyState = mapTenantAttendanceStateToLegacyManagerState(report.attendanceState);
      return (
        report.attendanceState === requestedAttendanceState ||
        legacyState === requestedAttendanceState
      );
    });
  const total = filteredReports.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const reports = filteredReports.slice((page - 1) * pageSize, page * pageSize).map((report) => ({
    employeeId: report.employeeId,
    displayName: report.displayName,
    designation: report.designation,
    office: report.office,
    businessDateKey: report.businessDateKey,
    timezone: report.timezone,
    scheduleName: report.scheduleName,
    attendanceState: report.attendanceState,
    attendanceLabel: report.attendanceLabel,
    totalWorkedLabel: report.totalWorkedLabel,
    active: report.active
  }));
  const directReportRows = filteredReports.filter((report) => directReportIds.has(report.employeeId));
  const uniqueDirectReports = new Set(directReportRows.map((report) => report.employeeId));
  const presentStates = new Set(['present', 'full_day', 'half_day', 'short_day']);
  const notMarkedStates = new Set(['attendance_not_marked', 'not_marked', 'missed']);
  const nonWorkingStates = new Set(['on_leave', 'holiday', 'off_day']);
  const markedEmployeeIds = new Set(
    directReportRows
      .filter((report) => !notMarkedStates.has(report.attendanceState))
      .map((report) => report.employeeId)
  );
  const activeEmployeeIds = new Set(
    directReportRows.filter((report) => report.active).map((report) => report.employeeId)
  );

  return {
    summary: {
      directReportsCount: uniqueDirectReports.size,
      markedCount: markedEmployeeIds.size,
      pendingCount: Math.max(0, uniqueDirectReports.size - markedEmployeeIds.size),
      attendanceRecords: total,
      presentCount: filteredReports.filter((report) => presentStates.has(report.attendanceState)).length,
      notMarkedCount: filteredReports.filter((report) => notMarkedStates.has(report.attendanceState)).length,
      activeCount: activeEmployeeIds.size,
      activeSessionCount: filteredReports.filter((report) => report.active).length,
      nonWorkingCount: filteredReports.filter((report) => nonWorkingStates.has(report.attendanceState)).length
    },
    reports,
    filters: tenantData.filters,
    pagination: {
      page,
      pageSize,
      total,
      totalPages
    }
  };
};

const mapTenantAttendanceStateToLegacyManagerState = (state: TenantAttendanceStatusKey) => {
  if (
    state === 'present' ||
    state === 'full_day' ||
    state === 'half_day' ||
    state === 'short_day'
  ) {
    return 'completed';
  }

  if (state === 'logged_in') {
    return 'active_session';
  }

  return 'not_marked';
};

export const getManagerTeamAttendanceExportData = async (
  session: TenantScopedSession,
  filters?: {
    fromDate?: string;
    toDate?: string;
    search?: string;
    attendanceState?: string;
  }
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const directReportIds = new Set(employee.directReports.map((report) => report.id));

  if (!directReportIds.size) {
    return {
      filters: normalizeTenantAttendanceDateRange(filters),
      reports: [] as Array<{
        employeeId: string;
        displayName: string;
        designation: string | null;
        office: string | null;
        businessDateKey: string;
        scheduleName: string;
        timezone: string;
        totalWorkedLabel: string;
    attendanceState: TenantAttendanceStatusKey;
    attendanceLabel: string;
    reportCode: string;
      }>
    };
  }

  const tenantData = await getTenantAttendanceWorkspaceData(session, {
    fromDate: filters?.fromDate,
    toDate: filters?.toDate
  });
  const searchTerm = filters?.search?.trim().toLowerCase() ?? '';
  const requestedAttendanceState = filters?.attendanceState?.trim() ?? '';

  const reports = tenantData.reports
    .filter((report) => directReportIds.has(report.employeeId))
    .filter((report) => {
      const matchesSearch =
        !searchTerm ||
        report.displayName.toLowerCase().includes(searchTerm) ||
        (report.designation ?? '').toLowerCase().includes(searchTerm) ||
        (report.office ?? '').toLowerCase().includes(searchTerm) ||
        report.scheduleName.toLowerCase().includes(searchTerm);

      const legacyState = mapTenantAttendanceStateToLegacyManagerState(report.attendanceState);
      const matchesAttendanceState =
        !requestedAttendanceState ||
        report.attendanceState === requestedAttendanceState ||
        legacyState === requestedAttendanceState;

      return matchesSearch && matchesAttendanceState;
    })
    .map((report) => ({
      employeeId: report.employeeId,
      displayName: report.displayName,
      designation: report.designation,
      office: report.office,
      businessDateKey: report.businessDateKey,
      scheduleName: report.scheduleName,
      timezone: report.timezone,
      totalWorkedLabel: report.totalWorkedLabel,
      attendanceState: report.attendanceState,
      attendanceLabel: report.attendanceLabel
    }));

  return {
    filters: tenantData.filters,
    reports
  };
};

const normalizeTenantAttendanceDateRange = (filters?: {
  fromDate?: string;
  toDate?: string;
}, defaultTodayKey?: string) => {
  const todayKey = defaultTodayKey ?? getBusinessDateKey(new Date(), 'UTC');
  let fromDateKey = filters?.fromDate?.trim() ?? '';
  let toDateKey = filters?.toDate?.trim() ?? '';

  if (fromDateKey) {
    parseBusinessDateKey(fromDateKey);
  }

  if (toDateKey) {
    parseBusinessDateKey(toDateKey);
  }

  if (fromDateKey && !toDateKey) {
    toDateKey = fromDateKey;
  }

  if (!fromDateKey && toDateKey) {
    fromDateKey = toDateKey;
  }

  if (!fromDateKey && !toDateKey) {
    fromDateKey = todayKey;
    toDateKey = todayKey;
  }

  if (fromDateKey > toDateKey) {
    [fromDateKey, toDateKey] = [toDateKey, fromDateKey];
  }

  return {
    fromDateKey,
    toDateKey,
    isRange: fromDateKey !== toDateKey
  };
};

const resolveTenantAttendanceStatus = ({
  hasAttendance,
  hasActiveSession,
  dayResult,
  hasApprovedLeave,
  hasHoliday,
  isOffDay,
  businessDateKey,
  todayKey
}: {
  hasAttendance: boolean;
  hasActiveSession: boolean;
  dayResult: AttendanceDayResult | null;
  hasApprovedLeave: boolean;
  hasHoliday: boolean;
  isOffDay: boolean;
  businessDateKey: string;
  todayKey: string;
}): {
  state: TenantAttendanceStatusKey;
  label: string;
} => {
  if (hasAttendance) {
    if (hasActiveSession) {
      return {
        state: 'logged_in',
        label: 'Loggedin'
      };
    }

    if (dayResult === 'full_day') {
      return {
        state: 'full_day',
        label: 'Full day'
      };
    }

    if (dayResult === 'half_day') {
      return {
        state: 'half_day',
        label: 'Half day'
      };
    }

    if (dayResult === 'short_day') {
      return {
        state: 'short_day',
        label: 'Short day'
      };
    }

    return businessDateKey < todayKey
      ? { state: 'missed', label: 'Missed' }
      : { state: 'attendance_not_marked', label: 'Attendance not marked' };
  }

  if (hasApprovedLeave) {
    return {
      state: 'on_leave',
      label: 'On leave'
    };
  }

  if (hasHoliday) {
    return {
      state: 'holiday',
      label: 'Holiday'
    };
  }

  if (isOffDay) {
    return {
      state: 'off_day',
      label: 'Off day'
    };
  }

  if (businessDateKey < todayKey) {
    return {
      state: 'missed',
      label: 'Missed'
    };
  }

  return {
    state: 'attendance_not_marked',
    label: 'Attendance not marked'
  };
};

const getAttendanceDayReportCode = (input: {
  attendanceState: TenantAttendanceStatusKey;
  liveActivityDetail: string;
  isLateMark: boolean;
}) => {
  if (input.isLateMark) {
    return 'P / LM';
  }

  if (
    input.attendanceState === 'full_day' ||
    input.attendanceState === 'present' ||
    input.attendanceState === 'logged_in'
  ) {
    return 'P';
  }

  if (input.attendanceState === 'half_day') {
    return 'HD';
  }

  if (input.attendanceState === 'short_day') {
    return 'SD';
  }

  if (input.attendanceState === 'on_leave') {
    const leaveDetail = input.liveActivityDetail.toLowerCase();
    if (leaveDetail.includes('lop') || leaveDetail.includes('loss of pay') || leaveDetail.includes('unpaid')) {
      return 'LOP';
    }
    if (leaveDetail.includes('sick') || /\bsl\b/i.test(input.liveActivityDetail)) {
      return 'SL';
    }
    if (leaveDetail.includes('casual') || /\bcl\b/i.test(input.liveActivityDetail)) {
      return 'CL';
    }
    return 'PL';
  }

  if (input.attendanceState === 'holiday') return 'NH';
  if (input.attendanceState === 'off_day') return 'WO';
  if (input.attendanceState === 'missed') return 'A';
  return '';
};

export const getTenantAttendanceWorkspaceData = async (
  session: Pick<TenantScopedSession, 'tenantId'>,
  filters?: {
    fromDate?: string;
    toDate?: string;
    search?: string;
    department?: string;
    attendanceState?: string;
    workMode?: string;
    page?: number;
    pageSize?: number;
  },
  options?: {
    /**
     * Default false: an employee without a resolvable work schedule fails the whole
     * request (existing behaviour, required for payroll). When true, such employees
     * are left out and returned in `skippedEmployees` instead.
     */
    skipEmployeesWithoutSchedule?: boolean;
    /** Limit the calculation to these employees (for example to recalculate one employee). */
    employeeIds?: string[];
  }
) => {
  const shouldPaginate = filters?.page !== undefined || filters?.pageSize !== undefined;
  const pageSize = [10, 25, 50].includes(filters?.pageSize ?? 25)
    ? (filters?.pageSize ?? 25)
    : 25;
  const requestedPage = Number.isInteger(filters?.page) && (filters?.page ?? 0) > 0
    ? filters?.page ?? 1
    : 1;
  const referenceNow = new Date();
  const tenantSettings = await prisma.tenantSettings.findUnique({
    where: {
      tenantId: session.tenantId
    },
    select: {
      defaultTimezone: true
    }
  });
  const tenantDefaultTimezone = tenantSettings?.defaultTimezone ?? 'Asia/Calcutta';
  const dateRange = normalizeTenantAttendanceDateRange(
    filters,
    getBusinessDateKey(referenceNow, tenantDefaultTimezone)
  );
  const rangeStart = toBusinessDate(dateRange.fromDateKey);
  const rangeEnd = toBusinessDate(dateRange.toDateKey);
  const rangeStartCursor = toBusinessDateReference(dateRange.fromDateKey);
  const rangeEndCursor = toBusinessDateReference(dateRange.toDateKey);
  const rangeDateKeys = buildBusinessDateKeysInRange(rangeStart, rangeEnd);
  const todayBusinessDateKeyByTimezone = new Map<string, string>();

  const loadedEmployees = await prisma.employee.findMany({
    where: {
      tenantId: session.tenantId,
      ...(options?.employeeIds ? { id: { in: options.employeeIds } } : {}),
      AND: [
        { OR: [{ joinDate: null }, { joinDate: { lte: rangeEnd } }] },
        { OR: [{ exitDetails: null }, { exitDetails: { lastWorkingDay: null } },
          { exitDetails: { lastWorkingDay: { gte: rangeStart } } }] },
        { OR: [{ employmentStatus: 'active' },
          { exitDetails: { lastWorkingDay: { gte: rangeStart } } },
          { attendanceDays: { some: { businessDate: { gte: rangeStart, lte: rangeEnd }, sessions: { some: {} } } } }] }
      ]
    },
    include: {
      exitDetails: { select: { lastWorkingDay: true } },
      department: {
        select: {
          id: true,
          name: true
        }
      },
      personalDetails: {
        select: {
          phone: true
        }
      }
    },
    orderBy: {
      displayName: 'asc'
    }
  });

  if (loadedEmployees.length === 0) {
    return {
      skippedEmployees: [] as Array<{
        employeeId: string;
        displayName: string;
        employeeCode: string | null;
        reason: string;
      }>,
      summary: {
        employeeCount: 0,
        markedCount: 0,
        activeCount: 0,
        pendingCount: 0,
        presentCount: 0,
        absentCount: 0,
        nonWorkingCount: 0
      },
      reports: [],
      filterOptions: {
        departments: [],
        attendanceStates: [],
        workModes: [],
        employees: []
      },
      pagination: {
        page: 1,
        pageSize,
        total: 0,
        totalPages: 1
      },
      filters: dateRange
    };
  }

  const [attendanceDays, approvedLeaveRequests, holidays, scheduleOutcomes] =
    await Promise.all([
      prisma.attendanceDay.findMany({
        where: {
          tenantId: session.tenantId,
          employeeId: {
            in: loadedEmployees.map((employee) => employee.id)
          },
          businessDate: {
            gte: rangeStart,
            lte: rangeEnd
          }
        },
        include: {
          sessions: {
            include: {
              breaks: {
                orderBy: {
                  breakStartAt: 'asc'
                }
              }
            },
            orderBy: {
              loginAt: 'asc'
            }
          }
        },
        orderBy: [{ employeeId: 'asc' }, { businessDate: 'asc' }]
      }),
      prisma.leaveRequest.findMany({
        where: {
          tenantId: session.tenantId,
          employeeId: {
            in: loadedEmployees.map((employee) => employee.id)
          },
          status: 'approved',
          startDate: {
            lte: rangeEnd
          },
          endDate: {
            gte: rangeStart
          }
        },
        select: {
          employeeId: true,
          leaveType: true,
          leaveTypeRecord: {
            select: {
              code: true
            }
          },
          halfDayPlacement: true,
          startDate: true,
          endDate: true,
          allocations: {
            select: {
              startDate: true,
              endDate: true,
              totalDays: true,
              paidDays: true,
              lopDays: true
            }
          }
        }
      }),
      prisma.holiday.findMany({
        where: {
          tenantId: session.tenantId,
          holidayDate: {
            gte: rangeStart,
            lte: rangeEnd
          },
          OR: [
            {
              scope: 'tenant',
              departmentId: null
            },
            {
              scope: 'department',
              departmentId: {
                in: Array.from(
                  new Set(
                    loadedEmployees
                      .map((employee) => employee.department?.id)
                      .filter((departmentId): departmentId is string => Boolean(departmentId))
                  )
                )
              }
            }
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
        orderBy: [{ holidayDate: 'asc' }, { scope: 'asc' }]
      }),
      resolveMonthScheduleContextMapsBatch(
        session.tenantId,
        loadedEmployees.map((employee): MonthScheduleResolutionRequest => ({
          employee: {
            id: employee.id,
            tenantId: employee.tenantId,
            departmentId: employee.departmentId,
            officeId: employee.officeId,
            office: employee.office
          },
          monthCursorStart: rangeStartCursor,
          monthCursorEnd: rangeEndCursor,
          monthQueryStart: rangeStart,
          monthQueryEnd: rangeEnd
        }))
      )
    ]);

  const attendanceDaysByEmployeeAndDate = new Map<string, Map<string, AttendanceDayRecord>>();
  for (const day of attendanceDays) {
    const daysByDate =
      attendanceDaysByEmployeeAndDate.get(day.employeeId) ??
      new Map<string, AttendanceDayRecord>();
    daysByDate.set(day.businessDateKey, day);
    attendanceDaysByEmployeeAndDate.set(day.employeeId, daysByDate);
  }

  const scheduleContextByEmployee = new Map<string, Map<string, ResolvedMonthScheduleContext>>();
  const skippedEmployees: Array<{
    employeeId: string;
    displayName: string;
    employeeCode: string | null;
    reason: string;
  }> = [];
  scheduleOutcomes.forEach((outcome, index) => {
    const loadedEmployee = loadedEmployees[index];

    if (outcome.ok) {
      scheduleContextByEmployee.set(loadedEmployee.id, outcome.contexts);
      return;
    }

    if (!options?.skipEmployeesWithoutSchedule) {
      throw outcome.error;
    }

    skippedEmployees.push({
      employeeId: loadedEmployee.id,
      displayName: loadedEmployee.displayName,
      employeeCode: loadedEmployee.employeeCode,
      reason: outcome.error.message
    });
  });
  const employees =
    skippedEmployees.length > 0
      ? loadedEmployees.filter((employee) => scheduleContextByEmployee.has(employee.id))
      : loadedEmployees;
  const holidaySnapshots = holidays.map((holiday) => buildHolidaySnapshot(holiday));
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const inRangeHolidayLookupByDepartment = new Map<string | null, Map<string, HolidaySnapshot>>();
  const getInRangeHolidayLookup = (departmentId: string | null) => {
    const cached = inRangeHolidayLookupByDepartment.get(departmentId);

    if (cached) {
      return cached;
    }

    const lookup = buildHolidayLookupMap(holidaySnapshots, departmentId);
    inRangeHolidayLookupByDepartment.set(departmentId, lookup);
    return lookup;
  };

  // Leaves that reach outside the report range need schedule and holiday data for their
  // full range. Collect them first and resolve in two batched calls instead of querying
  // inside the loop.
  const extendedScheduleRequests: MonthScheduleResolutionRequest[] = [];
  const extendedHolidayRequests: HolidayRangeRequest[] = [];
  const leavePlans: Array<{
    leaveRequest: (typeof approvedLeaveRequests)[number];
    employee: (typeof employees)[number];
    leaveKeys: string[];
    existingSchedule: Map<string, ResolvedMonthScheduleContext>;
    scheduleRequestIndex: number | null;
    holidayRequestIndex: number | null;
  }> = [];
  for (const leaveRequest of approvedLeaveRequests) {
    const employee = employeeById.get(leaveRequest.employeeId);

    if (!employee) {
      continue;
    }

    const leaveKeys = buildBusinessDateKeysInRange(leaveRequest.startDate, leaveRequest.endDate);
    const existingSchedule = scheduleContextByEmployee.get(employee.id)!;
    const needsScheduleResolution = !leaveKeys.every((key) => existingSchedule.has(key));
    const needsHolidayResolution = !(
      leaveRequest.startDate >= rangeStart && leaveRequest.endDate <= rangeEnd
    );

    leavePlans.push({
      leaveRequest,
      employee,
      leaveKeys,
      existingSchedule,
      scheduleRequestIndex: needsScheduleResolution
        ? extendedScheduleRequests.push({
            employee,
            monthCursorStart: toBusinessDateReference(leaveKeys[0]),
            monthCursorEnd: toBusinessDateReference(leaveKeys[leaveKeys.length - 1]),
            monthQueryStart: leaveRequest.startDate,
            monthQueryEnd: leaveRequest.endDate
          }) - 1
        : null,
      holidayRequestIndex: needsHolidayResolution
        ? extendedHolidayRequests.push({
            departmentId: employee.departmentId,
            start: leaveRequest.startDate,
            end: leaveRequest.endDate
          }) - 1
        : null
    });
  }
  const [extendedScheduleOutcomes, extendedHolidayLookups] = await Promise.all([
    resolveMonthScheduleContextMapsBatch(session.tenantId, extendedScheduleRequests),
    resolveHolidayLookupMapsForRanges(session.tenantId, extendedHolidayRequests)
  ]);
  const approvedLeaveByEmployeeAndDate = new Map<
    string,
    {
      leaveType: string;
      leaveTypeCode: string | null;
      paidFraction: number | null;
      lopFraction: number | null;
    }
  >();
  for (const plan of leavePlans) {
    const { leaveRequest, employee, leaveKeys } = plan;
    let leaveSchedule = plan.existingSchedule;

    if (plan.scheduleRequestIndex !== null) {
      const outcome = extendedScheduleOutcomes[plan.scheduleRequestIndex];

      if (!outcome.ok) {
        throw outcome.error;
      }

      leaveSchedule = outcome.contexts;
    }

    const leaveHolidays =
      plan.holidayRequestIndex === null
        ? getInRangeHolidayLookup(employee.departmentId)
        : extendedHolidayLookups[plan.holidayRequestIndex];
    const hasAllocations = leaveRequest.allocations.length > 0;
    const requestStartKey = leaveRequest.startDate.toISOString().slice(0, 10);
    const requestEndKey = leaveRequest.endDate.toISOString().slice(0, 10);
    const distributed = distributeApprovedLeave(leaveKeys.map(dateKey => ({
      dateKey,
      weight: (leaveRequest.halfDayPlacement === 'start' && dateKey === requestStartKey) ||
        (leaveRequest.halfDayPlacement === 'end' && dateKey === requestEndKey) ? 0.5 : 1,
      isWorkingDay: Boolean(leaveSchedule.get(dateKey)?.scheduleDay.enabled) && !leaveHolidays.has(dateKey)
    })), leaveRequest.allocations.map(allocation => ({
      startDate: allocation.startDate, endDate: allocation.endDate,
      totalDays: Number(allocation.totalDays), paidDays: Number(allocation.paidDays), lopDays: Number(allocation.lopDays)
    })));

    for (const businessDateKey of leaveKeys) {
      if (businessDateKey < dateRange.fromDateKey || businessDateKey > dateRange.toDateKey) continue;
      if (hasAllocations && !distributed.has(businessDateKey)) continue;
      const leaveMapKey = `${leaveRequest.employeeId}:${businessDateKey}`;
      if (!approvedLeaveByEmployeeAndDate.has(leaveMapKey)) {
        const paidFraction = hasAllocations ? distributed.get(businessDateKey)!.paidFraction : null;
        const lopFraction = hasAllocations ? distributed.get(businessDateKey)!.lopFraction : null;


        approvedLeaveByEmployeeAndDate.set(leaveMapKey, {
          leaveType: leaveRequest.leaveType,
          leaveTypeCode: leaveRequest.leaveTypeRecord?.code ?? null,
          paidFraction,
          lopFraction
        });
      }
    }
  }

  const holidayLookupByDepartment = new Map<string | null, Map<string, AttendanceHolidaySnapshot>>();
  const uniqueDepartmentIds = Array.from(
    new Set(employees.map((employee) => employee.department?.id ?? null))
  );

  for (const departmentId of uniqueDepartmentIds) {
    holidayLookupByDepartment.set(
      departmentId,
      buildHolidayLookupMap(holidaySnapshots, departmentId)
    );
  }

  const reports: Array<{
    reportId: string;
    employeeId: string;
    employeeCode: string | null;
    displayName: string;
    joinDate: string | null;
    lastWorkingDay: string | null;
    isScheduledWorkingDay: boolean;
    isHoliday: boolean;
    paidLeaveFraction: number;
    lopLeaveFraction: number;
    email: string;
    phone: string | null;
    designation: string | null;
    departmentName: string | null;
    office: string | null;
    businessDateKey: string;
    rangeStartKey: string;
    rangeEndKey: string;
    timezone: string;
    scheduleName: string;
    scheduleSourceLabel: string;
    scheduleStartTime: string | null;
    scheduleEndTime: string | null;
    loginTimeLabel: string;
    logoutTimeLabel: string;
     attendanceState: TenantAttendanceStatusKey;
     attendanceLabel: string;
     reportCode: string;
     workMode: AttendanceWorkMode | null;
    nextAction: string;
    totalWorkedMinutes: number;
    totalWorkedLabel: string;
    scheduledWorkMinutes: number;
    exceededWorkMinutes: number;
    totalBreakLabel: string;
    totalBreakMinutes: number;
    loginLateMinutes: number | null;
    lateMarkEnabled: boolean;
    lateMarkGraceMinutes: number | null;
    logoutLateMinutes: number | null;
    logoutGraceMinutes: number | null;
    allowedLateMarksPerMonth: number | null;
    lateMarkPenaltyMode: 'lop' | 'lop_half_day' | null;
    isLateMark: boolean;
    liveActivity: {
      state: TenantAttendanceLiveActivityKey;
      label: string;
      detail: string;
    };
    active: boolean;
    firstLoginAt: string | null;
    lastLogoutAt: string | null;
  }> = [];

  for (const employee of employees) {
    const scheduleContextMap =
      scheduleContextByEmployee.get(employee.id) ??
      new Map<string, ResolvedMonthScheduleContext>();
    const daysByDate =
      attendanceDaysByEmployeeAndDate.get(employee.id) ??
      new Map<string, AttendanceDayRecord>();
    const holidayLookup =
      holidayLookupByDepartment.get(employee.department?.id ?? null) ??
      new Map<string, AttendanceHolidaySnapshot>();
    const targetDates = dateRange.isRange ? rangeDateKeys : [dateRange.toDateKey];

    for (const businessDateKey of targetDates) {
      const day = daysByDate.get(businessDateKey) ?? null;
      const scheduleContext = scheduleContextMap.get(businessDateKey);
      const timezone =
        day?.timezone ??
        scheduleContext?.resolution.workSchedule.timezone ??
        'Asia/Kolkata';
      let todayBusinessDateKey = todayBusinessDateKeyByTimezone.get(timezone);

      if (!todayBusinessDateKey) {
        todayBusinessDateKey = getBusinessDateKey(referenceNow, timezone);
        todayBusinessDateKeyByTimezone.set(timezone, todayBusinessDateKey);
      }

      const dayState = day
        ? buildAttendanceState(
            day,
            businessDateKey === todayBusinessDateKey
              ? referenceNow
              : toBusinessDateEnd(businessDateKey, timezone)
          )
        : null;
      const dayResult =
        dayState && scheduleContext
          ? classifyAttendanceDayResult({
              totalWorkedMinutes: dayState.totalWorkedMinutes,
              totalBreakMinutes: dayState.totalBreakMinutes,
              scheduleDay: scheduleContext.scheduleDay
            }).dayResult
          : null;
      const hasActiveSession = dayState?.state === 'active_session' || dayState?.state === 'on_break';
      const hasAttendance = day !== null && day.sessions.length > 0;
      const activeSession = getActiveSession(day);
      const activeBreak = getActiveBreak(activeSession);
      const leaveKey = `${employee.id}:${businessDateKey}`;
      const leave = approvedLeaveByEmployeeAndDate.get(leaveKey) ?? null;
      const holidayLookupKey =
        scheduleContext?.holidayLookupKey ?? businessDateKey;
      const holiday = holidayLookup.get(holidayLookupKey) ?? null;
      const status = resolveTenantAttendanceStatus({
        hasAttendance,
        hasActiveSession,
        dayResult,
        hasApprovedLeave: leave !== null,
        hasHoliday: holiday !== null,
        isOffDay: scheduleContext ? !scheduleContext.scheduleDay.enabled : false,
        businessDateKey,
        todayKey: todayBusinessDateKey
      });

      let firstLoginAt: Date | null = null;
      let lastLogoutAt: Date | null = null;

      if (day && day.sessions.length > 0) {
        for (const sessionRecord of day.sessions) {
          if (!firstLoginAt || sessionRecord.loginAt < firstLoginAt) {
            firstLoginAt = sessionRecord.loginAt;
          }

          if (sessionRecord.logoutAt && (!lastLogoutAt || sessionRecord.logoutAt > lastLogoutAt)) {
            lastLogoutAt = sessionRecord.logoutAt;
          }
        }
      }
      const totalWorkedMinutes = dayState?.totalWorkedMinutes ?? 0;
      const scheduledWorkMinutes = scheduleContext?.scheduleDay.enabled
        ? scheduleContext.scheduleDay.dailyMinutes
        : 0;
      const exceededWorkMinutes =
        scheduledWorkMinutes > 0
          ? Math.max(0, totalWorkedMinutes - scheduledWorkMinutes)
          : 0;
      const totalBreakMinutes = dayState?.totalBreakMinutes ?? 0;
      const scheduleStartTime = scheduleContext?.scheduleDay.startTime ?? null;
      const scheduleEndTime = scheduleContext?.scheduleDay.endTime ?? null;
      const lateMarkPolicy = resolveAttendanceReportLateMarkPolicy({
        resolution: scheduleContext?.resolution ?? null,
        scheduleDay: scheduleContext?.scheduleDay ?? null
      });
      const loginLateMinutes =
        firstLoginAt && scheduleStartTime
          ? calculateLoginLateMinutes(
              firstLoginAt,
              localDateTimeToUtc(businessDateKey, scheduleStartTime, timezone)
            )
          : null;
      const logoutGraceMinutes = scheduleContext?.resolution.workSchedule.logoutGraceMinutes ?? null;
      const logoutLateMinutes =
        lastLogoutAt && scheduleEndTime
          ? Math.max(
              0,
              Math.round(
                (lastLogoutAt.getTime() -
                  localDateTimeToUtc(businessDateKey, scheduleEndTime, timezone).getTime()) /
                  60_000
              )
            )
          : null;
      const isLateMark =
        lateMarkPolicy.enabled &&
        isAttendanceStatusEligibleForLateMark(status.state) &&
        !hasActiveSession &&
        (loginLateMinutes ?? 0) > (lateMarkPolicy.graceMinutes ?? 0);
      const liveActivity = (() => {
        if (dayState?.state === 'on_break' && activeBreak) {
          return {
            state: 'on_break' as const,
            label: 'On break',
            detail: `Since ${formatTimestampTimeOnlyInTimezone(activeBreak.breakStartAt, timezone)}`
          };
        }

        if (dayState?.state === 'active_session' && activeSession) {
          return {
            state: 'working' as const,
            label: 'Working now',
            detail: `Since ${formatTimestampTimeOnlyInTimezone(activeSession.loginAt, timezone)}`
          };
        }

        if (hasAttendance) {
          return {
            state: 'logged_out' as const,
            label: 'Logged out',
            detail: lastLogoutAt
              ? `At ${formatTimestampTimeOnlyInTimezone(lastLogoutAt, timezone)}`
              : 'Session closed'
          };
        }

        if (status.state === 'on_leave') {
          return {
            state: 'on_leave' as const,
            label: 'On leave',
            detail: leave?.leaveType ?? 'Approved leave'
          };
        }

        if (status.state === 'holiday') {
          return {
            state: 'holiday' as const,
            label: 'Holiday',
            detail: holiday?.name ?? 'Tenant holiday'
          };
        }

        if (status.state === 'off_day') {
          return {
            state: 'off_day' as const,
            label: 'Weekly off',
            detail: 'Scheduled off day'
          };
        }

        if (status.state === 'missed') {
          return {
            state: 'missed' as const,
            label: 'Not logged in',
            detail: 'Past day missed'
          };
        }

        return {
          state: 'not_started' as const,
          label: 'Not started',
          detail: businessDateKey === todayBusinessDateKey ? 'No login yet' : 'No session'
        };
      })();
      const nextAction = hasAttendance
        ? dayState?.nextAction ?? 'Attendance is recorded for this day.'
        : status.state === 'on_leave'
          ? `On leave${leave?.leaveType ? ` (${leave.leaveType})` : ''}.`
          : status.state === 'holiday'
            ? holiday?.name
              ? `${holiday.name} holiday.`
              : 'Holiday.'
            : status.state === 'off_day'
              ? 'Configured off day in the work schedule.'
              : status.state === 'missed'
                ? 'Attendance was not marked for this past day.'
                : businessDateKey === todayBusinessDateKey
                  ? 'Attendance is not marked yet for today.'
                  : 'Attendance is not marked yet for the selected day.';
      const leaveCode = leave
        ? leave.paidFraction === null || leave.lopFraction === null
          ? leave.leaveTypeCode ?? mapAttendanceLeaveTypeToReportCode(leave.leaveType)
          : resolveAttendanceLeaveDisplayCode({
              leaveTypeCode: leave.leaveTypeCode,
              leaveType: leave.leaveType,
              paidFraction: leave.paidFraction,
              lopFraction: leave.lopFraction
            })
        : null;
      const baseReportCode = status.state === 'logged_in'
        ? dayResult === 'full_day' ? 'P' : dayResult === 'half_day' ? 'HD' : dayResult === 'short_day' ? 'SD' : ''
        : getAttendanceDayReportCode({
        attendanceState: status.state,
        liveActivityDetail: liveActivity.detail,
        isLateMark
      });
      const reportCode =
        !isLateMark && status.state === 'half_day' && leaveCode
          ? `HD/${leaveCode}`
          : !isLateMark && status.state === 'on_leave' && leaveCode
            ? leaveCode && (leave?.paidFraction ?? 0) + (leave?.lopFraction ?? 0) < 1 &&
                leave?.paidFraction !== null && businessDateKey < todayBusinessDateKey
              ? `${leaveCode}/A` : leaveCode
            : baseReportCode;

      reports.push({
        reportId: `${employee.id}:${businessDateKey}`,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        displayName: employee.displayName,
        joinDate: employee.joinDate?.toISOString() ?? null,
        lastWorkingDay: employee.exitDetails?.lastWorkingDay?.toISOString() ?? null,
        isScheduledWorkingDay: scheduleContext?.scheduleDay.enabled ?? false,
        isHoliday: holiday !== null,
        paidLeaveFraction: leave?.paidFraction ?? 0,
        lopLeaveFraction: leave?.lopFraction ?? 0,
        email: employee.email,
        phone: employee.personalDetails?.phone ?? null,
        designation: employee.designation,
        departmentName: employee.department?.name ?? null,
        office: employee.office,
        businessDateKey,
        rangeStartKey: dateRange.fromDateKey,
        rangeEndKey: dateRange.toDateKey,
        timezone,
        scheduleName:
          scheduleContext?.resolution.workSchedule.name ??
          day?.workScheduleName ??
          'No schedule',
        scheduleSourceLabel:
          scheduleContext?.resolution.sourceLabel ??
          day?.workScheduleSourceLabel ??
          'Unresolved',
        scheduleStartTime,
        scheduleEndTime,
        loginTimeLabel: formatTimestampTimeOnlyInTimezone(firstLoginAt, timezone),
        logoutTimeLabel: hasActiveSession
          ? 'Active'
          : formatTimestampTimeOnlyInTimezone(lastLogoutAt, timezone),
        attendanceState: status.state,
        attendanceLabel: status.label,
        reportCode,
        workMode: day?.workMode ?? null,
        nextAction,
        totalWorkedMinutes,
        totalWorkedLabel: formatMinutesAsHours(totalWorkedMinutes),
        scheduledWorkMinutes,
        exceededWorkMinutes,
        totalBreakLabel: formatMinutesAsHours(totalBreakMinutes),
        totalBreakMinutes,
        loginLateMinutes,
        lateMarkEnabled: lateMarkPolicy.enabled,
        lateMarkGraceMinutes: lateMarkPolicy.graceMinutes,
        logoutLateMinutes,
        logoutGraceMinutes,
        allowedLateMarksPerMonth: lateMarkPolicy.allowedLateMarksPerMonth,
        lateMarkPenaltyMode: lateMarkPolicy.penaltyMode,
        isLateMark,
        liveActivity,
        active: hasActiveSession,
        firstLoginAt: firstLoginAt?.toISOString() ?? null,
        lastLogoutAt: lastLogoutAt?.toISOString() ?? null
      });
    }
  }

  reports.sort((left, right) => {
    if (dateRange.isRange) {
      return (
        left.businessDateKey.localeCompare(right.businessDateKey) ||
        left.displayName.localeCompare(right.displayName)
      );
    }

    return left.displayName.localeCompare(right.displayName);
  });

  const markedEmployeeIds = new Set(
    reports
      .filter(
        (report) =>
          report.attendanceState === 'present' ||
          report.attendanceState === 'full_day' ||
          report.attendanceState === 'half_day' ||
          report.attendanceState === 'short_day' ||
          report.attendanceState === 'logged_in'
      )
      .map((report) => report.employeeId)
  );
  const pendingEmployeeIds = new Set(
    employees
      .filter(
        (employee) =>
          !reports.some(
            (report) =>
              report.employeeId === employee.id &&
              (report.attendanceState === 'present' ||
                report.attendanceState === 'full_day' ||
                report.attendanceState === 'half_day' ||
                report.attendanceState === 'short_day' ||
                report.attendanceState === 'logged_in')
          )
      )
      .map((employee) => employee.id)
  );
  const activeEmployeeIds = new Set(
    reports
      .filter(
        (report) => report.businessDateKey === dateRange.toDateKey && report.active
      )
      .map((report) => report.employeeId)
  );

  const availableDepartments = Array.from(
    new Set(
      reports
        .map((report) => report.departmentName?.trim())
        .filter((department): department is string => Boolean(department))
    )
  ).sort((left, right) => left.localeCompare(right));
  const availableAttendanceStates = Array.from(
    new Set(reports.map((report) => report.attendanceState))
  );
  const availableWorkModes = Array.from(
    new Set(reports.map((report) => report.workMode).filter((workMode): workMode is 'wfo' | 'wfh' => Boolean(workMode)))
  );
  const availableEmployees = Array.from(
    new Map(
      reports.map((report) => [
        report.employeeId,
        {
          employeeId: report.employeeId,
          displayName: report.displayName,
          employeeCode: report.employeeCode,
          departmentName: report.departmentName
        }
      ])
    ).values()
  ).sort((left, right) => left.displayName.localeCompare(right.displayName));
  const searchTerm = filters?.search?.trim().toLowerCase() ?? '';
  const departmentFilter = filters?.department?.trim() ?? '';
  const attendanceStateFilter = filters?.attendanceState?.trim() ?? '';
  const attendanceStateFilters = attendanceStateFilter
    ? attendanceStateFilter.split(',').map((state) => state.trim()).filter(Boolean)
    : [];
  const workModeFilter = filters?.workMode?.trim() ?? '';
  const filteredReports = reports.filter((report) => {
    const matchesSearch =
      !searchTerm ||
      report.displayName.toLowerCase().includes(searchTerm) ||
      (report.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
      (report.phone ?? '').toLowerCase().includes(searchTerm) ||
      report.email.toLowerCase().includes(searchTerm);
    const matchesDepartment = !departmentFilter || report.departmentName === departmentFilter;
    const matchesAttendanceState =
      attendanceStateFilters.length === 0 || attendanceStateFilters.includes(report.attendanceState);
    const matchesWorkMode = !workModeFilter || report.workMode === workModeFilter;

    return matchesSearch && matchesDepartment && matchesAttendanceState && matchesWorkMode;
  });
  const total = filteredReports.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);

  return {
    skippedEmployees,
    summary: {
      employeeCount: employees.length,
      markedCount: markedEmployeeIds.size,
      activeCount: activeEmployeeIds.size,
      pendingCount: pendingEmployeeIds.size,
      presentCount: reports.filter((report) =>
        report.attendanceState === 'present' ||
        report.attendanceState === 'full_day' ||
        report.attendanceState === 'half_day' ||
        report.attendanceState === 'short_day' ||
        report.attendanceState === 'logged_in'
      ).length,
      absentCount: reports.filter((report) =>
        report.attendanceState === 'missed' ||
        report.attendanceState === 'attendance_not_marked'
      ).length,
      nonWorkingCount: reports.filter((report) =>
        report.attendanceState === 'on_leave' ||
        report.attendanceState === 'holiday' ||
        report.attendanceState === 'off_day'
      ).length
    },
    reports: shouldPaginate
      ? filteredReports.slice((page - 1) * pageSize, page * pageSize)
      : filteredReports,
    filterOptions: {
      departments: availableDepartments,
      attendanceStates: availableAttendanceStates,
      workModes: availableWorkModes,
      employees: availableEmployees
    },
    pagination: {
      page,
      pageSize,
      total,
      totalPages
    },
    filters: dateRange
  };
};

const isValidAttendanceReportMonthKey = (value: string) =>
  /^\d{4}-\d{2}$/.test(value);

const getLastDateKeyOfAttendanceReportMonth = (monthKey: string) => {
  const [yearPart, monthPart] = monthKey.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new ValidationError('Report month is invalid');
  }

  const lastDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${monthKey}-${lastDate.toString().padStart(2, '0')}`;
};

const formatAttendanceReportMonthLabel = (monthKey: string) => {
  const [yearPart, monthPart] = monthKey.split('-');
  return new Intl.DateTimeFormat('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(Number(yearPart), Number(monthPart) - 1, 1)));
};

const formatAttendanceReportWeekday = (dateKey: string) =>
  new Intl.DateTimeFormat('en', {
    weekday: 'short',
    timeZone: 'UTC'
  }).format(new Date(`${dateKey}T00:00:00.000Z`)).slice(0, 1);

const getAttendanceReportJoinDateKey = (joinDate: Date | string | null | undefined) => {
  if (!joinDate) {
    return null;
  }

  if (joinDate instanceof Date) {
    return joinDate.toISOString().slice(0, 10);
  }

  return joinDate.slice(0, 10);
};

const isAttendanceReportDateBeforeJoinDate = (
  dateKey: string,
  joinDate: Date | string | null | undefined
) => {
  const joinDateKey = getAttendanceReportJoinDateKey(joinDate);
  return joinDateKey ? dateKey < joinDateKey : false;
};

const mapAttendanceStateToReportCode = (
  report: Awaited<ReturnType<typeof getTenantAttendanceWorkspaceData>>['reports'][number]
) => {
  return getAttendanceDayReportCode({
    attendanceState: report.attendanceState,
    liveActivityDetail: report.liveActivity.detail,
    isLateMark: false
  });
};

type WorkspaceReportEntry = Awaited<ReturnType<typeof getTenantAttendanceWorkspaceData>>['reports'][number];

/**
 * Applies a tenant-admin adjustment to one calculated day before the late-mark sequence is worked
 * out. "Count as full day" turns a plain half day into a full day (a late login on it then counts as
 * a late mark unless the late mark is waived); "waive late mark" removes the late mark. Because the
 * sequence is calculated afterwards, later late marks and penalties are renumbered automatically.
 * An adjustment that no longer fits the day (for example attendance was corrected) has no effect.
 */
const applyReportDayOverride = (
  report: WorkspaceReportEntry,
  override: ReportDayOverride | undefined
): WorkspaceReportEntry => {
  if (!override) {
    return report;
  }

  const isShortDay = report.attendanceState === 'half_day' || report.attendanceState === 'short_day';
  const canTreatAsFullDay =
    isShortDay &&
    (report.reportCode === 'HD' || report.reportCode === 'SD') &&
    report.paidLeaveFraction === 0 &&
    report.lopLeaveFraction === 0 &&
    !report.active &&
    report.isScheduledWorkingDay &&
    !report.isHoliday;

  if (override.treatAsFullDay && !canTreatAsFullDay) {
    return report;
  }

  const attendanceState: WorkspaceReportEntry['attendanceState'] = override.treatAsFullDay
    ? 'full_day'
    : report.attendanceState;
  const lateByPolicy =
    report.lateMarkEnabled &&
    isAttendanceStatusEligibleForLateMark(attendanceState) &&
    !report.active &&
    (report.loginLateMinutes ?? 0) > (report.lateMarkGraceMinutes ?? 0);
  // A waived late mark is left out of the count, so the rule is applied to the remaining late marks
  // and the penalty lands on whichever late days then fall on the Nth place.
  const isLateMark = override.waiveLateMark ? false : lateByPolicy;

  return {
    ...report,
    attendanceState,
    isLateMark,
    reportCode: isLateMark ? 'P / LM' : attendanceState === 'full_day' ? 'P' : report.reportCode
  };
};

const mapAttendanceLeaveTypeToReportCode = (leaveType: string) => {
  const leaveDetail = leaveType.toLowerCase();

  if (
    leaveDetail.includes('lop') ||
    leaveDetail.includes('loss of pay') ||
    leaveDetail.includes('unpaid')
  ) {
    return 'LOP';
  }

  if (leaveDetail.includes('sick') || /\bsl\b/i.test(leaveType)) {
    return 'SL';
  }

  if (leaveDetail.includes('casual') || /\bcl\b/i.test(leaveType)) {
    return 'CL';
  }

  return 'PL';
};

const resolveAttendanceLeaveDisplayCode = (input: {
  leaveTypeCode: string | null;
  leaveType: string;
  paidFraction: number;
  lopFraction: number;
}) => {
  const leaveTypeCode =
    input.leaveTypeCode?.trim() || mapAttendanceLeaveTypeToReportCode(input.leaveType);

  if (input.lopFraction <= 0) {
    return leaveTypeCode;
  }

  if (input.paidFraction <= 0) {
    return input.lopFraction >= 1 ? 'LOP' : 'HLOP';
  }

  return `${leaveTypeCode}/HLOP`;
};

const getAttendanceReportAttendancePayableValue = (input: string | {
  code: string;
  isLateMarkPenalty?: boolean;
  lateMarkPenaltyMode?: 'lop' | 'lop_half_day' | null;
}) => {
  const normalizedInput = typeof input === 'string' ? { code: input } : input;

  if (normalizedInput.code === 'P / LM') {
    return normalizedInput.isLateMarkPenalty && normalizedInput.lateMarkPenaltyMode === 'lop_half_day'
      ? 0.5
      : 0;
  }

  const code = normalizedInput.code;

  if (code === 'P') {
    return 1;
  }

  if (code === 'HD' || code.startsWith('HD/')) {
    return 0.5;
  }

  if (code === 'SD') {
    return 0;
  }

  return 0;
};

const getAttendanceReportLopValue = (input: {
  code: string;
  isLateMarkPenalty?: boolean;
  lateMarkPenaltyMode?: 'lop' | 'lop_half_day' | null;
}) => {
  if (input.code === 'P / LM') {
    return input.isLateMarkPenalty && input.lateMarkPenaltyMode === 'lop_half_day' ? 0.5 : 1;
  }

  if (input.code.includes('HLOP')) {
    return 0.5;
  }

  if (input.code === 'HD') {
    return 0.5;
  }

  if (input.code === 'SD') {
    return 1;
  }

  if (input.code.startsWith('HD/')) {
    const leaveCode = input.code.split('/')[1] ?? '';
    return leaveCode === 'PL' || leaveCode === 'SL' || leaveCode === 'CL' ? 0 : 0.5;
  }

  return input.code === 'A' || input.code === 'LOP' || input.code.endsWith('/LOP') ? 1 : 0;
};

const combineAttendanceAndLeaveDisplayCode = (attendanceCode: string, leaveCode?: string) => {
  if (attendanceCode === 'HD' && leaveCode) {
    return `HD/${leaveCode}`;
  }

  return attendanceCode;
};

type AttendanceReportFrozenSummary = {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  monthDays: number;
  workingDays: number;
  offDays: number;
  payableDays: number;
  lopDays: number;
  halfDayDays: number;
  halfDayCount: number;
  lateMarkHalfDayLopDays: number;
  paidLeaveDays: number;
  presentDays: number;
  presentAdjustedLeaves: number;
  absentDays: number;
  holidayDays: number;
  lateMarkCount: number;
  notes: string;
  nonWorkingDayLopDays?: number;
  reportSnapshot?: unknown;
};

type AttendanceReportPayrollFreezeRow = AttendanceReportFrozenSummary & {
  payrollInputId: string;
  departmentName: string | null;
  summary: {
    monthDays: number;
    workingDays: number;
    presentAdjustedLeaves: number;
    lop: number;
    offDays: number;
    payableDays: number;
    lopDays: number;
    halfDayDays: number;
    halfDayCount: number;
    lateMarkHalfDayLopDays: number;
    paidLeaveDays: number;
    presentDays: number;
    absentDays: number;
    holidayDays: number;
    lateMarkCount: number;
    notes: string;
  };
};

type AttendanceReportPayrollFreeze = {
  payrollPeriodId: string;
  status: string;
  attendanceFrozenAt: string | null;
  monthKey: string;
  monthLabel: string;
  rows: AttendanceReportPayrollFreezeRow[];
};

const parseFrozenAttendanceSummaryNotes = (notes: string | null) => {
  if (!notes) {
    return null;
  }

  try {
    return JSON.parse(notes) as AttendanceReportFrozenSummary;
  } catch {
    return null;
  }
};

const getPayrollFrozenAttendanceForMonth = async (input: {
  tenantId: string;
  monthKey: string;
  monthLabel: string;
  /** Only these employees' summaries (for example the ones on the page being shown). */
  employeeIds?: string[];
}) => {
  const [periodYearPart, periodMonthPart] = input.monthKey.split('-');
  const periodYear = Number(periodYearPart);
  const periodMonth = Number(periodMonthPart);

  if (!Number.isInteger(periodYear) || !Number.isInteger(periodMonth)) {
    return null;
  }

  const payrollPeriod = await prisma.payrollPeriod.findFirst({
    where: {
      tenantId: input.tenantId,
      periodYear,
      periodMonth
    },
    select: {
      id: true,
      status: true,
      attendanceFrozenAt: true
    }
  });

  if (!payrollPeriod) {
    return null;
  }

  const payrollInputs = await prisma.payrollInput.findMany({
    where: {
      tenantId: input.tenantId,
      payrollPeriodId: payrollPeriod.id,
      inputType: 'attendance_summary',
      ...(input.employeeIds ? { employeeId: { in: input.employeeIds } } : {})
    },
    include: {
      employee: {
        select: {
          displayName: true,
          employeeCode: true,
          department: {
            select: {
              name: true
            }
          }
        }
      }
    },
    orderBy: [
      {
        createdAt: 'asc'
      }
    ]
  });

  const rows = payrollInputs
    .map((inputRecord) => {
      const summary = parseFrozenAttendanceSummaryNotes(inputRecord.notes);
      if (!summary) {
        return null;
      }

      return {
        payrollInputId: inputRecord.id,
        employeeId: summary.employeeId,
        employeeName: summary.employeeName,
        employeeCode: summary.employeeCode,
        departmentName: inputRecord.employee.department?.name ?? null,
        monthDays: summary.monthDays,
        workingDays: summary.workingDays,
        offDays: summary.offDays,
        payableDays: summary.payableDays,
        lopDays: summary.lopDays,
        halfDayDays: summary.halfDayDays,
        halfDayCount: summary.halfDayCount ?? Math.round(summary.halfDayDays * 2),
        lateMarkHalfDayLopDays: summary.lateMarkHalfDayLopDays ?? 0,
        paidLeaveDays: summary.paidLeaveDays,
        presentDays: summary.presentDays,
        presentAdjustedLeaves: summary.payableDays,
        absentDays: summary.absentDays,
        holidayDays: summary.holidayDays,
        lateMarkCount: summary.lateMarkCount,
        notes: summary.notes,
        reportSnapshot: summary.reportSnapshot,
        nonWorkingDayLopDays: summary.nonWorkingDayLopDays,
        summary: {
          monthDays: summary.monthDays,
          workingDays: summary.workingDays,
          presentAdjustedLeaves: summary.payableDays,
          lop: summary.lopDays,
          offDays: summary.offDays,
          payableDays: summary.payableDays,
          lopDays: summary.lopDays,
          halfDayDays: summary.halfDayDays,
          halfDayCount: summary.halfDayCount ?? Math.round(summary.halfDayDays * 2),
          lateMarkHalfDayLopDays: summary.lateMarkHalfDayLopDays ?? 0,
          paidLeaveDays: summary.paidLeaveDays,
          presentDays: summary.presentDays,
          absentDays: summary.absentDays,
          holidayDays: summary.holidayDays,
          lateMarkCount: summary.lateMarkCount,
          notes: summary.notes
        }
      };
    })
    .filter((row) => row !== null)
    .sort((left, right) => left.employeeName.localeCompare(right.employeeName));

  if (rows.length === 0) {
    return null;
  }

  return {
    payrollPeriodId: payrollPeriod.id,
    status: payrollPeriod.status,
    attendanceFrozenAt: payrollPeriod.attendanceFrozenAt?.toISOString() ?? null,
    monthKey: input.monthKey,
    monthLabel: input.monthLabel,
    rows
  } satisfies AttendanceReportPayrollFreeze;
};

const attendanceReportLegend = [
  {
    code: 'P',
    meaning: 'Present',
    explanation: 'Employee completed attendance for the day.'
  },
  {
    code: 'A',
    meaning: 'Absent',
    explanation: 'Past working day where attendance was not marked.'
  },
  {
    code: 'PL',
    meaning: 'Privilege leave',
    explanation: 'Approved privilege leave. Sick leave and casual leave are shown as SL/CL when configured with those leave type names or codes.'
  },
  {
    code: 'SL',
    meaning: 'Sick leave',
    explanation: 'Approved sick leave.'
  },
  {
    code: 'CL',
    meaning: 'Casual leave',
    explanation: 'Approved casual leave.'
  },
  {
    code: 'HD',
    meaning: 'Half Day',
    explanation: 'Attendance between the half-day and full-day minimums; counts as 0.5 payable day.'
  },
  {
    code: 'SD',
    meaning: 'Short Day',
    explanation: 'Attendance above zero but below the half-day minimum; counts as 0 payable day and 1.0 LOP.'
  },
  {
    code: 'LOP',
    meaning: 'LOP',
    explanation: 'Approved leave marked as loss of pay or unpaid.'
  },
  {
    code: 'HLOP',
    meaning: 'Half-day LOP',
    explanation: 'Half-day loss of pay, including late-mark penalties configured as half-day LOP.'
  },
  {
    code: 'WO',
    meaning: 'Weekly off',
    explanation: 'Configured off day in the employee work schedule.'
  },
  {
    code: 'NH',
    meaning: 'National Holiday',
    explanation: 'Tenant or department holiday.'
  }
];

const attendanceReportWarningRules = {
  lateMarkPolicyLabel:
    'Late warning uses each employee work schedule grace minutes. The configured count itself is penalized, then every next matching cycle.',
  breakWarningMinutes: ATTENDANCE_REPORT_BREAK_WARNING_MINUTES
};

export const getTenantMonthlyAttendanceReportData = async (
  session: Pick<TenantScopedSession, 'tenantId'>,
  filters?: {
    month?: string;
    live?: boolean;
    /** Calculate only these employees. */
    employeeIds?: string[];
    /**
     * Tenant-admin adjustments keyed by "employeeId:dateKey". `rows` always stays the plain system
     * calculation; `adjustedRows` holds the same employees recalculated with these adjustments.
     */
    dayOverrides?: Map<string, ReportDayOverride>;
  }
) => {
  const tenantSettings = await prisma.tenantSettings.findUnique({
    where: {
      tenantId: session.tenantId
    },
    select: {
      defaultTimezone: true
    }
  });
  const tenantDefaultTimezone = tenantSettings?.defaultTimezone ?? 'Asia/Calcutta';
  const todayKey = getBusinessDateKey(new Date(), tenantDefaultTimezone);
  const requestedMonth = filters?.month?.trim() || todayKey.slice(0, 7);

  if (!isValidAttendanceReportMonthKey(requestedMonth)) {
    throw new ValidationError('Report month must use YYYY-MM format');
  }

  const fromDateKey = `${requestedMonth}-01`;
  const toDateKey = getLastDateKeyOfAttendanceReportMonth(requestedMonth);
  const monthStart = toBusinessDate(fromDateKey);
  const monthEnd = toBusinessDate(toDateKey);
  const dateKeys = buildBusinessDateKeysInRange(monthStart, monthEnd);
  const payrollFreeze = await getPayrollFrozenAttendanceForMonth({
    tenantId: session.tenantId,
    monthKey: requestedMonth,
    monthLabel: formatAttendanceReportMonthLabel(requestedMonth)
  });
  const useSnapshot = payrollFreeze !== null && payrollFreeze.status !== 'open' && !filters?.live;
  const workspaceData = useSnapshot
    ? { reports: [] as Awaited<ReturnType<typeof getTenantAttendanceWorkspaceData>>['reports'] }
    : await getTenantAttendanceWorkspaceData(
        session,
        { fromDate: fromDateKey, toDate: toDateKey },
        filters?.employeeIds ? { employeeIds: filters.employeeIds } : undefined
      );
  const reportByEmployeeAndDate = new Map<
    string,
    (typeof workspaceData.reports)[number]
  >();

  for (const report of workspaceData.reports) {
    reportByEmployeeAndDate.set(`${report.employeeId}:${report.businessDateKey}`, report);
  }

  const employees = Array.from(
    workspaceData.reports
      .reduce((employeeMap, report) => {
        if (!employeeMap.has(report.employeeId)) {
          employeeMap.set(report.employeeId, {
            employeeId: report.employeeId,
            employeeCode: report.employeeCode,
            displayName: report.displayName,
            departmentName: report.departmentName,
            joinDate: report.joinDate,
            lastWorkingDay: report.lastWorkingDay
          });
        }

        return employeeMap;
      }, new Map<string, {
        employeeId: string;
        employeeCode: string | null;
        displayName: string;
        departmentName: string | null;
        joinDate: string | null;
        lastWorkingDay: string | null;
      }>())
      .values()
  ).sort((left, right) => left.displayName.localeCompare(right.displayName));
  const buildRows = (
    overrides?: Map<string, ReportDayOverride>,
    onlyEmployeeIds?: Set<string>
  ) => employees
    .filter((employee) => !onlyEmployeeIds || onlyEmployeeIds.has(employee.employeeId))
    .map((employee) => {
    let lateMarkCount = 0;
    const cells = dateKeys.map((dateKey) => {
      const reportKey = `${employee.employeeId}:${dateKey}`;
      const baseReport = reportByEmployeeAndDate.get(reportKey);
      const report = baseReport ? applyReportDayOverride(baseReport, overrides?.get(reportKey)) : undefined;
      const isBeforeJoinDate = isAttendanceReportDateBeforeJoinDate(dateKey, employee.joinDate) ||
        Boolean(employee.lastWorkingDay && dateKey > employee.lastWorkingDay.slice(0, 10));

      if (isBeforeJoinDate) {
        return {
          dateKey,
          code: '',
          isScheduledWorkingDay: report?.isScheduledWorkingDay ?? false,
          isHoliday: report?.isHoliday ?? false,
          paidLeaveFraction: 0,
          lopLeaveFraction: 0,
          workMode: null,
          loginTimeLabel: '--',
          logoutTimeLabel: '--',
          totalWorkedLabel: '--',
          totalWorkedMinutes: 0,
          scheduledWorkMinutes: 0,
          exceededWorkMinutes: 0,
          breakTimeLabel: '--',
          breakMinutes: 0,
          scheduleStartTime: null,
          scheduleEndTime: null,
          loginLateMinutes: null,
          lateMarkGraceMinutes: null,
          logoutLateMinutes: null,
          logoutGraceMinutes: null,
          allowedLateMarksPerMonth: null,
          lateMarkSequenceNumber: null,
          isLateLogin: false,
          isLateMarkPenalty: false,
          lateMarkPenaltyMode: null,
          isLongBreak: false,
          isTotalWorkExceeded: false,
          isBeforeJoinDate: true,
          firstLoginAt: null as string | null,
          lastLogoutAt: null as string | null,
          hasActiveSession: false,
          timezone: null as string | null,
          isAdjusted: false,
          calculatedCode: null as string | null,
          hasHistory: false,
          adjustmentType: null as string | null
        };
      }

      const isWorkingDayLateMark = Boolean(report?.isLateMark && report.isScheduledWorkingDay && !report.isHoliday);
      const lateMarkSequenceNumber = isWorkingDayLateMark ? lateMarkCount + 1 : null;
      const isLateMarkPenalty =
        report && isWorkingDayLateMark
          ? isLateMarkPenaltySequence({
              sequenceNumber: lateMarkSequenceNumber,
              allowedLateMarksPerMonth: report.allowedLateMarksPerMonth,
              penaltyMode: report.lateMarkPenaltyMode
            })
          : false;
      if (isWorkingDayLateMark) {
        lateMarkCount = lateMarkSequenceNumber ?? lateMarkCount;
      }
      const attendanceCode = report ? mapAttendanceStateToReportCode(report) : '';
      const code = report ? isLateMarkPenalty ? 'P / LM' : report.reportCode === 'P / LM'
        ? attendanceCode : report.reportCode : '';

      return {
        dateKey,
        code,
        isScheduledWorkingDay: report?.isScheduledWorkingDay ?? false,
        isHoliday: report?.isHoliday ?? false,
        paidLeaveFraction: report?.paidLeaveFraction ?? 0,
        lopLeaveFraction: report?.lopLeaveFraction ?? 0,
        workMode: report?.workMode ?? null,
        loginTimeLabel: report?.loginTimeLabel ?? '--',
        logoutTimeLabel: report?.logoutTimeLabel ?? '--',
        totalWorkedLabel: report?.totalWorkedLabel ?? '--',
        totalWorkedMinutes: report?.totalWorkedMinutes ?? 0,
        scheduledWorkMinutes: report?.scheduledWorkMinutes ?? 0,
        exceededWorkMinutes: report?.exceededWorkMinutes ?? 0,
        breakTimeLabel: report?.totalBreakLabel ?? '--',
        breakMinutes: report?.totalBreakMinutes ?? 0,
        scheduleStartTime: report?.scheduleStartTime ?? null,
        scheduleEndTime: report?.scheduleEndTime ?? null,
        loginLateMinutes: report?.loginLateMinutes ?? null,
        lateMarkGraceMinutes: report?.lateMarkGraceMinutes ?? null,
        logoutLateMinutes: report?.logoutLateMinutes ?? null,
        logoutGraceMinutes: report?.logoutGraceMinutes ?? null,
        allowedLateMarksPerMonth: report?.allowedLateMarksPerMonth ?? null,
        lateMarkSequenceNumber,
        isLateLogin: isWorkingDayLateMark,
        isLateMarkPenalty,
        lateMarkPenaltyMode: report?.lateMarkPenaltyMode ?? null,
        isLongBreak:
          (report?.totalBreakMinutes ?? 0) > ATTENDANCE_REPORT_BREAK_WARNING_MINUTES,
        isTotalWorkExceeded: (report?.exceededWorkMinutes ?? 0) > 0,
        isBeforeJoinDate: false,
        firstLoginAt: report?.firstLoginAt ?? null,
        lastLogoutAt: report?.lastLogoutAt ?? null,
        hasActiveSession: report?.active ?? false,
        timezone: report?.timezone ?? null,
        isAdjusted: false,
        calculatedCode: null as string | null,
        hasHistory: false,
        adjustmentType: null as string | null
      };
    });
    const exceededWorkCells = cells.filter(cell => !cell.isBeforeJoinDate && cell.isTotalWorkExceeded);
    const accounting = summarizeAttendanceAccounting(cells.map(cell => ({
      dateKey: cell.dateKey, code: cell.code, isServiceDay: !cell.isBeforeJoinDate,
      isScheduledWorkingDay: cell.isScheduledWorkingDay, isHoliday: cell.isHoliday,
      attendancePayable: getAttendanceReportAttendancePayableValue(cell),
      paidLeave: cell.paidLeaveFraction, unpaidLeave: cell.lopLeaveFraction,
      isHalfDay: cell.code === 'HD' || cell.code.startsWith('HD/'),
      isLateMarkPenalty: cell.isLateMarkPenalty, lateMarkPenaltyMode: cell.lateMarkPenaltyMode
    })));
    const employmentWindowStart = employee.joinDate && employee.joinDate.slice(0, 10) > fromDateKey
      ? employee.joinDate.slice(0, 10) : fromDateKey;
    const employmentWindowEnd = employee.lastWorkingDay && employee.lastWorkingDay.slice(0, 10) < toDateKey
      ? employee.lastWorkingDay.slice(0, 10) : toDateKey;

    return {
      ...employee,
      cells,
      accounting,
      employmentWindowStart,
      employmentWindowEnd,
      fullPeriodScheduledWorkingDays: cells.filter(cell => cell.isScheduledWorkingDay).length,
      summary: {
        workingDays: accounting.workingDays,
        wfhWorkdays: cells.filter((cell) => cell.code !== '' && cell.workMode === 'wfh').length,
        wfoWorkdays: cells.filter((cell) => cell.code !== '' && cell.workMode === 'wfo').length,
        presentAdjustedLeaves: accounting.payableDays,
        absent: accounting.absentDays,
        halfDay: accounting.halfDayCount,
        lop: accounting.lopDays,
        lateMarkCount,
        exceededWorkDayCount: exceededWorkCells.length,
        totalExceededWorkMinutes: exceededWorkCells.reduce(
          (total, cell) => total + cell.exceededWorkMinutes,
          0
        ),
        totalExceededWorkLabel: formatMinutesAsHours(
          exceededWorkCells.reduce((total, cell) => total + cell.exceededWorkMinutes, 0)
        )
      }
    };
  });
  const rows = buildRows();
  const overriddenEmployeeIds = new Set<string>();

  for (const overrideKey of filters?.dayOverrides?.keys() ?? []) {
    overriddenEmployeeIds.add(overrideKey.split(':')[0]);
  }

  const adjustedRows =
    filters?.dayOverrides && overriddenEmployeeIds.size > 0
      ? buildRows(filters.dayOverrides, overriddenEmployeeIds)
      : [];
  const displayRows = payrollFreeze && payrollFreeze.status !== 'open' && !filters?.live
    ? payrollFreeze.rows.map(frozen => {
        const saved = frozen.reportSnapshot as (typeof rows)[number] | undefined;
        const live = rows.find(row => row.employeeId === frozen.employeeId);
        const source = saved ?? live;
        return {
          employeeId: frozen.employeeId, employeeCode: frozen.employeeCode,
          displayName: frozen.employeeName, departmentName: frozen.departmentName,
          joinDate: source?.joinDate ?? null, lastWorkingDay: source?.lastWorkingDay ?? null,
          // Legacy snapshots have no daily grid. Do not substitute current attendance for a frozen checkpoint.
          cells: saved?.cells ?? dateKeys.map(createEmptyAttendanceReportCell),
          accounting: source?.accounting ?? {
            workingDays: frozen.workingDays, offDays: frozen.offDays, holidayDays: frozen.holidayDays,
            presentDays: frozen.presentDays, halfDayDays: frozen.halfDayDays,
            halfDayCount: frozen.halfDayCount ?? Math.round(frozen.halfDayDays * 2),
            lateMarkHalfDayLopDays: frozen.lateMarkHalfDayLopDays ?? 0,
            paidLeaveDays: frozen.paidLeaveDays, absentDays: frozen.absentDays,
            payableDays: frozen.payableDays, workingDayLopDays: frozen.lopDays,
            nonWorkingDayLopDays: frozen.nonWorkingDayLopDays ?? 0, lopDays: frozen.lopDays
          },
          employmentWindowStart: source?.employmentWindowStart ?? fromDateKey,
          employmentWindowEnd: source?.employmentWindowEnd ?? toDateKey,
          fullPeriodScheduledWorkingDays: source?.fullPeriodScheduledWorkingDays ?? frozen.workingDays + frozen.holidayDays,
          summary: {
            workingDays: frozen.workingDays, wfhWorkdays: saved?.summary.wfhWorkdays ?? 0,
            wfoWorkdays: saved?.summary.wfoWorkdays ?? 0, presentAdjustedLeaves: frozen.payableDays,
            absent: frozen.absentDays, halfDay: frozen.halfDayCount ?? Math.round(frozen.halfDayDays * 2),
            lop: frozen.lopDays, lateMarkCount: frozen.lateMarkCount,
            exceededWorkDayCount: saved?.summary.exceededWorkDayCount ?? 0,
            totalExceededWorkMinutes: saved?.summary.totalExceededWorkMinutes ?? 0,
            totalExceededWorkLabel: saved?.summary.totalExceededWorkLabel ?? '--'
          }
        };
      })
    : rows;

  return {
    filters: {
      month: requestedMonth,
      monthLabel: formatAttendanceReportMonthLabel(requestedMonth),
      fromDateKey,
      toDateKey
    },
    days: dateKeys.map((dateKey) => ({
      dateKey,
      dayNumber: Number(dateKey.slice(8, 10)),
      weekday: formatAttendanceReportWeekday(dateKey)
    })),
    rows: displayRows,
    adjustedRows,
    dailyDetailsAvailable: !useSnapshot || payrollFreeze.rows.every(row => row.reportSnapshot != null),
    legend: attendanceReportLegend,
    warningRules: attendanceReportWarningRules,
    payrollFreeze
  };
};

const correctionRequestInclude = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      displayName: true
    }
  },
  submittedBy: {
    select: {
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  },
  approvedBy: {
    select: {
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  },
  rejectedBy: {
    select: {
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  }
} satisfies Prisma.AttendanceCorrectionRequestInclude;

const notifyAttendanceCorrectionReviewers = async (input: {
  tenantId: string;
  requestId: string;
  employeeId: string;
  employeeName: string;
  businessDateKey: string;
  actorMembershipId: string;
}) => {
  const [employee, tenantAdmins] = await Promise.all([
    prisma.employee.findFirst({
      where: {
        id: input.employeeId,
        tenantId: input.tenantId
      },
      select: {
        manager: {
          select: {
            membershipId: true
          }
        }
      }
    }),
    prisma.membership.findMany({
      where: {
        tenantId: input.tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        id: true
      }
    })
  ]);

  const tenantAdminMembershipIds = tenantAdmins.map((membership) => membership.id);
  const managerMembershipId = employee?.manager?.membershipId ?? null;
  const message = `${input.employeeName} requested an attendance correction for ${input.businessDateKey}.`;
  const metadata = {
    employeeId: input.employeeId,
    attendanceCorrectionRequestId: input.requestId,
    businessDateKey: input.businessDateKey
  };

  await Promise.all([
    tenantAdminMembershipIds.length
      ? notifyEvent({
          tenantId: input.tenantId,
          eventType: 'attendance.correction.requested',
          actorMembershipId: input.actorMembershipId,
          recipientMembershipIds: tenantAdminMembershipIds,
          entityType: 'attendance_correction_request',
          entityId: input.requestId,
          title: 'Attendance correction needs review',
          message,
          actionUrl: '/app/attendance/corrections',
          metadata,
          channelOverrides: {
            email: false
          }
        })
      : Promise.resolve(null),
    managerMembershipId && !tenantAdminMembershipIds.includes(managerMembershipId)
      ? notifyEvent({
          tenantId: input.tenantId,
          eventType: 'attendance.correction.requested',
          actorMembershipId: input.actorMembershipId,
          recipientMembershipIds: [managerMembershipId],
          entityType: 'attendance_correction_request',
          entityId: input.requestId,
          title: 'Attendance correction needs review',
          message,
          actionUrl: '/ess/team-attendance/corrections',
          metadata,
          channelOverrides: {
            email: false
          }
        })
      : Promise.resolve(null)
  ]);
};

const notifyAttendanceCorrectionDecision = async (input: {
  tenantId: string;
  requestId: string;
  employeeId: string;
  employeeMembershipId: string | null;
  businessDateKey: string;
  actorMembershipId: string;
  decision: 'approved' | 'rejected';
}) => {
  if (!input.employeeMembershipId) {
    return;
  }

  await notifyEvent({
    tenantId: input.tenantId,
    eventType: `attendance.correction.${input.decision}`,
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: [input.employeeMembershipId],
    recipientEmployeeIds: [input.employeeId],
    entityType: 'attendance_correction_request',
    entityId: input.requestId,
    title: `Attendance correction ${input.decision}`,
    message: `Your attendance correction request for ${input.businessDateKey} was ${input.decision}.`,
    actionUrl: '/ess/attendance',
    metadata: {
      employeeId: input.employeeId,
      attendanceCorrectionRequestId: input.requestId,
      businessDateKey: input.businessDateKey,
      decision: input.decision
    },
    channelOverrides: {
      email: false
    }
  });
};

export const createEmployeeAttendanceCorrectionRequest = async (
  session: TenantScopedSession,
  input: {
    attendanceDayId: string;
    requestedSnapshot: {
      loginAt?: string | null;
      logoutAt?: string | null;
      breaks?: Array<{
        id?: string | null;
        breakStartAt?: string | null;
        breakEndAt?: string | null;
      }>;
    };
    employeeReason: string;
  }
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);
  const employeeReason = input.employeeReason.trim();

  if (!employeeReason) {
    throw new ValidationError('Reason for correction is required');
  }

  const attendanceDay = await prisma.attendanceDay.findFirst({
    where: {
      id: input.attendanceDayId,
      tenantId: employee.tenantId,
      employeeId: employee.id
    },
    include: {
      sessions: {
        include: {
          breaks: {
            orderBy: {
              breakStartAt: 'asc'
            }
          },
          breakSkipLogs: {
            orderBy: {
              createdAt: 'asc'
            }
          }
        },
        orderBy: {
          loginAt: 'asc'
        }
      }
    }
  });

  if (!attendanceDay) {
    throw new NotFoundError('Attendance day');
  }

  if (attendanceDay.sessions.length === 0) {
    throw new ValidationError('Correction requests require an existing attendance session');
  }

  const primarySession = attendanceDay.sessions[0];

  if (!primarySession.logoutAt) {
    throw new ValidationError('Correction can be requested after checkout is completed');
  }

  const requestedSnapshot = normalizeRequestedCorrectionSnapshot(input.requestedSnapshot, attendanceDay);
  const originalSnapshot = formatCorrectionSnapshot(primarySession);

  const createdRequest = await prisma.$transaction(async (tx) => {
    const pendingRequest = await tx.attendanceCorrectionRequest.findFirst({
      where: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        attendanceDayId: attendanceDay.id,
        status: 'pending'
      },
      select: {
        id: true
      }
    });

    if (pendingRequest) {
      throw new ConflictError('A pending correction request already exists for this attendance date');
    }

    const request = await tx.attendanceCorrectionRequest.create({
      data: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        attendanceDayId: attendanceDay.id,
        attendanceSessionId: primarySession.id,
        businessDateKey: attendanceDay.businessDateKey,
        originalSnapshot: originalSnapshot as unknown as Prisma.InputJsonValue,
        requestedSnapshot: requestedSnapshot as unknown as Prisma.InputJsonValue,
        employeeReason,
        submittedByMembershipId: employeeSession.membershipId
      },
      include: correctionRequestInclude
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'correction_request_submit',
      entityType: 'attendance_correction_request',
      entityId: request.id,
      summary: 'Attendance correction requested',
      afterData: {
        requestId: request.id,
        attendanceDayId: attendanceDay.id,
        attendanceSessionId: primarySession.id,
        businessDateKey: attendanceDay.businessDateKey,
        status: request.status
      },
      metadata: {
        attendanceDayId: attendanceDay.id,
        attendanceSessionId: primarySession.id,
        businessDateKey: attendanceDay.businessDateKey,
        employeeId: employee.id,
        requestId: request.id
      }
    });

    return request;
  });

  logOperationalEvent('Attendance correction requested', {
    tenantId: employee.tenantId,
    employeeId: employee.id,
    attendanceDayId: attendanceDay.id,
    attendanceSessionId: primarySession.id,
    businessDateKey: attendanceDay.businessDateKey,
    requestId: createdRequest.id,
    submittedByMembershipId: employeeSession.membershipId
  });

  await notifyAttendanceCorrectionReviewers({
    tenantId: employee.tenantId,
    requestId: createdRequest.id,
    employeeId: employee.id,
    employeeName: employee.displayName,
    businessDateKey: attendanceDay.businessDateKey,
    actorMembershipId: employeeSession.membershipId
  });

  return formatCorrectionRequestDetail(createdRequest as AttendanceCorrectionRequestRecord);
};

export const listEmployeeAttendanceCorrectionRequests = async (
  session: TenantScopedSession,
  filters?: {
    businessDateKey?: string;
  }
) => {
  const employeeSession = ensureEmployeeSession(session);
  const employee = await getEmployeeBySession(employeeSession);

  if (filters?.businessDateKey) {
    parseBusinessDateKey(filters.businessDateKey);
  }

  const requests = await prisma.attendanceCorrectionRequest.findMany({
    where: {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      businessDateKey: filters?.businessDateKey
    },
    select: {
      id: true,
      businessDateKey: true,
      status: true,
      submittedAt: true,
      employeeReason: true,
      hrRemarks: true,
      employee: {
        select: {
          id: true,
          employeeCode: true,
          displayName: true
        }
      }
    },
    orderBy: {
      submittedAt: 'desc'
    }
  });

  return requests.map((request) =>
    formatCorrectionRequestDetail(request as AttendanceCorrectionRequestRecord)
  );
};

export const listReviewableAttendanceCorrectionRequests = async (
  session: TenantScopedSession,
  filters?: {
    status?: 'pending' | 'approved' | 'rejected' | 'all';
    search?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  }
) => {
  const reviewableEmployeeIds = await getReviewableEmployeeIds(session);

  const requestedPage = filters?.page ?? 1;
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1;
  const pageSize = [10, 25, 50].includes(filters?.pageSize ?? 25) ? (filters?.pageSize ?? 25) : 25;
  const search = filters?.search?.trim() ?? '';

  if (filters?.fromDate) parseBusinessDateKey(filters.fromDate);
  if (filters?.toDate) parseBusinessDateKey(filters.toDate);

  if (Array.isArray(reviewableEmployeeIds) && reviewableEmployeeIds.length === 0) {
    return {
      requests: [],
      pagination: { page: 1, pageSize, total: 0, totalPages: 1 },
      summary: { pending: 0, approved: 0, rejected: 0, all: 0 }
    };
  }

  const baseWhere: Prisma.AttendanceCorrectionRequestWhereInput = {
    tenantId: session.tenantId,
    employeeId: Array.isArray(reviewableEmployeeIds) ? { in: reviewableEmployeeIds } : undefined,
    businessDateKey: {
      gte: filters?.fromDate,
      lte: filters?.toDate
    },
    ...(search
      ? {
          employee: {
            OR: [
              { displayName: { contains: search, mode: 'insensitive' } },
              { employeeCode: { contains: search, mode: 'insensitive' } }
            ]
          }
        }
      : {})
  };
  const where: Prisma.AttendanceCorrectionRequestWhereInput = {
    ...baseWhere,
    status: filters?.status && filters.status !== 'all' ? filters.status : undefined
  };

  const [total, pendingCount, approvedCount, rejectedCount] = await Promise.all([
    prisma.attendanceCorrectionRequest.count({ where }),
    prisma.attendanceCorrectionRequest.count({ where: { ...baseWhere, status: 'pending' } }),
    prisma.attendanceCorrectionRequest.count({ where: { ...baseWhere, status: 'approved' } }),
    prisma.attendanceCorrectionRequest.count({ where: { ...baseWhere, status: 'rejected' } })
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const normalizedPage = Math.min(page, totalPages);
  const requests = await prisma.attendanceCorrectionRequest.findMany({
    where: {
      ...where
    },
    select: {
      id: true,
      businessDateKey: true,
      status: true,
      submittedAt: true,
      employeeReason: true,
      hrRemarks: true,
      employee: {
        select: {
          id: true,
          employeeCode: true,
          displayName: true
        }
      }
    },
    orderBy: {
      submittedAt: 'desc'
      },
      skip: (normalizedPage - 1) * pageSize,
      take: pageSize
  });

  const requestGroups = Array.from(
    new Map(
      requests.map((request) => [
        `${request.employee.id}:${request.businessDateKey}`,
        { employeeId: request.employee.id, businessDateKey: request.businessDateKey }
      ])
    ).values()
  );
  const historyRequests = requestGroups.length
    ? await prisma.attendanceCorrectionRequest.findMany({
        where: {
          tenantId: session.tenantId,
          OR: requestGroups.map((group) => ({
            employeeId: group.employeeId,
            businessDateKey: group.businessDateKey
          }))
        },
        select: {
          id: true,
          employeeId: true,
          businessDateKey: true,
          submittedAt: true
        },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }]
      })
    : [];
  const requestNumberById = new Map<string, number>();
  const requestNumberByGroup = new Map<string, number>();

  for (const historyRequest of historyRequests) {
    const groupKey = `${historyRequest.employeeId}:${historyRequest.businessDateKey}`;
    const nextNumber = (requestNumberByGroup.get(groupKey) ?? 0) + 1;
    requestNumberByGroup.set(groupKey, nextNumber);
    requestNumberById.set(historyRequest.id, nextNumber);
  }

  return {
    requests: requests.map((request) =>
      formatReviewableCorrectionRequestListItem({
        ...request,
        requestNumber: requestNumberById.get(request.id) ?? 1
      })
    ),
    pagination: { page: normalizedPage, pageSize, total, totalPages },
    summary: {
      pending: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount,
      all: pendingCount + approvedCount + rejectedCount
    }
  };
};

export const getAttendanceCorrectionRequestForReview = async (
  session: TenantScopedSession,
  requestId: string
) => {
  const request = await prisma.attendanceCorrectionRequest.findFirst({
    where: {
      id: requestId,
      tenantId: session.tenantId
    },
    include: correctionRequestInclude
  });

  if (!request) {
    throw new NotFoundError('Attendance correction request');
  }

  await ensureAttendanceCorrectionReviewAuthority(session, request.employeeId);

  const historyRequests = await prisma.attendanceCorrectionRequest.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: request.employeeId,
      businessDateKey: request.businessDateKey
    },
    select: {
      id: true,
      businessDateKey: true,
      status: true,
      submittedAt: true,
      employeeReason: true,
      hrRemarks: true,
      employee: {
        select: {
          id: true,
          employeeCode: true,
          displayName: true
        }
      }
    },
    orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }]
  });
  const history = historyRequests.map((historyRequest, index) => ({
    ...formatReviewableCorrectionRequestListItem({
      ...historyRequest,
      requestNumber: index + 1
    })
  }));

  return {
    ...formatCorrectionRequestDetail(request as AttendanceCorrectionRequestRecord),
    history
  };
};

const approveAttendanceCorrectionRequestBase = async (
  session: TenantScopedSession,
  requestId: string
) => {
  const existingRequest = await prisma.attendanceCorrectionRequest.findFirst({
    where: {
      id: requestId,
      tenantId: session.tenantId
    },
    select: {
      employeeId: true
    }
  });

  if (!existingRequest) {
    throw new NotFoundError('Attendance correction request');
  }

  await ensureAttendanceCorrectionReviewAuthority(session, existingRequest.employeeId);

  const approvedRequest = await prisma.$transaction(async (tx) => {
    const request = await tx.attendanceCorrectionRequest.findFirst({
      where: {
        id: requestId,
        tenantId: session.tenantId
      },
      include: {
        ...correctionRequestInclude,
        attendanceDay: true,
        attendanceSession: {
          include: {
            breaks: true
          }
        }
      }
    });

    if (!request) {
      throw new NotFoundError('Attendance correction request');
    }

    if (request.status !== 'pending') {
      throw new ConflictError('Only pending correction requests can be approved');
    }

    const requestedSnapshot = coerceCorrectionSnapshot(request.requestedSnapshot);

    if (!requestedSnapshot?.logoutAt) {
      throw new ValidationError('Requested attendance snapshot is invalid');
    }

    const normalizedSnapshot = normalizeRequestedCorrectionSnapshot(
      requestedSnapshot,
      request.attendanceDay
    );
    const loginAt = new Date(normalizedSnapshot.loginAt);
    const logoutAt = new Date(normalizedSnapshot.logoutAt ?? '');

    await tx.attendanceSession.update({
      where: {
        id: request.attendanceSessionId
      },
      data: {
        loginAt,
        logoutAt
      }
    });

    await tx.attendanceBreak.deleteMany({
      where: {
        attendanceSessionId: request.attendanceSessionId
      }
    });

    if (normalizedSnapshot.breaks.length > 0) {
      await tx.attendanceBreak.createMany({
        data: normalizedSnapshot.breaks.map((attendanceBreak) => ({
          attendanceSessionId: request.attendanceSessionId,
          breakStartAt: new Date(attendanceBreak.breakStartAt),
          breakEndAt: new Date(attendanceBreak.breakEndAt),
          source: 'correction'
        }))
      });
    }

    const finalSession = await tx.attendanceSession.findUnique({
      where: {
        id: request.attendanceSessionId
      },
      include: {
        breaks: {
          orderBy: {
            breakStartAt: 'asc'
          }
        }
      }
    });

    if (!finalSession) {
      throw new ValidationError('Attendance session could not be loaded after correction approval');
    }

    const finalSnapshot = formatCorrectionSnapshot(finalSession);

    const updatedRequest = await tx.attendanceCorrectionRequest.update({
      where: {
        id: request.id
      },
      data: {
        status: 'approved',
        finalSnapshot: finalSnapshot as unknown as Prisma.InputJsonValue,
        approvedByMembershipId: session.membershipId,
        approvedAt: new Date()
      },
      include: correctionRequestInclude
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'correction_request_approve',
      entityType: 'attendance_correction_request',
      entityId: updatedRequest.id,
      summary: 'Attendance correction approved',
      beforeData: {
        requestId: request.id,
        status: request.status,
        requestedSnapshot: requestedSnapshot
      },
      afterData: {
        requestId: updatedRequest.id,
        status: updatedRequest.status,
        finalSnapshot
      },
      metadata: {
        attendanceDayId: request.attendanceDayId,
        attendanceSessionId: request.attendanceSessionId,
        businessDateKey: request.businessDateKey,
        employeeId: request.employeeId,
        requestId: request.id
      }
    });

    return updatedRequest;
  });

  logOperationalEvent('Attendance correction approved', {
    tenantId: session.tenantId,
    requestId,
    employeeId: approvedRequest.employeeId,
    reviewedByMembershipId: session.membershipId
  });

  const approvedEmployee = await prisma.employee.findFirst({
    where: {
      id: approvedRequest.employeeId,
      tenantId: session.tenantId
    },
    select: {
      membershipId: true
    }
  });

  await notifyAttendanceCorrectionDecision({
    tenantId: session.tenantId,
    requestId: approvedRequest.id,
    employeeId: approvedRequest.employeeId,
    employeeMembershipId: approvedEmployee?.membershipId ?? null,
    businessDateKey: approvedRequest.businessDateKey,
    actorMembershipId: session.membershipId,
    decision: 'approved'
  });

  return formatCorrectionRequestDetail(approvedRequest as AttendanceCorrectionRequestRecord);
};

export const rejectAttendanceCorrectionRequest = async (
  session: TenantScopedSession,
  requestId: string,
  input: {
    hrRemarks: string;
  }
) => {
  const hrRemarks = input.hrRemarks.trim();

  if (!hrRemarks) {
    throw new ValidationError('Rejection remarks are required');
  }

  const existingRequest = await prisma.attendanceCorrectionRequest.findFirst({
    where: {
      id: requestId,
      tenantId: session.tenantId
    },
    select: {
      employeeId: true
    }
  });

  if (!existingRequest) {
    throw new NotFoundError('Attendance correction request');
  }

  await ensureAttendanceCorrectionReviewAuthority(session, existingRequest.employeeId);

  const rejectedRequest = await prisma.$transaction(async (tx) => {
    const request = await tx.attendanceCorrectionRequest.findFirst({
      where: {
        id: requestId,
        tenantId: session.tenantId
      },
      select: {
        id: true,
        status: true,
        attendanceDayId: true,
        attendanceSessionId: true,
        businessDateKey: true,
        employeeId: true
      }
    });

    if (!request) {
      throw new NotFoundError('Attendance correction request');
    }

    if (request.status !== 'pending') {
      throw new ConflictError('Only pending correction requests can be rejected');
    }

    const updatedRequest = await tx.attendanceCorrectionRequest.update({
      where: {
        id: request.id
      },
      data: {
        status: 'rejected',
        hrRemarks,
        rejectedByMembershipId: session.membershipId,
        rejectedAt: new Date()
      },
      include: correctionRequestInclude
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'correction_request_reject',
      entityType: 'attendance_correction_request',
      entityId: updatedRequest.id,
      summary: 'Attendance correction rejected',
      beforeData: {
        requestId: request.id,
        status: request.status
      },
      afterData: {
        requestId: updatedRequest.id,
        status: updatedRequest.status
      },
      metadata: {
        attendanceDayId: request.attendanceDayId,
        attendanceSessionId: request.attendanceSessionId,
        businessDateKey: request.businessDateKey,
        employeeId: request.employeeId,
        requestId: request.id
      }
    });

    return updatedRequest;
  });

  logOperationalEvent('Attendance correction rejected', {
    tenantId: session.tenantId,
    requestId,
    employeeId: rejectedRequest.employeeId,
    reviewedByMembershipId: session.membershipId
  });

  const rejectedEmployee = await prisma.employee.findFirst({
    where: {
      id: rejectedRequest.employeeId,
      tenantId: session.tenantId
    },
    select: {
      membershipId: true
    }
  });

  await notifyAttendanceCorrectionDecision({
    tenantId: session.tenantId,
    requestId: rejectedRequest.id,
    employeeId: rejectedRequest.employeeId,
    employeeMembershipId: rejectedEmployee?.membershipId ?? null,
    businessDateKey: rejectedRequest.businessDateKey,
    actorMembershipId: session.membershipId,
    decision: 'rejected'
  });

  return formatCorrectionRequestDetail(rejectedRequest as AttendanceCorrectionRequestRecord);
};

export const getTenantAttendanceEmployeeDetail = async (
  session: TenantScopedSession,
  employeeId: string,
  filters?: {
    fromDate?: string;
    toDate?: string;
  }
) => {
  const dateRange = normalizeTenantAttendanceDateRange(filters);
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId: session.tenantId
    },
    include: {
      department: {
        select: {
          name: true
        }
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }
  await ensureAttendanceCorrectionAuthority(session, employee.id);

  const rangeStart = toBusinessDate(dateRange.fromDateKey);
  const rangeEnd = toBusinessDate(dateRange.toDateKey);
  const monthStartCursor = toBusinessDateReference(dateRange.fromDateKey);
  const monthEndCursor = toBusinessDateReference(dateRange.toDateKey);

  const attendanceDays = await prisma.attendanceDay.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId,
      businessDate: {
        gte: rangeStart,
        lte: rangeEnd
      }
    },
    include: {
      sessions: {
        include: {
          breaks: {
            orderBy: {
              breakStartAt: 'asc'
            }
          },
          breakSkipLogs: {
            orderBy: {
              createdAt: 'asc'
            }
          }
        },
        orderBy: {
          loginAt: 'asc'
        }
      }
    },
    orderBy: {
      businessDate: 'asc'
    }
  });

  const dayByDateKey = new Map<string, AttendanceDayRecord>();
  for (const day of attendanceDays) {
    dayByDateKey.set(day.businessDateKey, day as AttendanceDayRecord);
  }

  const scheduleContextByDateKey = await resolveMonthScheduleContextMap(
    {
      id: employee.id,
      tenantId: employee.tenantId,
      departmentId: employee.departmentId,
      officeId: employee.officeId,
      office: employee.office
    },
    monthStartCursor,
    monthEndCursor,
    rangeStart,
    rangeEnd
  ).catch(() => new Map<string, ResolvedMonthScheduleContext>());

  const holidayByDateKey = await resolveMonthHolidayLookupMap(
    {
      tenantId: employee.tenantId,
      departmentId: employee.departmentId
    },
    rangeStart,
    rangeEnd
  );
  const dayKeys = buildBusinessDateKeysInRange(rangeStart, rangeEnd);
  const formattedDays = dayKeys
    .map((businessDateKey) => {
      const scheduleContext = scheduleContextByDateKey.get(businessDateKey);

      if (!scheduleContext) {
        return null;
      }

      const attendanceDay = dayByDateKey.get(businessDateKey) ?? null;
      const holiday = holidayByDateKey.get(scheduleContext.holidayLookupKey) ?? null;
      const attendanceDayTimezone =
        attendanceDay?.timezone ?? scheduleContext.resolution.workSchedule.timezone;
      const dayReference =
        businessDateKey === getBusinessDateKey(new Date(), scheduleContext.resolution.workSchedule.timezone)
          ? new Date()
          : toBusinessDateEnd(
              businessDateKey,
              attendanceDayTimezone
            );

      return formatAttendanceDay(
        attendanceDay,
        scheduleContext.resolution,
        holiday,
        scheduleContext.scheduleDay,
        dayReference,
        businessDateKey
      );
    })
    .filter((day): day is NonNullable<typeof day> => Boolean(day));

  return {
    employee: {
      id: employee.id,
      displayName: employee.displayName,
      designation: employee.designation,
      departmentName: employee.department?.name ?? null,
      office: employee.office
    },
    filters: dateRange,
    days: formattedDays
  };
};

const createTenantAttendanceSessionBase = async (
  session: TenantScopedSession,
  input: {
    employeeId: string;
    businessDateKey: string;
    loginAt: string;
    logoutAt?: string | null;
  }
) => {
  parseBusinessDateKey(input.businessDateKey);
  const loginAt = new Date(input.loginAt);
  const logoutAt = input.logoutAt ? new Date(input.logoutAt) : null;

  if (Number.isNaN(loginAt.getTime())) {
    throw new ValidationError('Login time is invalid');
  }

  if (logoutAt && Number.isNaN(logoutAt.getTime())) {
    throw new ValidationError('Logout time is invalid');
  }

  if (logoutAt && logoutAt <= loginAt) {
    throw new ValidationError('Logout time must be after login time');
  }

  const employee = await prisma.employee.findFirst({
    where: {
      id: input.employeeId,
      tenantId: session.tenantId
    },
    select: {
      id: true,
      tenantId: true,
      displayName: true,
      departmentId: true,
      employmentStatus: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }
  await ensureAttendanceCorrectionAuthority(session, employee.id);

  if (employee.employmentStatus === 'terminated') {
    throw new ForbiddenError('Cannot create attendance for terminated employees');
  }

  const targetDate = toBusinessDateReference(input.businessDateKey);
  const resolution = await resolveWorkScheduleForEmployee(employee.id, targetDate, session).catch(
    () => null
  );
  const timezone = resolution?.workSchedule.timezone ?? 'Asia/Kolkata';

  if (getBusinessDateKey(loginAt, timezone) !== input.businessDateKey) {
    throw new ValidationError('Login time must stay within the selected attendance date');
  }

  if (logoutAt && getBusinessDateKey(logoutAt, timezone) !== input.businessDateKey) {
    throw new ValidationError('Logout time must stay within the selected attendance date');
  }

  const createdSessionResult = await prisma.$transaction(async (tx) => {
    let attendanceDay = await tx.attendanceDay.findFirst({
      where: {
        tenantId: session.tenantId,
        employeeId: employee.id,
        businessDateKey: input.businessDateKey
      },
      include: {
        sessions: {
          include: {
            breaks: true
          }
        }
      }
    });

    if (!attendanceDay) {
      const holiday = await resolveHolidayForDepartment(
        employee.departmentId,
        targetDate,
        {
          tenantId: session.tenantId,
          timeZone: timezone
        }
      ).catch(() => null);

      attendanceDay = await tx.attendanceDay.create({
        data: {
          tenantId: session.tenantId,
          employeeId: employee.id,
          businessDate: toBusinessDate(input.businessDateKey),
          businessDateKey: input.businessDateKey,
          timezone,
          workScheduleId: resolution?.workSchedule.id ?? null,
          workScheduleName: resolution?.workSchedule.name ?? null,
          workScheduleSource: resolution?.source ?? null,
          workScheduleSourceLabel: resolution?.sourceLabel ?? null,
          workScheduleAssignmentId: resolution?.assignmentId ?? null,
          isHoliday: Boolean(holiday),
          holidayId: holiday?.id ?? null,
          holidayName: holiday?.name ?? null
        },
        include: {
          sessions: {
            include: {
              breaks: true
            }
          }
        }
      });
    }

    await lockAttendanceDayRow(tx, attendanceDay.id);

    const lockedDay = await tx.attendanceDay.findFirst({
      where: {
        id: attendanceDay.id
      },
      include: {
        sessions: {
          include: {
            breaks: true
          }
        }
      }
    });

    if (!lockedDay) {
      throw new NotFoundError('Attendance day', attendanceDay.id);
    }

    const proposedEnd = logoutAt ?? new Date('9999-12-31T23:59:59.999Z');
    const overlapsSiblingSession = lockedDay.sessions.some((sibling) => {
      const siblingEnd = sibling.logoutAt ?? new Date('9999-12-31T23:59:59.999Z');
      return loginAt < siblingEnd && sibling.loginAt < proposedEnd;
    });

    if (overlapsSiblingSession) {
      throw new ConflictError('Entered timing overlaps another attendance session for this day');
    }

    const createdSession = await tx.attendanceSession.create({
      data: {
        attendanceDayId: attendanceDay.id,
        loginAt,
        logoutAt
      }
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'session_create',
      entityType: 'attendance_session',
      entityId: createdSession.id,
      summary: 'Attendance session created from tenant attendance workspace',
      afterData: {
        sessionId: createdSession.id,
        attendanceDayId: attendanceDay.id,
        businessDateKey: input.businessDateKey,
        loginAt: createdSession.loginAt.toISOString(),
        logoutAt: createdSession.logoutAt?.toISOString() ?? null
      },
      metadata: {
        attendanceDayId: attendanceDay.id,
        businessDateKey: input.businessDateKey,
        employeeId: employee.id,
        sessionId: createdSession.id
      }
    });

    return {
      attendanceDayId: attendanceDay.id,
      createdSession
    };
  });

  logOperationalEvent('Attendance session created from tenant attendance workspace', {
    tenantId: session.tenantId,
    employeeId: employee.id,
    employeeDisplayName: employee.displayName,
    sessionId: createdSessionResult.createdSession.id,
    correctedByUserId: session.userId,
    businessDateKey: input.businessDateKey
  });

  return {
    sessionId: createdSessionResult.createdSession.id,
    attendanceDayId: createdSessionResult.attendanceDayId,
    loginAt: createdSessionResult.createdSession.loginAt.toISOString(),
    logoutAt: createdSessionResult.createdSession.logoutAt?.toISOString() ?? null
  };
};

const updateTenantAttendanceSessionBase = async (
  session: TenantScopedSession,
  input: {
    sessionId: string;
    loginAt: string;
    logoutAt?: string | null;
  }
) => {
  const loginAt = new Date(input.loginAt);
  const logoutAt = input.logoutAt ? new Date(input.logoutAt) : null;

  if (Number.isNaN(loginAt.getTime())) {
    throw new ValidationError('Login time is invalid');
  }

  if (logoutAt && Number.isNaN(logoutAt.getTime())) {
    throw new ValidationError('Logout time is invalid');
  }

  if (logoutAt && logoutAt <= loginAt) {
    throw new ValidationError('Logout time must be after login time');
  }

  const sessionRecord = await prisma.attendanceSession.findFirst({
    where: {
      id: input.sessionId,
      attendanceDay: {
        tenantId: session.tenantId
      }
    },
    include: {
      breaks: true,
      attendanceDay: {
        include: {
          sessions: true,
          employee: {
            select: {
              id: true,
              displayName: true
            }
          }
        }
      }
    }
  });

  if (!sessionRecord) {
    throw new NotFoundError('Attendance session');
  }
  await ensureAttendanceCorrectionAuthority(session, sessionRecord.attendanceDay.employee.id);

  if (
    getBusinessDateKey(loginAt, sessionRecord.attendanceDay.timezone) !==
    sessionRecord.attendanceDay.businessDateKey
  ) {
    throw new ValidationError('Login time must stay within the attendance business date');
  }

  if (
    logoutAt &&
    getBusinessDateKey(logoutAt, sessionRecord.attendanceDay.timezone) !==
      sessionRecord.attendanceDay.businessDateKey
  ) {
    throw new ValidationError('Logout time must stay within the attendance business date');
  }

  const hasOpenBreak = sessionRecord.breaks.some((attendanceBreak) => attendanceBreak.breakEndAt === null);

  if (hasOpenBreak) {
    throw new ConflictError('End the active break before correcting this attendance session');
  }

  const breaksOutsideSession = sessionRecord.breaks.some((attendanceBreak) => {
    if (attendanceBreak.breakStartAt < loginAt) {
      return true;
    }

    if (logoutAt && attendanceBreak.breakEndAt && attendanceBreak.breakEndAt > logoutAt) {
      return true;
    }

    return false;
  });

  if (breaksOutsideSession) {
    throw new ValidationError('Break timings must stay inside the corrected login and logout range');
  }

  const proposedEnd = logoutAt ?? new Date('9999-12-31T23:59:59.999Z');
  const overlapsSiblingSession = sessionRecord.attendanceDay.sessions.some((sibling) => {
    if (sibling.id === sessionRecord.id) {
      return false;
    }

    const siblingEnd = sibling.logoutAt ?? new Date('9999-12-31T23:59:59.999Z');
    return loginAt < siblingEnd && sibling.loginAt < proposedEnd;
  });

  if (overlapsSiblingSession) {
    throw new ConflictError('Corrected timing overlaps another attendance session for this day');
  }

  const updatedSession = await prisma.$transaction(async (tx) => {
    const sessionUpdate = await tx.attendanceSession.update({
      where: {
        id: sessionRecord.id
      },
      data: {
        loginAt,
        logoutAt
      },
      include: {
        breaks: {
          orderBy: {
            breakStartAt: 'asc'
          }
        },
        attendanceDay: true
      }
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'session_update',
      entityType: 'attendance_session',
      entityId: sessionUpdate.id,
      summary: 'Attendance session corrected',
      beforeData: {
        sessionId: sessionRecord.id,
        loginAt: sessionRecord.loginAt.toISOString(),
        logoutAt: sessionRecord.logoutAt?.toISOString() ?? null
      },
      afterData: {
        sessionId: sessionUpdate.id,
        loginAt: sessionUpdate.loginAt.toISOString(),
        logoutAt: sessionUpdate.logoutAt?.toISOString() ?? null
      },
      metadata: {
        attendanceDayId: sessionRecord.attendanceDayId,
        businessDateKey: sessionRecord.attendanceDay.businessDateKey,
        employeeId: sessionRecord.attendanceDay.employee.id,
        sessionId: sessionUpdate.id
      }
    });

    return sessionUpdate;
  });

  logOperationalEvent('Attendance session corrected', {
    tenantId: session.tenantId,
    employeeId: sessionRecord.attendanceDay.employeeId,
    employeeDisplayName: sessionRecord.attendanceDay.employee.displayName,
    sessionId: updatedSession.id,
    correctedByUserId: session.userId,
    businessDateKey: sessionRecord.attendanceDay.businessDateKey
  });

  return {
    sessionId: updatedSession.id,
    attendanceDayId: updatedSession.attendanceDayId,
    loginAt: updatedSession.loginAt.toISOString(),
    logoutAt: updatedSession.logoutAt?.toISOString() ?? null
  };
};

const cancelTenantAttendanceDayBase = async (
  session: TenantScopedSession,
  input: {
    employeeId: string;
    businessDateKey: string;
  }
) => {
  parseBusinessDateKey(input.businessDateKey);

  const attendanceDay = await prisma.attendanceDay.findFirst({
    where: {
      tenantId: session.tenantId,
      employeeId: input.employeeId,
      businessDateKey: input.businessDateKey
    },
    include: {
      sessions: {
        include: {
          breaks: true,
          breakSkipLogs: true
        },
        orderBy: { loginAt: 'asc' }
      },
      employee: {
        select: { id: true, displayName: true }
      }
    }
  });

  if (!attendanceDay || attendanceDay.sessions.length === 0) {
    throw new NotFoundError('Attendance session');
  }

  await ensureAttendanceCorrectionAuthority(session, attendanceDay.employee.id);

  await prisma.$transaction(async (tx) => {
    await recordAttendanceAuditEvent(tx, session, {
      action: 'session_cancel',
      entityType: 'attendance_day',
      entityId: attendanceDay.id,
      summary: 'Attendance sessions cancelled from tenant attendance workspace',
      beforeData: {
        attendanceDayId: attendanceDay.id,
        businessDateKey: attendanceDay.businessDateKey,
        sessions: attendanceDay.sessions.map((attendanceSession) => ({
          sessionId: attendanceSession.id,
          loginAt: attendanceSession.loginAt.toISOString(),
          logoutAt: attendanceSession.logoutAt?.toISOString() ?? null,
          breaks: attendanceSession.breaks.map((attendanceBreak) => ({
            breakId: attendanceBreak.id,
            breakStartAt: attendanceBreak.breakStartAt.toISOString(),
            breakEndAt: attendanceBreak.breakEndAt?.toISOString() ?? null
          })),
          skippedBreaks: attendanceSession.breakSkipLogs.map((skippedBreak) => ({
            id: skippedBreak.id,
            reason: skippedBreak.reason
          }))
        }))
      },
      afterData: { attendanceDayId: attendanceDay.id, sessions: [] },
      metadata: {
        attendanceDayId: attendanceDay.id,
        businessDateKey: attendanceDay.businessDateKey,
        employeeId: attendanceDay.employee.id,
        sessionIds: attendanceDay.sessions.map((attendanceSession) => attendanceSession.id)
      }
    });

    await tx.attendanceSession.deleteMany({
      where: { attendanceDayId: attendanceDay.id }
    });
  });

  logOperationalEvent('Attendance sessions cancelled from tenant attendance workspace', {
    tenantId: session.tenantId,
    employeeId: attendanceDay.employee.id,
    employeeDisplayName: attendanceDay.employee.displayName,
    attendanceDayId: attendanceDay.id,
    cancelledSessionIds: attendanceDay.sessions.map((attendanceSession) => attendanceSession.id),
    correctedByUserId: session.userId,
    businessDateKey: attendanceDay.businessDateKey
  });

  return {
    attendanceDayId: attendanceDay.id,
    businessDateKey: attendanceDay.businessDateKey,
    cancelledSessionCount: attendanceDay.sessions.length
  };
};

const createTenantAttendanceBreakBase = async (
  session: TenantScopedSession,
  input: {
    sessionId: string;
    breakStartAt: string;
    breakEndAt?: string | null;
  }
) => {
  const breakStartAt = new Date(input.breakStartAt);
  const breakEndAt = input.breakEndAt ? new Date(input.breakEndAt) : null;

  if (Number.isNaN(breakStartAt.getTime())) {
    throw new ValidationError('Break start time is invalid');
  }

  if (breakEndAt && Number.isNaN(breakEndAt.getTime())) {
    throw new ValidationError('Break end time is invalid');
  }

  if (breakEndAt && breakEndAt <= breakStartAt) {
    throw new ValidationError('Break end time must be after break start time');
  }

  const sessionRecord = await prisma.attendanceSession.findFirst({
    where: {
      id: input.sessionId,
      attendanceDay: {
        tenantId: session.tenantId
      }
    },
    include: {
      breaks: true,
      attendanceDay: {
        include: {
          employee: {
            select: {
              id: true,
              displayName: true
            }
          }
        }
      }
    }
  });

  if (!sessionRecord) {
    throw new NotFoundError('Attendance session');
  }
  await ensureAttendanceCorrectionAuthority(session, sessionRecord.attendanceDay.employee.id);

  const sessionStartAt = sessionRecord.loginAt;
  const sessionEndAt = sessionRecord.logoutAt;

  if (breakStartAt < sessionStartAt) {
    throw new ValidationError('Break timing must stay inside the attendance session');
  }

  if (sessionEndAt && breakStartAt >= sessionEndAt) {
    throw new ValidationError('Break timing must stay inside the attendance session');
  }

  if (breakEndAt && sessionEndAt && breakEndAt > sessionEndAt) {
    throw new ValidationError('Break timing must stay inside the attendance session');
  }

  if (!breakEndAt && sessionEndAt) {
    throw new ConflictError('Closed attendance sessions cannot contain an active break');
  }

  const proposedEnd = breakEndAt ?? new Date('9999-12-31T23:59:59.999Z');
  const overlapsSiblingBreak = sessionRecord.breaks.some((siblingBreak) => {
    const siblingEnd = siblingBreak.breakEndAt ?? new Date('9999-12-31T23:59:59.999Z');
    return breakStartAt < siblingEnd && siblingBreak.breakStartAt < proposedEnd;
  });

  if (overlapsSiblingBreak) {
    throw new ConflictError('Entered break timing overlaps another break in this session');
  }

  const createdBreak = await prisma.$transaction(async (tx) => {
    const breakRecord = await tx.attendanceBreak.create({
      data: {
        attendanceSessionId: sessionRecord.id,
        breakStartAt,
        breakEndAt,
        source: 'manager'
      }
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'break_create',
      entityType: 'attendance_break',
      entityId: breakRecord.id,
      summary: 'Attendance break created from tenant attendance workspace',
      afterData: {
        breakId: breakRecord.id,
        sessionId: sessionRecord.id,
        breakStartAt: breakRecord.breakStartAt.toISOString(),
        breakEndAt: breakRecord.breakEndAt?.toISOString() ?? null
      },
      metadata: {
        attendanceDayId: sessionRecord.attendanceDayId,
        businessDateKey: sessionRecord.attendanceDay.businessDateKey,
        employeeId: sessionRecord.attendanceDay.employee.id,
        sessionId: sessionRecord.id,
        breakId: breakRecord.id
      }
    });

    return breakRecord;
  });

  logOperationalEvent('Attendance break created from tenant attendance workspace', {
    tenantId: session.tenantId,
    employeeId: sessionRecord.attendanceDay.employee.id,
    employeeDisplayName: sessionRecord.attendanceDay.employee.displayName,
    sessionId: sessionRecord.id,
    breakId: createdBreak.id,
    correctedByUserId: session.userId,
    businessDateKey: sessionRecord.attendanceDay.businessDateKey
  });

  return {
    breakId: createdBreak.id,
    sessionId: sessionRecord.id,
    attendanceDayId: sessionRecord.attendanceDayId,
    breakStartAt: createdBreak.breakStartAt.toISOString(),
    breakEndAt: createdBreak.breakEndAt?.toISOString() ?? null
  };
};

const updateTenantAttendanceBreakBase = async (
  session: TenantScopedSession,
  input: {
    breakId: string;
    breakStartAt: string;
    breakEndAt?: string | null;
  }
) => {
  const breakStartAt = new Date(input.breakStartAt);
  const breakEndAt = input.breakEndAt ? new Date(input.breakEndAt) : null;

  if (Number.isNaN(breakStartAt.getTime())) {
    throw new ValidationError('Break start time is invalid');
  }

  if (breakEndAt && Number.isNaN(breakEndAt.getTime())) {
    throw new ValidationError('Break end time is invalid');
  }

  if (breakEndAt && breakEndAt <= breakStartAt) {
    throw new ValidationError('Break end time must be after break start time');
  }

  const breakRecord = await prisma.attendanceBreak.findFirst({
    where: {
      id: input.breakId,
      attendanceSession: {
        attendanceDay: {
          tenantId: session.tenantId
        }
      }
    },
    include: {
      attendanceSession: {
        include: {
          breaks: true,
          attendanceDay: {
            include: {
              employee: {
                select: {
                  id: true,
                  displayName: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!breakRecord) {
    throw new NotFoundError('Attendance break');
  }
  await ensureAttendanceCorrectionAuthority(session, breakRecord.attendanceSession.attendanceDay.employee.id);

  const sessionRecord = breakRecord.attendanceSession;
  const sessionStartAt = sessionRecord.loginAt;
  const sessionEndAt = sessionRecord.logoutAt;

  if (breakStartAt < sessionStartAt) {
    throw new ValidationError('Break timing must stay inside the attendance session');
  }

  if (sessionEndAt && breakStartAt >= sessionEndAt) {
    throw new ValidationError('Break timing must stay inside the attendance session');
  }

  if (breakEndAt && sessionEndAt && breakEndAt > sessionEndAt) {
    throw new ValidationError('Break timing must stay inside the attendance session');
  }

  if (!breakEndAt && sessionEndAt) {
    throw new ConflictError('Closed attendance sessions cannot contain an active break');
  }

  const proposedEnd = breakEndAt ?? new Date('9999-12-31T23:59:59.999Z');
  const overlapsSiblingBreak = sessionRecord.breaks.some((siblingBreak) => {
    if (siblingBreak.id === breakRecord.id) {
      return false;
    }

    const siblingEnd = siblingBreak.breakEndAt ?? new Date('9999-12-31T23:59:59.999Z');
    return breakStartAt < siblingEnd && siblingBreak.breakStartAt < proposedEnd;
  });

  if (overlapsSiblingBreak) {
    throw new ConflictError('Corrected break timing overlaps another break in this session');
  }

  const updatedBreak = await prisma.$transaction(async (tx) => {
    const breakUpdate = await tx.attendanceBreak.update({
      where: {
        id: breakRecord.id
      },
      data: {
        breakStartAt,
        breakEndAt
      },
      include: {
        attendanceSession: {
          include: {
            attendanceDay: true
          }
        }
      }
    });

    await recordAttendanceAuditEvent(tx, session, {
      action: 'break_update',
      entityType: 'attendance_break',
      entityId: breakUpdate.id,
      summary: 'Attendance break corrected',
      beforeData: {
        breakId: breakRecord.id,
        breakStartAt: breakRecord.breakStartAt.toISOString(),
        breakEndAt: breakRecord.breakEndAt?.toISOString() ?? null
      },
      afterData: {
        breakId: breakUpdate.id,
        breakStartAt: breakUpdate.breakStartAt.toISOString(),
        breakEndAt: breakUpdate.breakEndAt?.toISOString() ?? null
      },
      metadata: {
        attendanceDayId: breakRecord.attendanceSession.attendanceDayId,
        businessDateKey: breakRecord.attendanceSession.attendanceDay.businessDateKey,
        employeeId: breakRecord.attendanceSession.attendanceDay.employee.id,
        sessionId: breakRecord.attendanceSession.id,
        breakId: breakUpdate.id
      }
    });

    return breakUpdate;
  });

  logOperationalEvent('Attendance break corrected', {
    tenantId: session.tenantId,
    employeeId: sessionRecord.attendanceDay.employee.id,
    employeeDisplayName: sessionRecord.attendanceDay.employee.displayName,
    sessionId: sessionRecord.id,
    breakId: updatedBreak.id,
    correctedByUserId: session.userId,
    businessDateKey: sessionRecord.attendanceDay.businessDateKey
  });

  return {
    breakId: updatedBreak.id,
    sessionId: sessionRecord.id,
    attendanceDayId: sessionRecord.attendanceDayId,
    breakStartAt: updatedBreak.breakStartAt.toISOString(),
    breakEndAt: updatedBreak.breakEndAt?.toISOString() ?? null
  };
};

export const runAttendanceBreakReminderJob = async (
  referenceNow = new Date()
) => {
  const cutoff = new Date(
    referenceNow.getTime() - BREAK_EXCEEDED_REMINDER_MINUTES * 60 * 1000
  );

  const activeBreaks = await prisma.attendanceBreak.findMany({
    where: {
      breakEndAt: null,
      breakExceededReminderSentAt: null,
      breakStartAt: {
        lte: cutoff
      }
    },
    include: {
      attendanceSession: {
        include: {
          attendanceDay: {
            include: {
              employee: {
                select: {
                  id: true,
                  displayName: true,
                  membershipId: true
                }
              }
            }
          }
        }
      }
    },
    orderBy: {
      breakStartAt: 'asc'
    },
    take: 200
  });

  let sentCount = 0;
  let skippedCount = 0;

  for (const activeBreak of activeBreaks) {
    const attendanceDay = activeBreak.attendanceSession.attendanceDay;
    const employee = attendanceDay.employee;

    if (!employee.membershipId) {
      skippedCount += 1;
      continue;
    }

    const claimed = await prisma.attendanceBreak.updateMany({
      where: {
        id: activeBreak.id,
        breakEndAt: null,
        breakExceededReminderSentAt: null
      },
      data: {
        breakExceededReminderSentAt: referenceNow
      }
    });

    if (claimed.count === 0) {
      skippedCount += 1;
      continue;
    }

    const breakMinutes = Math.max(
      BREAK_EXCEEDED_REMINDER_MINUTES,
      Math.floor((referenceNow.getTime() - activeBreak.breakStartAt.getTime()) / 60000)
    );
    const breakLabel = formatMinutesAsHours(breakMinutes);

    await notifyEvent({
      tenantId: attendanceDay.tenantId,
      eventType: 'attendance.break.exceeded',
      actorMembershipId: null,
      recipientMembershipIds: [employee.membershipId],
      recipientEmployeeIds: [employee.id],
      entityType: 'attendance_break',
      entityId: activeBreak.id,
      title: 'Break still active',
      message: `Your break has been running for ${breakLabel}. Please end it if you are back.`,
      actionUrl: '/ess/attendance',
      metadata: {
        attendanceDayId: attendanceDay.id,
        attendanceSessionId: activeBreak.attendanceSessionId,
        attendanceBreakId: activeBreak.id,
        employeeId: employee.id,
        employeeName: employee.displayName,
        breakStartAt: activeBreak.breakStartAt.toISOString(),
        breakMinutes,
        thresholdMinutes: BREAK_EXCEEDED_REMINDER_MINUTES
      }
    });

    sentCount += 1;
  }

  logOperationalEvent('Attendance break reminder job completed', {
    scannedCount: activeBreaks.length,
    sentCount,
    skippedCount,
    thresholdMinutes: BREAK_EXCEEDED_REMINDER_MINUTES
  });

  return {
    scannedCount: activeBreaks.length,
    sentCount,
    skippedCount,
    thresholdMinutes: BREAK_EXCEEDED_REMINDER_MINUTES
  };
};

export const runAttendanceCheckoutReminderJob = async (
  referenceNow = new Date()
) => {
  const openSessions = await prisma.attendanceSession.findMany({
    where: {
      logoutAt: null,
      checkoutReminderSentAt: null
    },
    include: {
      attendanceDay: {
        include: {
          employee: {
            select: {
              id: true,
              displayName: true,
              membershipId: true
            }
          }
        }
      }
    },
    orderBy: {
      loginAt: 'asc'
    },
    take: 300
  });

  let sentCount = 0;
  let skippedCount = 0;

  for (const session of openSessions) {
    const attendanceDay = session.attendanceDay;
    const employee = attendanceDay.employee;

    if (!employee.membershipId) {
      skippedCount += 1;
      continue;
    }

    const scheduleResolution = await resolveWorkScheduleForEmployee(
      employee.id,
      attendanceDay.businessDate,
      INTERNAL_SCHEDULER_CONTEXT
    ).catch(() => null);
    const scheduleDay = scheduleResolution
      ? getScheduleDaySnapshot(
          {
            source: scheduleResolution.source,
            sourceLabel: scheduleResolution.sourceLabel,
            assignmentId: scheduleResolution.assignmentId,
            effectiveFrom: '',
            effectiveTo: null,
            workSchedule: scheduleResolution.workSchedule
          },
          attendanceDay.businessDateKey
        )
      : null;

    if (!scheduleDay?.enabled || !scheduleDay.endTime) {
      skippedCount += 1;
      continue;
    }

    const scheduledEndAt = localDateTimeToUtc(
      attendanceDay.businessDateKey,
      scheduleDay.endTime,
      attendanceDay.timezone
    );
    const reminderAfter = new Date(
      scheduledEndAt.getTime() + CHECKOUT_REMINDER_GRACE_MINUTES * 60 * 1000
    );

    if (referenceNow < reminderAfter) {
      skippedCount += 1;
      continue;
    }

    const claimed = await prisma.attendanceSession.updateMany({
      where: {
        id: session.id,
        logoutAt: null,
        checkoutReminderSentAt: null
      },
      data: {
        checkoutReminderSentAt: referenceNow
      }
    });

    if (claimed.count === 0) {
      skippedCount += 1;
      continue;
    }

    await notifyEvent({
      tenantId: attendanceDay.tenantId,
      eventType: 'attendance.checkout.reminder',
      actorMembershipId: null,
      recipientMembershipIds: [employee.membershipId],
      recipientEmployeeIds: [employee.id],
      entityType: 'attendance_session',
      entityId: session.id,
      title: 'Checkout reminder',
      message: `You are still checked in after your scheduled end time (${scheduleDay.endTime}). Please check out if your workday is complete.`,
      actionUrl: '/ess/attendance',
      metadata: {
        attendanceDayId: attendanceDay.id,
        attendanceSessionId: session.id,
        employeeId: employee.id,
        employeeName: employee.displayName,
        businessDateKey: attendanceDay.businessDateKey,
        scheduledEndAt: scheduledEndAt.toISOString(),
        graceMinutes: CHECKOUT_REMINDER_GRACE_MINUTES
      }
    });

    sentCount += 1;
  }

  logOperationalEvent('Attendance checkout reminder job completed', {
    scannedCount: openSessions.length,
    sentCount,
    skippedCount,
    graceMinutes: CHECKOUT_REMINDER_GRACE_MINUTES
  });

  return {
    scannedCount: openSessions.length,
    sentCount,
    skippedCount,
    graceMinutes: CHECKOUT_REMINDER_GRACE_MINUTES
  };
};

export const attendanceUtils = {
  ATTENDANCE_REPORT_BREAK_WARNING_MINUTES,
  attendanceReportLegend,
  attendanceReportWarningRules,
  formatAttendanceReportMonthLabel,
  formatAttendanceReportWeekday,
  isValidAttendanceReportMonthKey,
  getLastDateKeyOfAttendanceReportMonth,
  getPayrollFrozenAttendanceForMonth,
  formatTimestampTimeOnlyInTimezone,
  getBusinessDateKey,
  getWeekdayFromBusinessDateKey,
  getOccurrenceNumberInMonth,
  getMonthQueryBounds,
  localDateTimeToUtc,
  toBusinessDateEnd,
  getScheduleDaySnapshot,
  isAttendanceStatusEligibleForLateMark,
  resolveAttendanceReportLateMarkPolicy,
  isLateMarkPenaltySequence,
  buildHolidayLookupMap,
  resolveScheduleResolutionForDate,
  calculateBreakMinutes,
  calculateSessionWorkedMinutes,
  getAutoLogoutScheduledBreaks,
  buildAttendanceState,
  classifyAttendanceDayResult,
  formatMinutesAsHours,
  getConfiguredBreakAllowanceMinutes,
  getCreditedAttendanceMinutes,
  combineAttendanceAndLeaveDisplayCode,
  getAttendanceReportAttendancePayableValue,
  getAttendanceReportLopValue,
  isAttendanceReportDateBeforeJoinDate
};

// Each tenant-admin attendance edit refreshes that employee's month in the saved attendance report right
// away. If the refresh cannot run or fails, the month is marked as changed instead, so the report offers a
// sync. Employees' own check-in and check-out are not tracked here.
type AttendanceReportChangeTarget = {
  tenantId: string;
  employeeId: string;
  dateKey: string;
  membershipId: string | null;
};

const withAttendanceReportRefresh =
  <Args extends unknown[], Result>(
    action: (...args: Args) => Promise<Result>,
    describe: (
      args: Args,
      result: Result
    ) => AttendanceReportChangeTarget | null | Promise<AttendanceReportChangeTarget | null>
  ) =>
  async (...args: Args): Promise<Result> => {
    const result = await action(...args);
    let target: AttendanceReportChangeTarget | null = null;

    try {
      target = await describe(args, result);

      if (target) {
        // Loaded here because the report service imports this file.
        const { refreshAttendanceReportEmployeeDay } = await import('./attendance-report-store.service');
        const outcome = await refreshAttendanceReportEmployeeDay(target);

        if (outcome === 'failed') {
          await markAttendanceReportChanged({
            tenantId: target.tenantId,
            kind: 'dates',
            from: target.dateKey,
            employeeId: target.employeeId
          });
        }
      }
    } catch {
      if (target) {
        await markAttendanceReportChanged({
          tenantId: target.tenantId,
          kind: 'dates',
          from: target.dateKey,
          employeeId: target.employeeId
        });
      }
    }

    return result;
  };

const attendanceChangeTarget = (
  session: TenantScopedSession,
  attendanceDay: { tenantId: string; employeeId: string; businessDateKey: string } | null | undefined
): AttendanceReportChangeTarget | null =>
  attendanceDay && attendanceDay.tenantId === session.tenantId
    ? {
        tenantId: session.tenantId,
        employeeId: attendanceDay.employeeId,
        dateKey: attendanceDay.businessDateKey,
        membershipId: session.membershipId
      }
    : null;

const attendanceChangeTargetForSession = async (session: TenantScopedSession, sessionId: string) => {
  const record = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    select: { attendanceDay: { select: { tenantId: true, employeeId: true, businessDateKey: true } } }
  });

  return attendanceChangeTarget(session, record?.attendanceDay);
};

export const createTenantAttendanceSession = withAttendanceReportRefresh(
  createTenantAttendanceSessionBase,
  (args): AttendanceReportChangeTarget => ({
    tenantId: args[0].tenantId,
    employeeId: args[1].employeeId,
    dateKey: args[1].businessDateKey,
    membershipId: args[0].membershipId
  })
);

export const updateTenantAttendanceSession = withAttendanceReportRefresh(
  updateTenantAttendanceSessionBase,
  (args) => attendanceChangeTargetForSession(args[0], args[1].sessionId)
);

export const cancelTenantAttendanceDay = withAttendanceReportRefresh(
  cancelTenantAttendanceDayBase,
  (args): AttendanceReportChangeTarget => ({
    tenantId: args[0].tenantId,
    employeeId: args[1].employeeId,
    dateKey: args[1].businessDateKey,
    membershipId: args[0].membershipId
  })
);

export const createTenantAttendanceBreak = withAttendanceReportRefresh(
  createTenantAttendanceBreakBase,
  (args) => attendanceChangeTargetForSession(args[0], args[1].sessionId)
);

export const updateTenantAttendanceBreak = withAttendanceReportRefresh(
  updateTenantAttendanceBreakBase,
  async (args) => {
    const record = await prisma.attendanceBreak.findUnique({
      where: { id: args[1].breakId },
      select: {
        attendanceSession: {
          select: { attendanceDay: { select: { tenantId: true, employeeId: true, businessDateKey: true } } }
        }
      }
    });

    return attendanceChangeTarget(args[0], record?.attendanceSession.attendanceDay);
  }
);

export const approveAttendanceCorrectionRequest = withAttendanceReportRefresh(
  approveAttendanceCorrectionRequestBase,
  async (args) => {
    const request = await prisma.attendanceCorrectionRequest.findFirst({
      where: { id: args[1], tenantId: args[0].tenantId },
      select: { employeeId: true, businessDateKey: true }
    });

    return request
      ? {
          tenantId: args[0].tenantId,
          employeeId: request.employeeId,
          dateKey: request.businessDateKey,
          membershipId: args[0].membershipId
        }
      : null;
  }
);
