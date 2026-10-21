import {
  LeaveRequestAllocationStatus,
  LeaveRequestStatus,
  type LeaveRequest
} from '@prisma/client';
import { distributeApprovedLeave } from '@/modules/attendance/attendance-accounting';
import {
  buildBusinessDateKeysInRange,
  toBusinessDateReference
} from '@/modules/work-schedule-resolution/business-date';
import { resolveMonthHolidayLookupMap } from '@/modules/work-schedule-resolution/holiday-resolution.service';
import {
  resolveMonthScheduleContextMap,
  type EmployeeScheduleResolutionSubject
} from '@/modules/work-schedule-resolution/schedule-resolution.service';
import { prisma } from '@/shared/db/prisma';
import { ValidationError } from '@/shared/errors';

export type ApprovedLeaveDistributionEmployee = EmployeeScheduleResolutionSubject;

export type ApprovedLeaveDistributionRequest = Pick<
  LeaveRequest,
  | 'id'
  | 'tenantId'
  | 'employeeId'
  | 'leaveType'
  | 'startDate'
  | 'endDate'
  | 'halfDayPlacement'
  | 'status'
>;

export type ApprovedLeaveDistributionRange = {
  startDate: Date;
  endDate: Date;
};

export type ApprovedLeaveDateDistributionResult =
  | {
      status: 'reconstructed';
      dates: Array<{
        dateKey: string;
        leaveType: string;
        paidFraction: number;
        lopFraction: number;
      }>;
    }
  | {
      status: 'unavailable';
      reason: string;
      dates: [];
    };

const unavailable = (reason: string): ApprovedLeaveDateDistributionResult => ({
  status: 'unavailable',
  reason,
  dates: []
});

const isValidDate = (value: Date) => !Number.isNaN(value.getTime());

const isExpectedScheduleResolutionFailure = (error: unknown) =>
  error instanceof ValidationError &&
  error.message === 'No resolved work schedule is available for this employee and date';

/**
 * Reconstructs approved leave from persisted allocation totals and the same effective-dated
 * schedule/holiday rules used by Attendance. It is intentionally read-only and does not turn
 * reconstruction into historical accounting evidence.
 */
export const resolveApprovedLeaveDateDistribution = async ({
  tenantId,
  employee,
  leaveRequest,
  range
}: {
  tenantId: string;
  employee: ApprovedLeaveDistributionEmployee;
  leaveRequest: ApprovedLeaveDistributionRequest;
  range: ApprovedLeaveDistributionRange;
}): Promise<ApprovedLeaveDateDistributionResult> => {
  if (employee.tenantId !== tenantId || leaveRequest.tenantId !== tenantId) {
    return unavailable('Tenant scope does not match the requested leave distribution.');
  }

  if (leaveRequest.employeeId !== employee.id) {
    return unavailable('Employee scope does not match the requested leave distribution.');
  }

  if (leaveRequest.status !== LeaveRequestStatus.approved) {
    return unavailable('Leave request is not approved.');
  }

  if (
    !isValidDate(leaveRequest.startDate) ||
    !isValidDate(leaveRequest.endDate) ||
    !isValidDate(range.startDate) ||
    !isValidDate(range.endDate) ||
    leaveRequest.startDate > leaveRequest.endDate ||
    range.startDate > range.endDate
  ) {
    return unavailable('Leave request or requested range has invalid dates.');
  }

  const leaveDateKeys = buildBusinessDateKeysInRange(
    leaveRequest.startDate,
    leaveRequest.endDate
  );
  const rangeStartKey = range.startDate.toISOString().slice(0, 10);
  const rangeEndKey = range.endDate.toISOString().slice(0, 10);

  if (
    leaveDateKeys.length === 0 ||
    leaveDateKeys[leaveDateKeys.length - 1] < rangeStartKey ||
    leaveDateKeys[0] > rangeEndKey
  ) {
    return { status: 'reconstructed', dates: [] };
  }

  const allocations = await prisma.leaveRequestAllocation.findMany({
    where: {
      tenantId,
      employeeId: employee.id,
      requestId: leaveRequest.id,
      status: LeaveRequestAllocationStatus.consumed
    },
    select: {
      startDate: true,
      endDate: true,
      totalDays: true,
      paidDays: true,
      lopDays: true
    },
    orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }]
  });

  if (allocations.length === 0) {
    return unavailable('Consumed leave allocation records are unavailable for this request.');
  }

  let scheduleByDateKey;
  let holidayByDateKey;
  try {
    [scheduleByDateKey, holidayByDateKey] = await Promise.all([
      resolveMonthScheduleContextMap(
        employee,
        toBusinessDateReference(leaveDateKeys[0]),
        toBusinessDateReference(leaveDateKeys[leaveDateKeys.length - 1]),
        leaveRequest.startDate,
        leaveRequest.endDate
      ),
      resolveMonthHolidayLookupMap(employee, leaveRequest.startDate, leaveRequest.endDate)
    ]);
  } catch (error) {
    if (isExpectedScheduleResolutionFailure(error)) {
      return unavailable('Historical work schedule data is unavailable for this leave request.');
    }

    throw error;
  }

  if (!leaveDateKeys.every((dateKey) => scheduleByDateKey.has(dateKey))) {
    return unavailable('Historical work schedule data is incomplete for this leave request.');
  }

  const requestStartKey = leaveRequest.startDate.toISOString().slice(0, 10);
  const requestEndKey = leaveRequest.endDate.toISOString().slice(0, 10);
  const distributed = distributeApprovedLeave(
    leaveDateKeys.map((dateKey) => ({
      dateKey,
      weight:
        (leaveRequest.halfDayPlacement === 'start' && dateKey === requestStartKey) ||
        (leaveRequest.halfDayPlacement === 'end' && dateKey === requestEndKey)
          ? 0.5
          : 1,
      isWorkingDay: Boolean(scheduleByDateKey.get(dateKey)?.scheduleDay.enabled) &&
        !holidayByDateKey.has(dateKey)
    })),
    allocations.map((allocation) => ({
      startDate: allocation.startDate,
      endDate: allocation.endDate,
      totalDays: Number(allocation.totalDays),
      paidDays: Number(allocation.paidDays),
      lopDays: Number(allocation.lopDays)
    }))
  );

  return {
    status: 'reconstructed',
    dates: leaveDateKeys.flatMap((dateKey) => {
      if (dateKey < rangeStartKey || dateKey > rangeEndKey) {
        return [];
      }

      const distribution = distributed.get(dateKey);
      if (!distribution) {
        return [];
      }

      return [{
        dateKey,
        leaveType: leaveRequest.leaveType,
        paidFraction: distribution.paidFraction,
        lopFraction: distribution.lopFraction
      }];
    })
  };
};
