import { describe, expect, it } from 'vitest';
import {
  formatDateKeyInTimeZone,
  parseTimeZoneDateKey,
  parseTimeZoneDateTimeLocalValue,
  toTimeZoneDateTimeLocalValue
} from '@/shared/config/timezone-date-time';

describe('timezone-date-time', () => {
  it('round-trips datetime-local values for non-DST zones', () => {
    const iso = '2026-05-23T09:00:00.000Z';
    const localValue = toTimeZoneDateTimeLocalValue(iso, 'Asia/Kolkata');

    expect(localValue).toBe('2026-05-23T14:30');
    expect(parseTimeZoneDateTimeLocalValue(localValue, 'Asia/Kolkata')).toBe(iso);
  });

  it('round-trips datetime-local values for DST zones', () => {
    const iso = '2026-05-23T09:00:00.000Z';
    const localValue = toTimeZoneDateTimeLocalValue(iso, 'America/New_York');

    expect(localValue).toBe('2026-05-23T05:00');
    expect(parseTimeZoneDateTimeLocalValue(localValue, 'America/New_York')).toBe(iso);
  });

  it('returns an empty value when source is null', () => {
    expect(toTimeZoneDateTimeLocalValue(null, 'Asia/Kolkata')).toBe('');
  });

  it('throws for invalid datetime-local values', () => {
    expect(() =>
      parseTimeZoneDateTimeLocalValue('2026/05/23 14:30', 'Asia/Kolkata')
    ).toThrow('Date and time value is invalid');
  });

  it('formats a date key in the requested timezone', () => {
    expect(
      formatDateKeyInTimeZone(new Date('2026-06-30T20:00:00.000Z'), 'Asia/Kolkata')
    ).toBe('2026-07-01');
  });

  it('parses a timezone date key as local midnight', () => {
    expect(parseTimeZoneDateKey('2026-07-01', 'Asia/Kolkata')).toBe(
      '2026-06-30T18:30:00.000Z'
    );
  });
});
