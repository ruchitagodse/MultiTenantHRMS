import { describe, expect, it } from 'vitest';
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

describe('attendanceUtils', () => {
  it('derives a business date key from the resolved schedule timezone', () => {
    const key = attendanceUtils.getBusinessDateKey(
      new Date('2026-04-17T20:00:00.000Z'),
      'Asia/Kolkata'
    );

    expect(key).toBe('2026-04-18');
  });

  it('derives the saturday occurrence number in a month', () => {
    expect(attendanceUtils.getOccurrenceNumberInMonth('2026-08-01')).toBe(1);
    expect(attendanceUtils.getOccurrenceNumberInMonth('2026-08-22')).toBe(4);
    expect(attendanceUtils.getOccurrenceNumberInMonth('2026-08-29')).toBe(5);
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
          scheduleType: 'duration_based',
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
              endTime: null
            },
            {
              id: 'day-tue',
              dayOfWeek: 'tuesday',
              label: 'Tuesday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null
            },
            {
              id: 'day-wed',
              dayOfWeek: 'wednesday',
              label: 'Wednesday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null
            },
            {
              id: 'day-thu',
              dayOfWeek: 'thursday',
              label: 'Thursday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null
            },
            {
              id: 'day-fri',
              dayOfWeek: 'friday',
              label: 'Friday',
              enabled: true,
              dailyMinutes: 480,
              dailyHoursLabel: '8h 00m',
              startTime: null,
              endTime: null
            },
            {
              id: 'day-sat',
              dayOfWeek: 'saturday',
              label: 'Saturday',
              enabled: true,
              dailyMinutes: 360,
              dailyHoursLabel: '6h 00m',
              startTime: null,
              endTime: null
            },
            {
              id: 'day-sun',
              dayOfWeek: 'sunday',
              label: 'Sunday',
              enabled: false,
              dailyMinutes: null,
              dailyHoursLabel: '0h 00m',
              startTime: null,
              endTime: null
            }
          ]
        }
      },
      '2026-08-08'
    );

    expect(snapshot.enabled).toBe(false);
    expect(snapshot.occurrenceNumber).toBe(2);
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
});
