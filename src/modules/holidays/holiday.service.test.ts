import { describe, expect, it } from 'vitest';
import { holidayUtils } from './holiday.service';

describe('holidayUtils', () => {
  it('normalizes a holiday date input into a UTC date and key', () => {
    const normalized = holidayUtils.normalizeBusinessDateInput('2026-12-25');

    expect(normalized.key).toBe('2026-12-25');
    expect(normalized.date.toISOString()).toBe('2026-12-25T00:00:00.000Z');
  });

  it('derives a business date key for a timezone', () => {
    const key = holidayUtils.getBusinessDateKey(
      new Date('2026-12-24T20:00:00.000Z'),
      'Asia/Calcutta'
    );

    expect(key).toBe('2026-12-25');
  });
});
