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
    expect(days[5].enabled).toBe(false);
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
});
