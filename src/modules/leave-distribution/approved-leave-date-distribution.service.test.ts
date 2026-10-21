import { LeaveRequestStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  findAllocations: vi.fn(),
  resolveSchedule: vi.fn(),
  resolveHolidays: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: { leaveRequestAllocation: { findMany: mocks.findAllocations } }
}));

vi.mock('@/modules/work-schedule-resolution/schedule-resolution.service', () => ({
  resolveMonthScheduleContextMap: mocks.resolveSchedule
}));

vi.mock('@/modules/work-schedule-resolution/holiday-resolution.service', () => ({
  resolveMonthHolidayLookupMap: mocks.resolveHolidays
}));

import {
  resolveApprovedLeaveDateDistribution,
  type ApprovedLeaveDistributionRequest
} from './approved-leave-date-distribution.service';

const employee = {
  id: 'employee-a',
  tenantId: 'tenant-a',
  departmentId: 'department-a',
  officeId: null,
  office: null
};

const leaveRequest = (overrides: Record<string, unknown> = {}) => ({
  id: 'request-a',
  tenantId: 'tenant-a',
  employeeId: 'employee-a',
  leaveType: 'CL',
  startDate: new Date('2026-04-06T12:00:00.000Z'),
  endDate: new Date('2026-04-07T12:00:00.000Z'),
  halfDayPlacement: 'none',
  status: LeaveRequestStatus.approved,
  ...overrides
}) as ApprovedLeaveDistributionRequest;

const range = (startDate: string, endDate: string) => ({
  startDate: new Date(`${startDate}T12:00:00.000Z`),
  endDate: new Date(`${endDate}T12:00:00.000Z`)
});

const allocation = (overrides: Record<string, unknown> = {}) => ({
  startDate: new Date('2026-04-06T12:00:00.000Z'),
  endDate: new Date('2026-04-07T12:00:00.000Z'),
  totalDays: 2,
  paidDays: 2,
  lopDays: 0,
  ...overrides
});

const schedule = (dateKeys: string[], disabled: string[] = []) =>
  new Map(
    dateKeys.map((dateKey) => [
      dateKey,
      { scheduleDay: { enabled: !disabled.includes(dateKey) } }
    ])
  );

describe('resolveApprovedLeaveDateDistribution', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.resolveSchedule.mockImplementation(async (_employee: unknown, start: Date, end: Date) => {
      const keys: string[] = [];
      for (let current = new Date(start); current <= end; current.setUTCDate(current.getUTCDate() + 1)) {
        keys.push(current.toISOString().slice(0, 10));
      }
      return schedule(keys);
    });
    mocks.resolveHolidays.mockResolvedValue(new Map());
  });

  it('distributes a normal paid full-day request by business date', async () => {
    mocks.findAllocations.mockResolvedValue([allocation()]);

    await expect(
      resolveApprovedLeaveDateDistribution({
        tenantId: 'tenant-a',
        employee,
        leaveRequest: leaveRequest(),
        range: range('2026-04-01', '2026-04-30')
      })
    ).resolves.toEqual({
      status: 'reconstructed',
      dates: [
        { dateKey: '2026-04-06', leaveType: 'CL', paidFraction: 1, lopFraction: 0 },
        { dateKey: '2026-04-07', leaveType: 'CL', paidFraction: 1, lopFraction: 0 }
      ]
    });
  });

  it('keeps half-days and LOP separate', async () => {
    mocks.findAllocations.mockResolvedValue([
      allocation({ totalDays: 1.5, paidDays: 0.5, lopDays: 1 })
    ]);

    const result = await resolveApprovedLeaveDateDistribution({
      tenantId: 'tenant-a',
      employee,
      leaveRequest: leaveRequest({ halfDayPlacement: 'start' }),
      range: range('2026-04-01', '2026-04-30')
    });

    expect(result).toEqual({
      status: 'reconstructed',
      dates: [
        { dateKey: '2026-04-06', leaveType: 'CL', paidFraction: 0.5, lopFraction: 0 },
        { dateKey: '2026-04-07', leaveType: 'CL', paidFraction: 0, lopFraction: 1 }
      ]
    });
  });

  it('combines distinct persisted allocation ranges without duplicating dates', async () => {
    const request = leaveRequest({
      startDate: new Date('2026-04-06T12:00:00.000Z'),
      endDate: new Date('2026-04-08T12:00:00.000Z'),
      leaveType: 'SL'
    });
    mocks.findAllocations.mockResolvedValue([
      allocation({ endDate: new Date('2026-04-07T12:00:00.000Z') }),
      allocation({
        startDate: new Date('2026-04-08T12:00:00.000Z'),
        endDate: new Date('2026-04-08T12:00:00.000Z'),
        totalDays: 1,
        paidDays: 0,
        lopDays: 1
      })
    ]);

    const result = await resolveApprovedLeaveDateDistribution({
      tenantId: 'tenant-a',
      employee,
      leaveRequest: request,
      range: range('2026-04-01', '2026-04-30')
    });

    expect(result).toEqual({
      status: 'reconstructed',
      dates: [
        { dateKey: '2026-04-06', leaveType: 'SL', paidFraction: 1, lopFraction: 0 },
        { dateKey: '2026-04-07', leaveType: 'SL', paidFraction: 1, lopFraction: 0 },
        { dateKey: '2026-04-08', leaveType: 'SL', paidFraction: 0, lopFraction: 1 }
      ]
    });
  });

  it('uses allocation ranges across calendar years rather than assigning them to the start date', async () => {
    const request = leaveRequest({
      startDate: new Date('2026-12-31T12:00:00.000Z'),
      endDate: new Date('2027-01-02T12:00:00.000Z'),
      leaveType: 'PL'
    });
    mocks.findAllocations.mockResolvedValue([
      allocation({
        startDate: new Date('2026-12-31T12:00:00.000Z'),
        endDate: new Date('2027-01-02T12:00:00.000Z'),
        totalDays: 3,
        paidDays: 2,
        lopDays: 1
      })
    ]);

    const result = await resolveApprovedLeaveDateDistribution({
      tenantId: 'tenant-a',
      employee,
      leaveRequest: request,
      range: range('2027-01-01', '2027-01-31')
    });

    expect(result).toEqual({
      status: 'reconstructed',
      dates: [
        { dateKey: '2027-01-01', leaveType: 'PL', paidFraction: 1, lopFraction: 0 },
        { dateKey: '2027-01-02', leaveType: 'PL', paidFraction: 0, lopFraction: 1 }
      ]
    });
  });

  it('uses persisted totals to preserve a holiday counted by the leave policy', async () => {
    const request = leaveRequest({
      startDate: new Date('2026-04-06T12:00:00.000Z'),
      endDate: new Date('2026-04-08T12:00:00.000Z')
    });
    mocks.findAllocations.mockResolvedValue([
      allocation({
        endDate: new Date('2026-04-08T12:00:00.000Z'),
        totalDays: 3,
        paidDays: 3
      })
    ]);
    mocks.resolveHolidays.mockResolvedValue(new Map([['2026-04-07', { id: 'holiday' }]]));

    const result = await resolveApprovedLeaveDateDistribution({
      tenantId: 'tenant-a',
      employee,
      leaveRequest: request,
      range: range('2026-04-01', '2026-04-30')
    });

    expect(result).toMatchObject({
      status: 'reconstructed',
      dates: expect.arrayContaining([
        { dateKey: '2026-04-07', leaveType: 'CL', paidFraction: 1, lopFraction: 0 }
      ])
    });
  });

  it('returns unavailable when historical schedules cannot be resolved', async () => {
    mocks.findAllocations.mockResolvedValue([allocation()]);
    mocks.resolveSchedule.mockRejectedValue(
      new ValidationError('No resolved work schedule is available for this employee and date')
    );

    await expect(
      resolveApprovedLeaveDateDistribution({
        tenantId: 'tenant-a',
        employee,
        leaveRequest: leaveRequest(),
        range: range('2026-04-01', '2026-04-30')
      })
    ).resolves.toEqual({
      status: 'unavailable',
      reason: 'Historical work schedule data is unavailable for this leave request.',
      dates: []
    });
  });

  it('does not query allocations for another tenant or a non-overlapping range', async () => {
    const tenantMismatch = await resolveApprovedLeaveDateDistribution({
      tenantId: 'tenant-b',
      employee,
      leaveRequest: leaveRequest(),
      range: range('2026-04-01', '2026-04-30')
    });
    const emptyRange = await resolveApprovedLeaveDateDistribution({
      tenantId: 'tenant-a',
      employee,
      leaveRequest: leaveRequest(),
      range: range('2026-05-01', '2026-05-31')
    });

    expect(tenantMismatch.status).toBe('unavailable');
    expect(emptyRange).toEqual({ status: 'reconstructed', dates: [] });
    expect(mocks.findAllocations).not.toHaveBeenCalled();
  });

  it('is repeatable and propagates unexpected resolution failures', async () => {
    mocks.findAllocations.mockResolvedValue([allocation()]);
    const input = {
      tenantId: 'tenant-a',
      employee,
      leaveRequest: leaveRequest(),
      range: range('2026-04-01', '2026-04-30')
    };

    await expect(resolveApprovedLeaveDateDistribution(input)).resolves.toEqual(
      await resolveApprovedLeaveDateDistribution(input)
    );

    mocks.resolveHolidays.mockRejectedValue(new Error('database connection failed'));
    await expect(resolveApprovedLeaveDateDistribution(input)).rejects.toThrow(
      'database connection failed'
    );
  });
});
