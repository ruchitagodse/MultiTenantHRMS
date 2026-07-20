import { describe, expect, it } from 'vitest';
import { workScheduleUtils } from '@/modules/work-schedules';

describe('workScheduleUtils', () => {
  it('formats minutes into hour labels', () => {
    expect(workScheduleUtils.formatMinutesAsHours(480)).toBe('8h 00m');
    expect(workScheduleUtils.formatMinutesAsHours(35)).toBe('0h 35m');
  });

  it('normalizes duration-based schedule days', () => {
    const days = workScheduleUtils.normalizeDays(
      'duration_based',
      [
        { dayOfWeek: 'monday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'tuesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'wednesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'thursday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'friday', enabled: true, dailyMinutes: 420, startTime: null, endTime: null },
        { dayOfWeek: 'saturday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
      ]
    );

    expect(days[0].dailyMinutes).toBe(480);
    expect(days[0].inheritsScheduleThresholds).toBe(true);
    expect(days[5].enabled).toBe(false);
  });

  it('accepts weekday attendance threshold overrides on working days', () => {
    const days = workScheduleUtils.normalizeDays(
      'duration_based',
      [
        {
          dayOfWeek: 'monday',
          enabled: true,
          dailyMinutes: 480,
          fullDayMinimumMinutes: 420,
          halfDayMinimumMinutes: 240,
          startTime: null,
          endTime: null
        },
        { dayOfWeek: 'tuesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'wednesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'thursday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'friday', enabled: true, dailyMinutes: 420, startTime: null, endTime: null },
        { dayOfWeek: 'saturday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
      ]
    );

    expect(days[0].inheritsScheduleThresholds).toBe(false);
    expect(days[0].fullDayMinimumMinutes).toBe(420);
    expect(days[0].halfDayMinimumMinutes).toBe(240);
  });

  it('rejects invalid weekday attendance threshold overrides', () => {
    expect(() =>
      workScheduleUtils.normalizeDays(
        'duration_based',
        [
          {
            dayOfWeek: 'monday',
            enabled: true,
            dailyMinutes: 480,
            fullDayMinimumMinutes: 240,
            halfDayMinimumMinutes: 240,
            startTime: null,
            endTime: null
          },
          { dayOfWeek: 'tuesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
          { dayOfWeek: 'wednesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
          { dayOfWeek: 'thursday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
          { dayOfWeek: 'friday', enabled: true, dailyMinutes: 420, startTime: null, endTime: null },
          { dayOfWeek: 'saturday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
          { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
        ]
      )
    ).toThrow('Monday half-day minimum must be less than full-day minimum');
  });

  it('clears weekday threshold overrides for off days', () => {
    const days = workScheduleUtils.normalizeDays(
      'duration_based',
      [
        { dayOfWeek: 'monday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'tuesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'wednesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'thursday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'friday', enabled: true, dailyMinutes: 420, startTime: null, endTime: null },
        {
          dayOfWeek: 'saturday',
          enabled: false,
          dailyMinutes: null,
          fullDayMinimumMinutes: 180,
          halfDayMinimumMinutes: 90,
          startTime: null,
          endTime: null
        },
        { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
      ]
    );

    expect(days[5].fullDayMinimumMinutes).toBeNull();
    expect(days[5].halfDayMinimumMinutes).toBeNull();
    expect(days[5].inheritsScheduleThresholds).toBe(true);
  });

  it('normalizes clock-based day breaks and deducts them from daily minutes', () => {
    const days = workScheduleUtils.normalizeDays(
      'clock_based',
      [
        {
          dayOfWeek: 'monday',
          enabled: true,
          dailyMinutes: null,
          startTime: '09:00',
          endTime: '18:00',
          breaks: [
            {
              name: 'Lunch',
              startTime: '13:00',
              endTime: '14:00',
              durationMinutes: 60,
              sortOrder: 0,
              autoApplyOnLogout: true
            },
            {
              name: 'Tea',
              startTime: '16:30',
              endTime: '16:45',
              durationMinutes: 15,
              sortOrder: 1,
              autoApplyOnLogout: false
            }
          ]
        },
        { dayOfWeek: 'tuesday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'wednesday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'thursday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'friday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'saturday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
      ]
    );

    expect(days[0].dailyMinutes).toBe(465);
    expect(days[0].breaks).toHaveLength(2);
    expect(days[0].breaks[0].autoApplyOnLogout).toBe(true);
    expect(days[0].breaks[1].autoApplyOnLogout).toBe(false);
  });

  it('rejects overlapping clock-based break rows', () => {
    expect(() =>
      workScheduleUtils.normalizeDays(
        'clock_based',
        [
          {
            dayOfWeek: 'monday',
            enabled: true,
            dailyMinutes: null,
            startTime: '09:00',
            endTime: '18:00',
            breaks: [
              { name: 'Lunch', startTime: '13:00', endTime: '14:00' },
              { name: 'Overlap', startTime: '13:30', endTime: '14:30' }
            ]
          },
          { dayOfWeek: 'tuesday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
          { dayOfWeek: 'wednesday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
          { dayOfWeek: 'thursday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
          { dayOfWeek: 'friday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
          { dayOfWeek: 'saturday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
          { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
        ]
      )
    ).toThrow('Monday break rows must not overlap');
  });

  it('accepts enabled Saturday with 2nd/4th/5th occurrence rules', () => {
    const days = workScheduleUtils.normalizeDays(
      'duration_based',
      [
        { dayOfWeek: 'monday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'tuesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'wednesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'thursday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'friday', enabled: true, dailyMinutes: 420, startTime: null, endTime: null },
        { dayOfWeek: 'saturday', enabled: true, dailyMinutes: 300, startTime: null, endTime: null },
        { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
      ]
    );
    const occurrenceRules = workScheduleUtils.normalizeOccurrenceRules([
      { dayOfWeek: 'saturday', occurrenceNumber: 2, enabled: true },
      { dayOfWeek: 'saturday', occurrenceNumber: 4, enabled: true },
      { dayOfWeek: 'saturday', occurrenceNumber: 5, enabled: true }
    ]);

    expect(() => {
      workScheduleUtils.assertSaturdayOccurrenceConsistency({
        normalizedDays: days,
        normalizedOccurrenceRules: occurrenceRules
      });
    }).not.toThrow();
  });

  it('rejects enabled Saturday occurrences when Saturday day is disabled', () => {
    const days = workScheduleUtils.normalizeDays(
      'duration_based',
      [
        { dayOfWeek: 'monday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'tuesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'wednesday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'thursday', enabled: true, dailyMinutes: 480, startTime: null, endTime: null },
        { dayOfWeek: 'friday', enabled: true, dailyMinutes: 420, startTime: null, endTime: null },
        { dayOfWeek: 'saturday', enabled: false, dailyMinutes: null, startTime: null, endTime: null },
        { dayOfWeek: 'sunday', enabled: false, dailyMinutes: null, startTime: null, endTime: null }
      ]
    );
    const occurrenceRules = workScheduleUtils.normalizeOccurrenceRules([
      { dayOfWeek: 'saturday', occurrenceNumber: 2, enabled: true },
      { dayOfWeek: 'saturday', occurrenceNumber: 4, enabled: true }
    ]);

    expect(() => {
      workScheduleUtils.assertSaturdayOccurrenceConsistency({
        normalizedDays: days,
        normalizedOccurrenceRules: occurrenceRules
      });
    }).toThrow('Saturday must be enabled when Saturday occurrence rules include working Saturdays');
  });

  it('normalizes enabled late mark policy for clock-based schedules', () => {
    expect(
      workScheduleUtils.normalizeLateMarkPolicy({
        scheduleType: 'clock_based',
        lateMarkEnabled: true,
        lateMarkGraceMinutes: 15,
        allowedLateMarksPerMonth: 3,
        lateMarkPenaltyMode: 'lop_half_day'
      })
    ).toEqual({
      lateMarkEnabled: true,
      lateMarkGraceMinutes: 15,
      allowedLateMarksPerMonth: 3,
      lateMarkPenaltyMode: 'lop_half_day'
    });
  });

  it('clears late mark policy when disabled', () => {
    expect(
      workScheduleUtils.normalizeLateMarkPolicy({
        scheduleType: 'clock_based',
        lateMarkEnabled: false,
        lateMarkGraceMinutes: 15,
        allowedLateMarksPerMonth: 3,
        lateMarkPenaltyMode: 'lop'
      })
    ).toEqual({
      lateMarkEnabled: false,
      lateMarkGraceMinutes: null,
      allowedLateMarksPerMonth: null,
      lateMarkPenaltyMode: null
    });
  });

  it('rejects late mark policy for duration-based schedules', () => {
    expect(() =>
      workScheduleUtils.normalizeLateMarkPolicy({
        scheduleType: 'duration_based',
        lateMarkEnabled: true,
        lateMarkGraceMinutes: 15,
        allowedLateMarksPerMonth: 3,
        lateMarkPenaltyMode: 'lop'
      })
    ).toThrow('Late mark policy is supported only for clock-based schedules');
  });
});
