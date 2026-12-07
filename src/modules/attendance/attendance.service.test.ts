import { describe, expect, it } from 'vitest';
import { HolidayType } from '@prisma/client';
import { attendanceUtils } from './attendance.service';

const referenceNow = new Date('2026-04-20T12:00:00.000Z');

const createBreak = (startAt: string, endAt: string | null) => ({
  id: `break-${startAt}`,
  breakStartAt: new Date(startAt),
  breakEndAt: endAt ? new Date(endAt) : null
});

const createSession = (
  loginAt: string,
  logoutAt: string | null,
  breaks: Array<ReturnType<typeof createBreak>> = []
) => ({
  id: `session-${loginAt}`,
  loginAt: new Date(loginAt),
  logoutAt: logoutAt ? new Date(logoutAt) : null,
  breaks
});

const createResolution = (input: {
  source?: 'employee' | 'department' | 'office' | 'tenant';
  sourceLabel?: string;
  assignmentId?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  timezone?: string;
  scheduleType?: 'duration_based' | 'clock_based';
  lateMarkEnabled?: boolean;
  lateMarkGraceMinutes?: number | null;
  allowedLateMarksPerMonth?: number | null;
  lateMarkPenaltyMode?: 'lop' | 'lop_half_day' | null;
  saturdayRules?: Array<{ occurrenceNumber: number; enabled: boolean }>;
  mondayOverride?: {
    fullDayMinimumMinutes: number;
    halfDayMinimumMinutes: number;
  };
}) => ({
  source: input.source ?? 'tenant',
  sourceLabel: input.sourceLabel ?? 'Tenant default schedule',
  assignmentId: input.assignmentId ?? null,
  effectiveFrom: input.effectiveFrom,
  effectiveTo: input.effectiveTo ?? null,
  workSchedule: {
    id: `schedule-${input.assignmentId ?? input.source ?? 'tenant'}`,
    tenantId: 'tenant-1',
    name: 'Standard',
    effectiveFrom: input.effectiveFrom,
    timezone: input.timezone ?? 'Asia/Kolkata',
    standardHoursPerDayMinutes: 480,
    standardHoursPerDayLabel: '8h 00m',
    fullDayMinimumMinutes: 420,
    fullDayMinimumLabel: '7h 00m',
    halfDayMinimumMinutes: 240,
    halfDayMinimumLabel: '4h 00m',
    scheduleType: input.scheduleType ?? 'duration_based',
    lateMarkEnabled: input.lateMarkEnabled ?? false,
    lateMarkGraceMinutes: input.lateMarkGraceMinutes ?? null,
    logoutGraceMinutes: 15,
    allowedLateMarksPerMonth: input.allowedLateMarksPerMonth ?? null,
    lateMarkPenaltyMode: input.lateMarkPenaltyMode ?? null,
    isDefault: input.source === 'tenant',
    status: 'active' as const,
    activeDayCount: 5,
    totalWeeklyMinutes: 2400,
    totalWeeklyHoursLabel: '40h 00m',
    saturdayPattern: input.saturdayRules?.length ? 'custom' : 'all_off',
    occurrenceRules:
      input.saturdayRules?.map((rule) => ({
        id: 'rule-' + String(rule.occurrenceNumber),
        dayOfWeek: 'saturday',
        label: 'Saturday ' + String(rule.occurrenceNumber),
        occurrenceNumber: rule.occurrenceNumber,
        enabled: rule.enabled
      })) ?? [],
    createdAt: input.effectiveFrom,
    updatedAt: input.effectiveFrom,
    days: [
      {
        id: 'day-mon',
        dayOfWeek: 'monday',
        label: 'Monday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: input.mondayOverride?.fullDayMinimumMinutes ?? null,
        fullDayMinimumLabel: input.mondayOverride
          ? attendanceUtils.formatMinutesAsHours(input.mondayOverride.fullDayMinimumMinutes)
          : null,
        halfDayMinimumMinutes: input.mondayOverride?.halfDayMinimumMinutes ?? null,
        halfDayMinimumLabel: input.mondayOverride
          ? attendanceUtils.formatMinutesAsHours(input.mondayOverride.halfDayMinimumMinutes)
          : null,
        inheritsScheduleThresholds: !input.mondayOverride,
        resolvedFullDayMinimumMinutes:
          input.mondayOverride?.fullDayMinimumMinutes ?? 420,
        resolvedFullDayMinimumLabel: attendanceUtils.formatMinutesAsHours(
          input.mondayOverride?.fullDayMinimumMinutes ?? 420
        ),
        resolvedHalfDayMinimumMinutes:
          input.mondayOverride?.halfDayMinimumMinutes ?? 240,
        resolvedHalfDayMinimumLabel: attendanceUtils.formatMinutesAsHours(
          input.mondayOverride?.halfDayMinimumMinutes ?? 240
        )
      },
      {
        id: 'day-tue',
        dayOfWeek: 'tuesday',
        label: 'Tuesday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m'
      },
      {
        id: 'day-wed',
        dayOfWeek: 'wednesday',
        label: 'Wednesday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m'
      },
      {
        id: 'day-thu',
        dayOfWeek: 'thursday',
        label: 'Thursday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m'
      },
      {
        id: 'day-fri',
        dayOfWeek: 'friday',
        label: 'Friday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m'
      },
      {
        id: 'day-sat',
        dayOfWeek: 'saturday',
        label: 'Saturday',
        enabled: false,
        dailyMinutes: null,
        dailyHoursLabel: '0h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m'
      },
      {
        id: 'day-sun',
        dayOfWeek: 'sunday',
        label: 'Sunday',
        enabled: false,
        dailyMinutes: null,
        dailyHoursLabel: '0h 00m',
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m'
      }
    ]
  }
});

describe('attendanceUtils', () => {
  it('derives a business date key from the resolved schedule timezone', () => {
    const key = attendanceUtils.getBusinessDateKey(
      new Date('2026-04-17T20:00:00.000Z'),
      'Asia/Kolkata'
    );

    expect(key).toBe('2026-04-18');
  });

  it('derives the attendance day end in the resolved schedule timezone', () => {
    expect(
      attendanceUtils.toBusinessDateEnd('2026-08-06', 'Asia/Kolkata').toISOString()
    ).toBe('2026-08-06T18:29:59.999Z');
  });

  it('derives the saturday occurrence number in a month', () => {
    expect(attendanceUtils.getOccurrenceNumberInMonth('2026-08-01')).toBe(1);
    expect(attendanceUtils.getOccurrenceNumberInMonth('2026-08-22')).toBe(4);
    expect(attendanceUtils.getOccurrenceNumberInMonth('2026-08-29')).toBe(5);
  });

  it('keeps month query bounds on the first and last day at UTC midnight', () => {
    const bounds = attendanceUtils.getMonthQueryBounds('2026-06');

    expect(bounds.monthStart.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(bounds.monthEnd.toISOString()).toBe('2026-06-30T00:00:00.000Z');
  });

  it('applies saturday occurrence overrides when deriving the schedule day snapshot', () => {
    const snapshot = attendanceUtils.getScheduleDaySnapshot(
      {
        source: 'tenant',
        sourceLabel: 'Tenant default schedule',
        assignmentId: null,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        workSchedule: {
          id: 'schedule-1',
          tenantId: 'tenant-1',
          name: 'Standard',
          effectiveFrom: '2026-01-01T00:00:00.000Z',
          timezone: 'Asia/Kolkata',
          standardHoursPerDayMinutes: 480,
          standardHoursPerDayLabel: '8h 00m',
          fullDayMinimumMinutes: 420,
          fullDayMinimumLabel: '7h 00m',
          halfDayMinimumMinutes: 240,
          halfDayMinimumLabel: '4h 00m',
          scheduleType: 'duration_based',
          lateMarkEnabled: false,
          lateMarkGraceMinutes: null,
          logoutGraceMinutes: 15,
          allowedLateMarksPerMonth: null,
          lateMarkPenaltyMode: null,
          isDefault: true,
          status: 'active',
          activeDayCount: 6,
          totalWeeklyMinutes: 2880,
          totalWeeklyHoursLabel: '48h 00m',
          saturdayPattern: 'first_third_fifth',
          occurrenceRules: [
            {
              id: 'rule-2',
              dayOfWeek: 'saturday',
              label: 'Saturday 2',
              occurrenceNumber: 2,
              enabled: false
            },
            {
              id: 'rule-4',
              dayOfWeek: 'saturday',
              label: 'Saturday 4',
              occurrenceNumber: 4,
              enabled: false
            }
          ],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          days: [
            {
              id: 'day-mon',
              dayOfWeek: 'monday',
              label: 'Monday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            },
            {
              id: 'day-tue',
              dayOfWeek: 'tuesday',
              label: 'Tuesday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            },
            {
              id: 'day-wed',
              dayOfWeek: 'wednesday',
              label: 'Wednesday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            },
            {
              id: 'day-thu',
              dayOfWeek: 'thursday',
              label: 'Thursday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            },
            {
              id: 'day-fri',
              dayOfWeek: 'friday',
              label: 'Friday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            },
            {
              id: 'day-sat',
              dayOfWeek: 'saturday',
              label: 'Saturday',
              enabled: true,
              dailyMinutes: 360,
              dailyHoursLabel: '6h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            },
            {
              id: 'day-sun',
              dayOfWeek: 'sunday',
              label: 'Sunday',
              enabled: false,
              dailyMinutes: null,
              dailyHoursLabel: '0h 00m',
              startTime: null,
              endTime: null,
              fullDayMinimumMinutes: null,
              fullDayMinimumLabel: null,
              halfDayMinimumMinutes: null,
              halfDayMinimumLabel: null,
              inheritsScheduleThresholds: true,
              resolvedFullDayMinimumMinutes: 420,
              resolvedFullDayMinimumLabel: '7h 00m',
              resolvedHalfDayMinimumMinutes: 240,
              resolvedHalfDayMinimumLabel: '4h 00m'
            }
          ]
        }
      },
      '2026-08-08'
    );

    expect(snapshot.enabled).toBe(false);
    expect(snapshot.occurrenceNumber).toBe(2);
  });

  it('treats second/fourth/fifth saturday patterns as off on first saturday for legacy saved schedules', () => {
    const legacyResolution = createResolution({
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      saturdayRules: [
        { occurrenceNumber: 2, enabled: true },
        { occurrenceNumber: 4, enabled: true },
        { occurrenceNumber: 5, enabled: true }
      ]
    });

    const resolution = {
      ...legacyResolution,
      workSchedule: {
        ...legacyResolution.workSchedule,
        saturdayPattern: 'second_fourth_fifth' as const,
        days: legacyResolution.workSchedule.days.map((day) =>
          day.dayOfWeek === 'saturday' ? { ...day, enabled: true } : day
        )
      }
    };

    const firstSaturday = attendanceUtils.getScheduleDaySnapshot(
      resolution,
      '2026-08-01'
    );
    const secondSaturday = attendanceUtils.getScheduleDaySnapshot(
      resolution,
      '2026-08-08'
    );

    expect(firstSaturday.enabled).toBe(false);
    expect(firstSaturday.occurrenceNumber).toBe(1);
    expect(secondSaturday.enabled).toBe(true);
    expect(secondSaturday.occurrenceNumber).toBe(2);
  });

  it('adds multiple breaks correctly, including an active break up to the reference time', () => {
    const totalBreakMinutes = attendanceUtils.calculateBreakMinutes(
      [
        createBreak('2026-04-20T09:30:00.000Z', '2026-04-20T09:45:00.000Z'),
        createBreak('2026-04-20T10:15:00.000Z', null)
      ],
      referenceNow
    );

    expect(totalBreakMinutes).toBe(120);
  });

  it('calculates worked minutes for a closed session after subtracting all breaks', () => {
    const workedMinutes = attendanceUtils.calculateSessionWorkedMinutes(
      createSession('2026-04-20T08:00:00.000Z', '2026-04-20T12:00:00.000Z', [
        createBreak('2026-04-20T09:00:00.000Z', '2026-04-20T09:15:00.000Z'),
        createBreak('2026-04-20T10:30:00.000Z', '2026-04-20T10:45:00.000Z')
      ]),
      referenceNow
    );

    expect(workedMinutes).toBe(210);
  });

  it('selects only auto-logout breaks fully inside the attendance session', () => {
    const session = createSession('2026-04-20T03:30:00.000Z', null);
    const scheduledBreaks = attendanceUtils.getAutoLogoutScheduledBreaks({
      session,
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Kolkata',
      logoutAt: new Date('2026-04-20T12:30:00.000Z'),
      scheduleDay: {
        weekday: 'monday',
        label: 'Monday',
        enabled: true,
        dailyMinutes: 465,
        dailyHoursLabel: '7h 45m',
        startTime: '09:00',
        endTime: '18:00',
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m',
        occurrenceNumber: null,
        breaks: [
          {
            id: 'break-lunch',
            name: 'Lunch',
            startTime: '13:00',
            endTime: '14:00',
            durationMinutes: 60,
            durationLabel: '1h 00m',
            sortOrder: 0,
            autoApplyOnLogout: true
          },
          {
            id: 'break-tea',
            name: 'Tea',
            startTime: '16:30',
            endTime: '16:45',
            durationMinutes: 15,
            durationLabel: '0h 15m',
            sortOrder: 1,
            autoApplyOnLogout: false
          }
        ]
      }
    });

    expect(scheduledBreaks).toHaveLength(1);
    expect(scheduledBreaks[0].breakStartAt.toISOString()).toBe('2026-04-20T07:30:00.000Z');
    expect(scheduledBreaks[0].breakEndAt.toISOString()).toBe('2026-04-20T08:30:00.000Z');
    expect(scheduledBreaks[0].source).toBe('auto_logout');
  });

  it('does not auto-apply scheduled breaks outside a half-day session', () => {
    const session = createSession('2026-04-20T03:30:00.000Z', null);
    const scheduledBreaks = attendanceUtils.getAutoLogoutScheduledBreaks({
      session,
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Kolkata',
      logoutAt: new Date('2026-04-20T07:00:00.000Z'),
      scheduleDay: {
        weekday: 'monday',
        label: 'Monday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: '09:00',
        endTime: '18:00',
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m',
        occurrenceNumber: null,
        breaks: [
          {
            id: 'break-lunch',
            name: 'Lunch',
            startTime: '13:00',
            endTime: '14:00',
            durationMinutes: 60,
            durationLabel: '1h 00m',
            sortOrder: 0,
            autoApplyOnLogout: true
          }
        ]
      }
    });

    expect(scheduledBreaks).toHaveLength(0);
  });

  it('does not auto-apply a scheduled break when a completed break fulfils it by sequence', () => {
    const session = createSession('2026-04-20T03:30:00.000Z', null, [
      createBreak('2026-04-20T07:20:00.000Z', '2026-04-20T07:40:00.000Z')
    ]);
    const scheduledBreaks = attendanceUtils.getAutoLogoutScheduledBreaks({
      session,
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Kolkata',
      logoutAt: new Date('2026-04-20T12:30:00.000Z'),
      scheduleDay: {
        weekday: 'monday',
        label: 'Monday',
        enabled: true,
        dailyMinutes: 480,
        dailyHoursLabel: '8h 00m',
        startTime: '09:00',
        endTime: '18:00',
        fullDayMinimumMinutes: null,
        fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null,
        halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true,
        resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m',
        resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m',
        occurrenceNumber: null,
        breaks: [
          {
            id: 'break-lunch',
            name: 'Lunch',
            startTime: '13:00',
            endTime: '14:00',
            durationMinutes: 60,
            durationLabel: '1h 00m',
            sortOrder: 0,
            autoApplyOnLogout: true
          }
        ]
      }
    });

    expect(scheduledBreaks).toHaveLength(0);
  });

  it('treats a second completed break outside its scheduled window as the second scheduled break', () => {
    const session = createSession('2026-04-20T03:30:00.000Z', null, [
      createBreak('2026-04-20T06:30:00.000Z', '2026-04-20T06:50:00.000Z'),
      createBreak('2026-04-20T12:00:00.000Z', '2026-04-20T12:20:00.000Z')
    ]);
    const scheduledBreaks = attendanceUtils.getAutoLogoutScheduledBreaks({
      session,
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Kolkata',
      logoutAt: new Date('2026-04-20T13:30:00.000Z'),
      scheduleDay: {
        weekday: 'monday', label: 'Monday', enabled: true, dailyMinutes: 480,
        dailyHoursLabel: '8h 00m', startTime: '09:00', endTime: '18:00',
        fullDayMinimumMinutes: null, fullDayMinimumLabel: null,
        halfDayMinimumMinutes: null, halfDayMinimumLabel: null,
        inheritsScheduleThresholds: true, resolvedFullDayMinimumMinutes: 420,
        resolvedFullDayMinimumLabel: '7h 00m', resolvedHalfDayMinimumMinutes: 240,
        resolvedHalfDayMinimumLabel: '4h 00m', occurrenceNumber: null,
        breaks: [
          { id: 'break-one', name: 'Break 1', startTime: '13:00', endTime: '13:15', durationMinutes: 15, durationLabel: '0h 15m', sortOrder: 0, autoApplyOnLogout: true },
          { id: 'break-two', name: 'Break 2', startTime: '16:00', endTime: '16:20', durationMinutes: 20, durationLabel: '0h 20m', sortOrder: 1, autoApplyOnLogout: true }
        ]
      }
    });

    expect(scheduledBreaks).toHaveLength(0);
  });

  it('reports an active break state when the latest session has an open break', () => {
    const state = attendanceUtils.buildAttendanceState(
      {
        id: 'day-1',
        sessions: [
          createSession('2026-04-20T08:00:00.000Z', null, [
            createBreak('2026-04-20T10:00:00.000Z', null)
          ])
        ]
      } as never,
      referenceNow
    );

    expect(state.state).toBe('on_break');
    expect(state.label).toBe('Break is active');
    expect(state.totalBreakMinutes).toBe(120);
  });

  it('reports a completed day after multiple sessions and breaks are closed', () => {
    const state = attendanceUtils.buildAttendanceState(
      {
        id: 'day-2',
        sessions: [
          createSession('2026-04-20T08:00:00.000Z', '2026-04-20T12:00:00.000Z', [
            createBreak('2026-04-20T09:00:00.000Z', '2026-04-20T09:15:00.000Z')
          ]),
          createSession('2026-04-20T13:00:00.000Z', '2026-04-20T17:00:00.000Z', [
            createBreak('2026-04-20T15:00:00.000Z', '2026-04-20T15:30:00.000Z')
          ])
        ]
      } as never,
      referenceNow
    );

    expect(state.state).toBe('completed');
    expect(state.totalWorkedMinutes).toBe(435);
    expect(state.totalBreakMinutes).toBe(45);
  });

  it('returns a holiday-aware not-marked message when no session exists yet', () => {
    const state = attendanceUtils.buildAttendanceState(
      {
        id: 'day-3',
        isHoliday: true,
        sessions: []
      } as never,
      referenceNow
    );

    expect(state.state).toBe('not_marked');
    expect(state.nextAction).toContain('holiday');
  });

  it('formats minute totals into hour labels consistently', () => {
    expect(attendanceUtils.formatMinutesAsHours(0)).toBe('0h 00m');
    expect(attendanceUtils.formatMinutesAsHours(67)).toBe('1h 07m');
  });

  it('classifies worked minutes as full day, half day, or short day', () => {
    const resolution = createResolution({
      effectiveFrom: '2026-01-01T00:00:00.000Z'
    });
    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(resolution, '2026-04-20');

    expect(
      attendanceUtils.classifyAttendanceDayResult({
        totalWorkedMinutes: 420,
        totalBreakMinutes: 0,
        scheduleDay
      }).dayResult
    ).toBe('full_day');
    expect(
      attendanceUtils.classifyAttendanceDayResult({
        totalWorkedMinutes: 240,
        totalBreakMinutes: 0,
        scheduleDay
      }).dayResult
    ).toBe('half_day');
    expect(
      attendanceUtils.classifyAttendanceDayResult({
        totalWorkedMinutes: 120,
        totalBreakMinutes: 0,
        scheduleDay
      }).dayResult
    ).toBe('short_day');
  });

  it('credits recorded break minutes up to the configured schedule break allowance', () => {
    const resolution = createResolution({
      effectiveFrom: '2026-01-01T00:00:00.000Z'
    });
    const monday = resolution.workSchedule.days[0] as typeof resolution.workSchedule.days[0] & {
      breaks: Array<{
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        durationMinutes: number;
        durationLabel: string;
        sortOrder: number;
      }>;
    };
    monday.breaks = [
      {
        id: 'break-lunch',
        name: 'Lunch',
        startTime: '13:00',
        endTime: '13:30',
        durationMinutes: 30,
        durationLabel: '0h 30m',
        sortOrder: 0
      }
    ];
    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(resolution, '2026-04-20');

    expect(
      attendanceUtils.getCreditedAttendanceMinutes({
        totalWorkedMinutes: 390,
        totalBreakMinutes: 45,
        scheduleDay
      })
    ).toBe(420);
    expect(
      attendanceUtils.classifyAttendanceDayResult({
        totalWorkedMinutes: 390,
        totalBreakMinutes: 45,
        scheduleDay
      }).dayResult
    ).toBe('full_day');
  });

  it('uses weekday threshold overrides exactly when they are configured', () => {
    const resolution = createResolution({
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      mondayOverride: {
        fullDayMinimumMinutes: 300,
        halfDayMinimumMinutes: 150
      }
    });
    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(resolution, '2026-04-20');

    expect(
      attendanceUtils.classifyAttendanceDayResult({
        totalWorkedMinutes: 300,
        totalBreakMinutes: 0,
        scheduleDay
      }).dayResult
    ).toBe('full_day');
    expect(
      attendanceUtils.classifyAttendanceDayResult({
        totalWorkedMinutes: 150,
        totalBreakMinutes: 0,
        scheduleDay
      }).dayResult
    ).toBe('half_day');
  });

  it('prefers the highest-precedence applicable schedule assignment for a day', () => {
    const resolution = attendanceUtils.resolveScheduleResolutionForDate({
      targetDate: new Date('2026-04-15T12:00:00.000Z'),
      layers: [
        { assigneeType: 'employee', assigneeId: 'employee-1', label: 'Employee override' },
        { assigneeType: 'department', assigneeId: 'department-1', label: 'Department assignment' },
        { assigneeType: 'office', assigneeId: 'office-1', label: 'Office assignment' },
        { assigneeType: 'tenant', assigneeId: null, label: 'Tenant default schedule' }
      ],
      assignments: [
        {
          id: 'department-assignment',
          assigneeType: 'department',
          assigneeId: 'department-1',
          effectiveFrom: new Date('2026-04-01T00:00:00.000Z'),
          effectiveTo: null,
          workSchedule: createResolution({
            source: 'department',
            sourceLabel: 'Department assignment',
            assignmentId: 'department-assignment',
            effectiveFrom: '2026-04-01T00:00:00.000Z'
          }).workSchedule
        },
        {
          id: 'employee-assignment',
          assigneeType: 'employee',
          assigneeId: 'employee-1',
          effectiveFrom: new Date('2026-04-10T00:00:00.000Z'),
          effectiveTo: null,
          workSchedule: createResolution({
            source: 'employee',
            sourceLabel: 'Employee override',
            assignmentId: 'employee-assignment',
            effectiveFrom: '2026-04-10T00:00:00.000Z'
          }).workSchedule
        }
      ],
      fallbackResolution: createResolution({
        source: 'tenant',
        sourceLabel: 'Tenant default schedule',
        effectiveFrom: '2026-01-01T00:00:00.000Z'
      })
    });

    expect(resolution?.source).toBe('employee');
    expect(resolution?.assignmentId).toBe('employee-assignment');
  });

  it('falls back to the default tenant schedule when no layered assignment matches', () => {
    const resolution = attendanceUtils.resolveScheduleResolutionForDate({
      targetDate: new Date('2026-04-15T12:00:00.000Z'),
      layers: [
        { assigneeType: 'employee', assigneeId: 'employee-1', label: 'Employee override' },
        { assigneeType: 'tenant', assigneeId: null, label: 'Tenant default schedule' }
      ],
      assignments: [],
      fallbackResolution: createResolution({
        source: 'tenant',
        sourceLabel: 'Tenant default schedule',
        effectiveFrom: '2026-01-01T00:00:00.000Z'
      })
    });

    expect(resolution?.source).toBe('tenant');
    expect(resolution?.assignmentId).toBeNull();
  });

  it('prefers a department holiday over a tenant holiday for the same day', () => {
    const holidayLookup = attendanceUtils.buildHolidayLookupMap(
      [
        {
          id: 'tenant-holiday',
          tenantId: 'tenant-1',
          name: 'Founders Day',
          holidayDate: new Date('2026-04-14T00:00:00.000Z'),
          holidayDateKey: '2026-04-14',
          scope: 'tenant',
          holidayType: HolidayType.compulsory,
          departmentId: null,
          departmentName: null,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z')
        },
        {
          id: 'department-holiday',
          tenantId: 'tenant-1',
          name: 'Engineering Offsite',
          holidayDate: new Date('2026-04-14T00:00:00.000Z'),
          holidayDateKey: '2026-04-14',
          scope: 'department',
          holidayType: HolidayType.compulsory,
          departmentId: 'department-1',
          departmentName: 'Engineering',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z')
        }
      ],
      'department-1'
    );

    expect(holidayLookup.get('2026-04-14')?.id).toBe('department-holiday');
  });

  it('resolves late mark policy only for enabled clock-based schedule days', () => {
    const resolution = createResolution({
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      scheduleType: 'clock_based',
      lateMarkEnabled: true,
      lateMarkGraceMinutes: 15,
      allowedLateMarksPerMonth: 3,
      lateMarkPenaltyMode: 'lop'
    });
    const monday = resolution.workSchedule.days[0] as unknown as {
      startTime: string | null;
      endTime: string | null;
    };
    monday.startTime = '09:00';
    monday.endTime = '18:00';

    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(resolution, '2026-04-20');

    expect(
      attendanceUtils.resolveAttendanceReportLateMarkPolicy({
        resolution,
        scheduleDay
      })
    ).toEqual({
      enabled: true,
      graceMinutes: 15,
      allowedLateMarksPerMonth: 3,
      penaltyMode: 'lop'
    });
  });

  it('marks the next late sequence after the limit as a penalty day', () => {
    expect(
      attendanceUtils.isLateMarkPenaltySequence({
        sequenceNumber: 3,
        allowedLateMarksPerMonth: 3,
        penaltyMode: 'lop'
      })
    ).toBe(true);

    expect(
      attendanceUtils.isLateMarkPenaltySequence({
        sequenceNumber: 4,
        allowedLateMarksPerMonth: 3,
        penaltyMode: 'lop'
      })
    ).toBe(false);

    expect(
      attendanceUtils.isLateMarkPenaltySequence({
        sequenceNumber: 6,
        allowedLateMarksPerMonth: 3,
        penaltyMode: 'lop_half_day'
      })
    ).toBe(true);
  });

  it('restricts late-mark eligibility to full-day attendance only', () => {
    expect(attendanceUtils.isAttendanceStatusEligibleForLateMark('full_day')).toBe(true);
    expect(attendanceUtils.isAttendanceStatusEligibleForLateMark('half_day')).toBe(false);
    expect(attendanceUtils.isAttendanceStatusEligibleForLateMark('short_day')).toBe(false);
    expect(attendanceUtils.isAttendanceStatusEligibleForLateMark('logged_in')).toBe(false);
  });

  it('combines half-day attendance with approved leave without changing the attendance value', () => {
    expect(attendanceUtils.combineAttendanceAndLeaveDisplayCode('HD', 'CL')).toBe('HD/CL');
    expect(attendanceUtils.combineAttendanceAndLeaveDisplayCode('HD', 'PL')).toBe('HD/PL');
    expect(attendanceUtils.getAttendanceReportAttendancePayableValue('HD/CL')).toBe(0.5);
    expect(attendanceUtils.getAttendanceReportAttendancePayableValue('P/CL')).toBe(0);
    expect(
      attendanceUtils.getAttendanceReportAttendancePayableValue({
        code: 'P / LM',
        isLateMarkPenalty: true,
        lateMarkPenaltyMode: 'lop'
      })
    ).toBe(0);
    expect(
      attendanceUtils.getAttendanceReportAttendancePayableValue({
        code: 'P / LM',
        isLateMarkPenalty: true,
        lateMarkPenaltyMode: 'lop_half_day'
      })
    ).toBe(0.5);
    expect(attendanceUtils.getAttendanceReportLopValue({ code: 'A' })).toBe(1);
    expect(attendanceUtils.getAttendanceReportLopValue({ code: 'HD' })).toBe(0.5);
    expect(attendanceUtils.getAttendanceReportLopValue({ code: 'HD/CL' })).toBe(0);
    expect(attendanceUtils.getAttendanceReportLopValue({ code: 'HD/HLOP' })).toBe(0.5);
  });

  it('treats dates before the employee join date as outside the attendance report', () => {
    expect(
      attendanceUtils.isAttendanceReportDateBeforeJoinDate(
        '2026-06-07',
        '2026-06-08T00:00:00.000Z'
      )
    ).toBe(true);
    expect(
      attendanceUtils.isAttendanceReportDateBeforeJoinDate(
        '2026-06-08',
        '2026-06-08T00:00:00.000Z'
      )
    ).toBe(false);
    expect(
      attendanceUtils.isAttendanceReportDateBeforeJoinDate('2026-06-01', null)
    ).toBe(false);
  });
});
