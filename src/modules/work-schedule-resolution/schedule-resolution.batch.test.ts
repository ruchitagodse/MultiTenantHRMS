import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  assignmentFindMany: vi.fn(),
  scheduleFindFirst: vi.fn(),
  officeFindMany: vi.fn(),
  officeFindFirst: vi.fn(),
  formatWorkSchedule: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: {
    workScheduleAssignment: { findMany: mocks.assignmentFindMany },
    workSchedule: { findFirst: mocks.scheduleFindFirst },
    office: { findMany: mocks.officeFindMany, findFirst: mocks.officeFindFirst }
  }
}));

vi.mock('@/modules/work-schedules', () => ({
  formatWorkSchedule: mocks.formatWorkSchedule
}));

import {
  resolveMonthScheduleContextMap,
  resolveMonthScheduleContextMapsBatch
} from './schedule-resolution.service';

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

type RawSchedule = { id: string; startTime: string; effectiveFrom?: Date };

const formatFake = (row: RawSchedule) => ({
  id: row.id,
  name: row.id,
  saturdayPattern: 'all',
  fullDayMinimumMinutes: 480,
  fullDayMinimumLabel: '8h 00m',
  halfDayMinimumMinutes: 240,
  halfDayMinimumLabel: '4h 00m',
  occurrenceRules: [],
  days: weekdays.map((dayOfWeek) => ({
    dayOfWeek,
    label: dayOfWeek,
    enabled: dayOfWeek !== 'saturday' && dayOfWeek !== 'sunday',
    dailyMinutes: 480,
    dailyHoursLabel: '8h 00m',
    startTime: row.startTime,
    endTime: '18:00',
    fullDayMinimumMinutes: null,
    fullDayMinimumLabel: null,
    halfDayMinimumMinutes: null,
    halfDayMinimumLabel: null,
    inheritsScheduleThresholds: true,
    resolvedFullDayMinimumMinutes: 480,
    resolvedFullDayMinimumLabel: '8h 00m',
    resolvedHalfDayMinimumMinutes: 240,
    resolvedHalfDayMinimumLabel: '4h 00m',
    breaks: []
  }))
});

const assignment = (
  id: string,
  assigneeType: 'employee' | 'department' | 'office' | 'tenant',
  assigneeId: string | null,
  schedule: RawSchedule,
  effectiveTo: string | null = null
) => ({
  id,
  assigneeType,
  assigneeId,
  effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
  effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  workSchedule: schedule
});

const employee = (
  id: string,
  departmentId: string | null,
  officeId: string | null = null,
  office: string | null = null
) => ({ id, tenantId: 'tenant-a', departmentId, officeId, office });

const range = {
  monthCursorStart: new Date('2026-04-01T00:00:00.000Z'),
  monthCursorEnd: new Date('2026-04-30T00:00:00.000Z'),
  monthQueryStart: new Date('2026-04-01T00:00:00.000Z'),
  monthQueryEnd: new Date('2026-04-30T00:00:00.000Z')
};

const empSchedule = { id: 'S_emp', startTime: '07:00' };
const deptSchedule = { id: 'S_dept', startTime: '08:00' };
const expiredSchedule = { id: 'S_expired', startTime: '08:30' };
const officeSchedule = { id: 'S_office', startTime: '10:00' };
const tenantSchedule = { id: 'S_tenant', startTime: '11:00' };
const defaultSchedule = {
  id: 'S_default',
  startTime: '12:00',
  effectiveFrom: new Date('2026-01-01T00:00:00.000Z')
};

describe('batched month schedule resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.formatWorkSchedule.mockImplementation(formatFake);
    mocks.scheduleFindFirst.mockResolvedValue(defaultSchedule);
    mocks.officeFindMany.mockResolvedValue([{ id: 'office-1', name: 'Head Office' }]);
    mocks.officeFindFirst.mockResolvedValue({ id: 'office-1', name: 'Head Office' });
    mocks.assignmentFindMany.mockResolvedValue([
      assignment('a1', 'employee', 'e1', empSchedule),
      assignment('a2', 'department', 'dept-1', deptSchedule),
      assignment('a3', 'department', 'dept-2', expiredSchedule, '2026-03-31T00:00:00.000Z'),
      assignment('a4', 'office', 'office-1', officeSchedule),
      assignment('a5', 'tenant', null, tenantSchedule),
      assignment('a6', 'department', 'dept-9', deptSchedule)
    ]);
  });

  it('resolves each employee by precedence from one shared set of queries', async () => {
    const employees = [
      employee('e1', 'dept-1', 'office-1'), // employee override beats department and office
      employee('e2', 'dept-2'), // department assignment expired, falls to tenant assignment
      employee('e3', null), // no department or office, tenant assignment
      employee('e4', null, null, 'head office'), // office resolved by name, case-insensitive
      employee('e5', 'dept-1') // department assignment
    ];

    const outcomes = await resolveMonthScheduleContextMapsBatch(
      'tenant-a',
      employees.map((current) => ({ employee: current, ...range }))
    );

    const sourceAndStart = outcomes.map((outcome) => {
      expect(outcome.ok).toBe(true);
      if (!outcome.ok) throw outcome.error;
      const context = outcome.contexts.get('2026-04-15');
      return [context?.resolution.source, context?.scheduleDay.startTime];
    });

    expect(sourceAndStart).toEqual([
      ['employee', '07:00'],
      ['tenant', '11:00'],
      ['tenant', '11:00'],
      ['office', '10:00'],
      ['department', '08:00']
    ]);
    outcomes.forEach((outcome) => {
      if (outcome.ok) {
        expect(outcome.contexts.size).toBe(30);
      }
    });
  });

  it('uses a constant number of queries regardless of employee count', async () => {
    const employees = Array.from({ length: 200 }, (_, index) =>
      employee(`emp-${String(index)}`, index % 2 ? 'dept-1' : 'dept-2', null, index % 3 ? 'Head Office' : null)
    );

    await resolveMonthScheduleContextMapsBatch(
      'tenant-a',
      employees.map((current) => ({ employee: current, ...range }))
    );

    expect(mocks.assignmentFindMany).toHaveBeenCalledTimes(1);
    expect(mocks.scheduleFindFirst).toHaveBeenCalledTimes(1);
    expect(mocks.officeFindMany).toHaveBeenCalledTimes(1);
    expect(mocks.officeFindFirst).not.toHaveBeenCalled();

    const where = mocks.assignmentFindMany.mock.calls[0][0].where as {
      AND: Array<{ OR?: Array<Record<string, unknown>> }>;
    };
    expect(where.AND[0].OR).toContainEqual({
      assigneeType: 'employee',
      assigneeId: { in: employees.map((current) => current.id) }
    });
    expect(where.AND[0].OR).toContainEqual({ assigneeType: 'office' });
  });

  it('formats each distinct schedule only once', async () => {
    await resolveMonthScheduleContextMapsBatch('tenant-a', [
      { employee: employee('e1', 'dept-1'), ...range },
      { employee: employee('e5', 'dept-1'), ...range },
      { employee: employee('e3', null), ...range }
    ]);

    // Six assignment rows share five schedule ids (a2 and a6 share S_dept), plus the default.
    expect(mocks.formatWorkSchedule).toHaveBeenCalledTimes(6);
  });

  it('reports an employee without any schedule instead of failing the others', async () => {
    mocks.scheduleFindFirst.mockResolvedValue(null);
    mocks.assignmentFindMany.mockResolvedValue([
      assignment('a1', 'employee', 'has-schedule', empSchedule)
    ]);

    const outcomes = await resolveMonthScheduleContextMapsBatch('tenant-a', [
      { employee: employee('has-schedule', null), ...range },
      { employee: employee('no-schedule', null), ...range }
    ]);

    expect(outcomes[0].ok).toBe(true);
    expect(outcomes[1].ok).toBe(false);
    if (!outcomes[1].ok) {
      expect(outcomes[1].error.message).toBe(
        'No resolved work schedule is available for this employee and date'
      );
    }
  });

  it('keeps the single-employee function throwing for a missing schedule', async () => {
    mocks.scheduleFindFirst.mockResolvedValue(null);
    mocks.assignmentFindMany.mockResolvedValue([]);

    await expect(
      resolveMonthScheduleContextMap(
        employee('no-schedule', null),
        range.monthCursorStart,
        range.monthCursorEnd,
        range.monthQueryStart,
        range.monthQueryEnd
      )
    ).rejects.toThrow('No resolved work schedule is available for this employee and date');
  });

  it('keeps the single-employee function on the cached office lookup', async () => {
    const contexts = await resolveMonthScheduleContextMap(
      employee('e4', null, 'office-1'),
      range.monthCursorStart,
      range.monthCursorEnd,
      range.monthQueryStart,
      range.monthQueryEnd
    );

    expect(contexts.get('2026-04-15')?.resolution.source).toBe('office');
    expect(mocks.officeFindFirst).toHaveBeenCalledTimes(1);
    expect(mocks.officeFindMany).not.toHaveBeenCalled();
  });

  it('resolves each request over its own date range', async () => {
    const outcomes = await resolveMonthScheduleContextMapsBatch('tenant-a', [
      { employee: employee('e1', null), ...range },
      {
        employee: employee('e1', null),
        monthCursorStart: new Date('2026-03-30T00:00:00.000Z'),
        monthCursorEnd: new Date('2026-04-02T00:00:00.000Z'),
        monthQueryStart: new Date('2026-03-30T00:00:00.000Z'),
        monthQueryEnd: new Date('2026-04-02T00:00:00.000Z')
      }
    ]);

    expect(outcomes[0].ok && outcomes[0].contexts.size).toBe(30);
    expect(outcomes[1].ok && Array.from(outcomes[1].contexts.keys())).toEqual([
      '2026-03-30',
      '2026-03-31',
      '2026-04-01',
      '2026-04-02'
    ]);
  });
});
