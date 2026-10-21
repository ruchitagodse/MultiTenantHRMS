import { HolidayScope, HolidayType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { buildBusinessDateKeysInRange, getBusinessDateKey } from './business-date';
import { buildHolidayLookupMap, buildHolidaySnapshot, type HolidaySnapshot } from './holiday-resolution.service';

const createHoliday = (input: {
  id: string;
  date: string;
  scope: HolidayScope;
  departmentId?: string | null;
}): HolidaySnapshot => ({
  id: input.id,
  tenantId: 'tenant-a',
  name: input.id,
  holidayDate: new Date(`${input.date}T00:00:00.000Z`),
  holidayDateKey: input.date,
  scope: input.scope,
  holidayType: HolidayType.compulsory,
  departmentId: input.departmentId ?? null,
  departmentName: input.departmentId ? 'Engineering' : null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z')
});

describe('work schedule holiday resolution', () => {
  it('builds inclusive business-date keys across a calendar-year boundary', () => {
    expect(
      buildBusinessDateKeysInRange(
        new Date('2026-12-31T12:00:00.000Z'),
        new Date('2027-01-02T12:00:00.000Z')
      )
    ).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('uses the tenant timezone when snapshotting a holiday date', () => {
    const snapshot = buildHolidaySnapshot(
      {
        id: 'holiday-1',
        tenantId: 'tenant-a',
        name: 'New year',
        holidayDate: new Date('2025-12-31T20:00:00.000Z'),
        scope: HolidayScope.tenant,
        holidayType: HolidayType.compulsory,
        departmentId: null,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        department: null
      },
      'Asia/Calcutta'
    );

    expect(snapshot.holidayDateKey).toBe('2026-01-01');
    expect(getBusinessDateKey(snapshot.holidayDate, 'Asia/Calcutta')).toBe('2026-01-01');
  });

  it('makes a department holiday override the tenant holiday on the same date', () => {
    const lookup = buildHolidayLookupMap(
      [
        createHoliday({ id: 'tenant-holiday', date: '2026-04-14', scope: HolidayScope.tenant }),
        createHoliday({
          id: 'department-holiday',
          date: '2026-04-14',
          scope: HolidayScope.department,
          departmentId: 'department-a'
        })
      ],
      'department-a'
    );

    expect(lookup.get('2026-04-14')?.id).toBe('department-holiday');
  });

  it('does not expose a department holiday to another department', () => {
    const lookup = buildHolidayLookupMap(
      [
        createHoliday({ id: 'tenant-holiday', date: '2026-04-14', scope: HolidayScope.tenant }),
        createHoliday({
          id: 'department-holiday',
          date: '2026-04-14',
          scope: HolidayScope.department,
          departmentId: 'department-a'
        })
      ],
      'department-b'
    );

    expect(lookup.get('2026-04-14')?.id).toBe('tenant-holiday');
  });
});
