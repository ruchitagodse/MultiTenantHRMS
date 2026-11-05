import { describe, expect, it } from 'vitest';
import { LeaveCancellationSource, LeaveRequestStatus } from '@prisma/client';
import { leaveUtils } from '@/modules/leave/leave.service';

const buildSchedule = (input: {
  saturdayPattern: string;
  saturdayEnabled: boolean;
  sundayEnabled: boolean;
  occurrenceRules?: Array<{ occurrenceNumber: number; enabled: boolean }>;
}) => ({
  saturdayPattern: input.saturdayPattern,
  days: [
    { dayOfWeek: 'monday', enabled: true },
    { dayOfWeek: 'tuesday', enabled: true },
    { dayOfWeek: 'wednesday', enabled: true },
    { dayOfWeek: 'thursday', enabled: true },
    { dayOfWeek: 'friday', enabled: true },
    { dayOfWeek: 'saturday', enabled: input.saturdayEnabled },
    { dayOfWeek: 'sunday', enabled: input.sundayEnabled }
  ],
  occurrenceRules: (input.occurrenceRules ?? []).map((rule) => ({
    dayOfWeek: 'saturday',
    occurrenceNumber: rule.occurrenceNumber,
    enabled: rule.enabled
  }))
});

describe('leaveUtils.canCancelLeaveRequestForSource', () => {
  const request = {
    status: LeaveRequestStatus.approved,
    startDate: new Date('2026-08-08T00:00:00.000Z')
  };

  it('allows an employee before the leave starts and blocks them on the start date', () => {
    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        request,
        LeaveCancellationSource.employee,
        new Date('2026-08-07T12:00:00.000Z')
      )
    ).toBe(true);
    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        request,
        LeaveCancellationSource.employee,
        new Date('2026-08-08T00:00:00.000Z')
      )
    ).toBe(false);
  });

  it('uses the tenant timezone to decide when the start date begins', () => {
    const startOfLeaveInIndia = new Date('2026-08-07T18:30:00.000Z');

    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        request,
        LeaveCancellationSource.employee,
        startOfLeaveInIndia,
        'Asia/Calcutta'
      )
    ).toBe(false);
    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        request,
        LeaveCancellationSource.manager,
        startOfLeaveInIndia,
        'Asia/Calcutta'
      )
    ).toBe(true);
  });

  it('allows manager and HR cancellation from the start date through start plus seven days', () => {
    for (const source of [LeaveCancellationSource.manager, LeaveCancellationSource.hr_admin]) {
      expect(
        leaveUtils.canCancelLeaveRequestForSource(
          request,
          source,
          new Date('2026-08-08T00:00:00.000Z')
        )
      ).toBe(true);
      expect(
        leaveUtils.canCancelLeaveRequestForSource(
          request,
          source,
          new Date('2026-08-15T23:59:59.999Z')
        )
      ).toBe(true);
      expect(
        leaveUtils.canCancelLeaveRequestForSource(
          request,
          source,
          new Date('2026-08-16T00:00:00.000Z')
        )
      ).toBe(false);
    }
  });

  it('anchors HR cancellation of a backdated tenant-admin entry to its creation date', () => {
    const backdatedHrRequest = {
      ...request,
      isBackdated: true,
      createdAt: new Date('2026-08-15T00:00:00.000Z'),
      reviewedAt: new Date('2026-08-20T00:00:00.000Z'),
      createdByMembership: { role: 'tenant_admin' }
    };

    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        backdatedHrRequest,
        LeaveCancellationSource.hr_admin,
        new Date('2026-08-20T12:00:00.000Z')
      )
    ).toBe(true);
    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        backdatedHrRequest,
        LeaveCancellationSource.hr_admin,
        new Date('2026-08-27T23:59:59.999Z')
      )
    ).toBe(true);
    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        backdatedHrRequest,
        LeaveCancellationSource.hr_admin,
        new Date('2026-08-28T00:00:00.000Z')
      )
    ).toBe(false);
  });

  it('does not allow declined requests to be cancelled', () => {
    expect(
      leaveUtils.canCancelLeaveRequestForSource(
        { ...request, status: LeaveRequestStatus.declined },
        LeaveCancellationSource.manager,
        new Date('2026-08-08T00:00:00.000Z')
      )
    ).toBe(false);
  });
});

describe('leaveUtils.isWeekendByResolvedWorkSchedule', () => {
  it('treats first saturday as weekend for second/fourth/fifth pattern', () => {
    const schedule = buildSchedule({
      saturdayPattern: 'second_fourth_fifth',
      saturdayEnabled: true,
      sundayEnabled: false,
      occurrenceRules: [
        { occurrenceNumber: 2, enabled: true },
        { occurrenceNumber: 4, enabled: true },
        { occurrenceNumber: 5, enabled: true }
      ]
    });

    expect(leaveUtils.isOffDayByResolvedWorkSchedule(schedule, new Date('2026-06-06T00:00:00.000Z'))).toBe(true);
  });

  it('treats second saturday as working for second/fourth/fifth pattern', () => {
    const schedule = buildSchedule({
      saturdayPattern: 'second_fourth_fifth',
      saturdayEnabled: true,
      sundayEnabled: false,
      occurrenceRules: [
        { occurrenceNumber: 2, enabled: true },
        { occurrenceNumber: 4, enabled: true },
        { occurrenceNumber: 5, enabled: true }
      ]
    });

    expect(leaveUtils.isOffDayByResolvedWorkSchedule(schedule, new Date('2026-06-13T00:00:00.000Z'))).toBe(false);
  });

  it('uses sunday configuration from work schedule', () => {
    const schedule = buildSchedule({
      saturdayPattern: 'all_off',
      saturdayEnabled: false,
      sundayEnabled: true
    });

    expect(leaveUtils.isOffDayByResolvedWorkSchedule(schedule, new Date('2026-06-07T00:00:00.000Z'))).toBe(false);
  });

  it('counts only the paid portion for balance-tracked leave usage', () => {
    expect(
      leaveUtils.getLeaveTypeUsageAmount(
        {
          isPaid: true,
          countsTowardBalance: true
        },
        {
          totalDays: 6,
          paidDays: 3
        }
      )
    ).toBe(3);
  });

  it('keeps total days for leave types that do not consume paid balance', () => {
    expect(
      leaveUtils.getLeaveTypeUsageAmount(
        {
          isPaid: false,
          countsTowardBalance: false
        },
        {
          totalDays: 6,
          paidDays: 0
        }
      )
    ).toBe(6);
  });
});
