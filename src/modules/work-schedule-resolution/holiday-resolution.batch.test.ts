import { HolidayScope, HolidayType } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  tenantSettingsFindUnique: vi.fn(),
  holidayFindMany: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: {
    tenantSettings: { findUnique: mocks.tenantSettingsFindUnique },
    holiday: { findMany: mocks.holidayFindMany }
  }
}));

import {
  resolveHolidayLookupMapsForRanges,
  resolveMonthHolidayLookupMap
} from './holiday-resolution.service';

const holiday = (
  id: string,
  date: string,
  scope: HolidayScope,
  departmentId: string | null = null
) => ({
  id,
  tenantId: 'tenant-a',
  name: id,
  holidayDate: new Date(`${date}T00:00:00.000Z`),
  scope,
  holidayType: HolidayType.compulsory,
  departmentId,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  department: departmentId ? { id: departmentId, name: departmentId } : null
});

const summarize = (lookup: Map<string, { id: string }>) =>
  Array.from(lookup.entries()).map(([key, value]) => [key, value.id]);

describe('batched holiday lookup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tenantSettingsFindUnique.mockResolvedValue({ defaultTimezone: 'UTC' });
    mocks.holidayFindMany.mockResolvedValue([
      holiday('tenant-apr-14', '2026-04-14', HolidayScope.tenant),
      holiday('dept-a-apr-14', '2026-04-14', HolidayScope.department, 'dept-a'),
      holiday('dept-b-apr-20', '2026-04-20', HolidayScope.department, 'dept-b'),
      holiday('tenant-may-01', '2026-05-01', HolidayScope.tenant),
      holiday('tenant-mar-30', '2026-03-30', HolidayScope.tenant)
    ]);
  });

  it('matches the per-request lookup for every department and range', async () => {
    const requests = [
      { departmentId: 'dept-a', start: new Date('2026-04-01T00:00:00.000Z'), end: new Date('2026-04-30T00:00:00.000Z') },
      { departmentId: 'dept-b', start: new Date('2026-04-15T00:00:00.000Z'), end: new Date('2026-05-02T00:00:00.000Z') },
      { departmentId: null, start: new Date('2026-03-28T00:00:00.000Z'), end: new Date('2026-04-02T00:00:00.000Z') }
    ];

    const batched = await resolveHolidayLookupMapsForRanges('tenant-a', requests);
    const single = await Promise.all(
      requests.map((request) =>
        resolveMonthHolidayLookupMap(
          { tenantId: 'tenant-a', departmentId: request.departmentId },
          request.start,
          request.end
        )
      )
    );

    expect(batched.map(summarize)).toEqual(single.map(summarize));
    // dept-a sees its own override on the shared date, dept-b sees the tenant holiday.
    expect(summarize(batched[0])).toContainEqual(['2026-04-14', 'dept-a-apr-14']);
    expect(batched[1].has('2026-04-14')).toBe(false);
    expect(summarize(batched[1])).toContainEqual(['2026-04-20', 'dept-b-apr-20']);
  });

  it('uses one timezone lookup and one holiday query for all requests', async () => {
    await resolveHolidayLookupMapsForRanges(
      'tenant-a',
      Array.from({ length: 50 }, (_, index) => ({
        departmentId: index % 2 ? 'dept-a' : 'dept-b',
        start: new Date('2026-04-01T00:00:00.000Z'),
        end: new Date('2026-04-30T00:00:00.000Z')
      }))
    );

    expect(mocks.tenantSettingsFindUnique).toHaveBeenCalledTimes(1);
    expect(mocks.holidayFindMany).toHaveBeenCalledTimes(1);
  });

  it('does no work for an empty request list', async () => {
    await expect(resolveHolidayLookupMapsForRanges('tenant-a', [])).resolves.toEqual([]);
    expect(mocks.holidayFindMany).not.toHaveBeenCalled();
  });
});
