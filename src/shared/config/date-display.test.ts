import { describe, expect, it } from 'vitest';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone
} from '@/shared/config/date-display';

describe('date-display', () => {
  it('formats date-only values with the default tenant format', () => {
    expect(formatDisplayDate('2026-06-30')).toBe('30-JUN-2026');
  });

  it('formats date-only values with alternate tenant formats', () => {
    expect(formatDisplayDate('2026-06-30', '--', { dateFormat: 'dd-mm-yyyy' })).toBe(
      '30-06-2026'
    );
    expect(formatDisplayDate('2026-06-30', '--', { dateFormat: 'mm-dd-yyyy' })).toBe(
      '06-30-2026'
    );
    expect(formatDisplayDate('2026-06-30', '--', { dateFormat: 'yyyy-mm-dd' })).toBe(
      '2026-06-30'
    );
  });

  it('formats timestamps in a tenant timezone using the selected time format', () => {
    const iso = '2026-06-30T15:45:00.000Z';

    expect(
      formatDisplayDateTimeInTimeZone(iso, 'Asia/Calcutta', '--', {
        dateFormat: 'dd-mmm-yyyy',
        timeFormat: '12h'
      })
    ).toBe('30-JUN-2026 09:15 PM');

    expect(
      formatDisplayDateTimeInTimeZone(iso, 'Asia/Calcutta', '--', {
        dateFormat: 'mm-dd-yyyy',
        timeFormat: '24h'
      })
    ).toBe('06-30-2026 21:15');
  });

  it('falls back for invalid values', () => {
    expect(formatDisplayDate('not-a-date')).toBe('--');
  });
});
