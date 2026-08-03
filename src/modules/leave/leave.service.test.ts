import { describe, expect, it } from 'vitest';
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
