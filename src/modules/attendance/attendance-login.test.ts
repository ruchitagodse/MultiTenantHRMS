import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  employee: vi.fn(),
  staleDays: vi.fn(),
  defaultSchedule: vi.fn(),
  upsertDay: vi.fn(),
  findDay: vi.fn(),
  createSession: vi.fn(),
  lock: vi.fn(),
  audit: vi.fn(),
  holiday: vi.fn(),
  formatSchedule: vi.fn(),
  scheduleDay: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: {
    employee: { findFirst: mocks.employee },
    attendanceDay: { findMany: mocks.staleDays },
    workSchedule: { findFirst: mocks.defaultSchedule },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work({
      attendanceDay: { upsert: mocks.upsertDay, findFirst: mocks.findDay },
      attendanceSession: { create: mocks.createSession },
      $queryRaw: mocks.lock
    })
  }
}));
vi.mock('@/shared/audit/audit-writer', () => ({ writeAuditEvent: mocks.audit }));
vi.mock('@/modules/holidays', () => ({ resolveHolidayForDepartment: mocks.holiday }));
vi.mock('@/modules/work-schedules', () => ({
  formatWorkSchedule: mocks.formatSchedule,
  resolveWorkScheduleForEmployee: vi.fn()
}));
vi.mock('@/modules/work-schedule-resolution/schedule-resolution.service', async (importOriginal) => ({
  ...await importOriginal<object>(),
  buildScheduleResolutionLayers: () => [],
  getScheduleDaySnapshot: mocks.scheduleDay
}));

import { markAttendanceLogin } from './attendance.service';

const session = {
  scope: 'tenant' as const,
  role: 'employee' as const,
  tenantId: 'tenant-1', membershipId: 'membership-1', userId: 'user-1',
  email: 'employee@example.com', displayName: 'Employee', tenantStatus: 'active' as const,
  onboardingCompleted: true, onboardingState: 'active' as const, onboardingAccessAllowed: true
};
const schedule = {
  id: 'schedule-1', name: 'Office', timezone: 'Asia/Kolkata',
  scheduleType: 'clock_based', lateMarkEnabled: true, lateMarkGraceMinutes: 15
};
const scheduleDay = {
  enabled: true, startTime: '09:00', endTime: '18:00', breaks: [],
  resolvedFullDayMinimumMinutes: 420, resolvedHalfDayMinimumMinutes: 240
};
const day = {
  id: 'day-1', businessDateKey: '2026-12-04', timezone: 'Asia/Kolkata',
  businessDate: new Date('2026-12-04T00:00:00Z'), sessions: []
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-04T09:16:00+05:30'));
  mocks.employee.mockResolvedValue({
    id: 'employee-1', tenantId: 'tenant-1', workMode: 'wfo', employmentStatus: 'active'
  });
  mocks.staleDays.mockResolvedValue([]);
  mocks.defaultSchedule.mockResolvedValue({ effectiveFrom: new Date('2026-01-01') });
  mocks.formatSchedule.mockReturnValue({ ...schedule });
  mocks.scheduleDay.mockReturnValue({ ...scheduleDay });
  mocks.holiday.mockResolvedValue(null);
  mocks.upsertDay.mockResolvedValue(day);
  mocks.findDay.mockResolvedValue(day);
  mocks.createSession.mockImplementation(async ({ data }) => {
    const created = { id: 'session-1', ...data, logoutAt: null, breaks: [], breakSkipLogs: [] };
    mocks.findDay.mockResolvedValue({ ...day, sessions: [created] });
    return created;
  });
});

afterEach(() => vi.useRealTimers());

describe('attendance login', () => {
  it.each([
    ['wfo', 'wfo', ['wfo']],
    ['wfh', 'wfh', ['wfh']],
    ['hybrid', 'wfh', ['wfh', 'wfo']]
  ] as const)('keeps allowed modes in action responses for %s employees', async (assignment, choice, expected) => {
    mocks.employee.mockResolvedValue({
      id: 'employee-1', tenantId: 'tenant-1', workMode: assignment, employmentStatus: 'active'
    });
    const result = await markAttendanceLogin(session, choice, 'Train delayed');
    expect(result.allowedWorkModes).toEqual(expected);
  });

  it.each([['wfo', 'wfh'], ['wfh', 'wfo']] as const)(
    'rejects a disallowed %s-to-%s selection on the server', async (assignment, choice) => {
      mocks.employee.mockResolvedValue({
        id: 'employee-1', tenantId: 'tenant-1', workMode: assignment, employmentStatus: 'active'
      });
      await expect(markAttendanceLogin(session, choice, 'Train delayed')).rejects.toMatchObject({
        errorCode: 'VALIDATION_ERROR'
      });
      expect(mocks.createSession).not.toHaveBeenCalled();
    }
  );

  it('rejects a late login without creating a session or audit event', async () => {
    await expect(markAttendanceLogin(session, 'wfo')).rejects.toMatchObject({
      errorCode: 'LATE_LOGIN_REASON_REQUIRED'
    });
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it('records the reason and submission time in the session, response and audit', async () => {
    await expect(markAttendanceLogin(session, 'wfo')).rejects.toThrow();
    vi.setSystemTime(new Date('2026-12-04T09:18:00+05:30'));
    const result = await markAttendanceLogin(session, 'wfo', '  Train delayed  ');
    expect(mocks.createSession).toHaveBeenCalledWith({ data: {
      attendanceDayId: 'day-1', loginAt: new Date('2026-12-04T09:18:00+05:30'),
      lateLoginReason: 'Train delayed'
    } });
    expect(result.sessions[0].lateLoginReason).toBe('Train delayed');
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'check_in', afterData: expect.objectContaining({ lateLoginReason: 'Train delayed' })
    }));
  });

  it.each(['on time', 'disabled policy', 'duration schedule', 'weekly off', 'holiday'])(
    'does not require a reason for %s', async (scenario) => {
      if (scenario === 'on time') vi.setSystemTime(new Date('2026-12-04T09:15:00+05:30'));
      if (scenario === 'disabled policy') mocks.formatSchedule.mockReturnValue({ ...schedule, lateMarkEnabled: false });
      if (scenario === 'duration schedule') mocks.formatSchedule.mockReturnValue({ ...schedule, scheduleType: 'duration_based' });
      if (scenario === 'weekly off') mocks.scheduleDay.mockReturnValue({ ...scheduleDay, enabled: false });
      if (scenario === 'holiday') mocks.holiday.mockResolvedValue({ id: 'holiday-1', name: 'Holiday' });
      const result = await markAttendanceLogin(session, 'wfo');
      expect(mocks.createSession).toHaveBeenCalledOnce();
      expect(result.sessions[0].lateLoginReason).toBeNull();
    }
  );

  it.each([null, new Date('2026-12-04T12:00:00+05:30')])(
    'preserves duplicate-login protection for active or completed sessions', async (logoutAt) => {
      mocks.findDay.mockResolvedValue({ ...day, sessions: [{
        id: 'existing', loginAt: new Date('2026-12-04T09:00:00+05:30'), logoutAt, breaks: []
      }] });
      await expect(markAttendanceLogin(session, 'wfo', 'Train delayed')).rejects.toMatchObject({
        errorCode: 'CONFLICT'
      });
      expect(mocks.createSession).not.toHaveBeenCalled();
    }
  );
});
