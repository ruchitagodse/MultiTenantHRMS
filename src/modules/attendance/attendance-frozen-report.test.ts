import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/shared/db/prisma';
import { getTenantMonthlyAttendanceReportData } from './attendance.service';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { createEmptyAttendanceReportCell } from './attendance-accounting';

vi.mock('@/shared/db/prisma', () => ({ prisma: {
  tenantSettings: { findUnique: vi.fn() }, payrollPeriod: { findFirst: vi.fn() },
  payrollInput: { findMany: vi.fn() }, employee: { findMany: vi.fn() }
} }));

describe('frozen attendance report checkpoints', () => {
  beforeEach(() => vi.resetAllMocks());

  it('uses saved totals and employee membership without reading current attendance', async () => {
    vi.mocked(prisma.tenantSettings.findUnique).mockResolvedValue({ defaultTimezone: 'Asia/Calcutta' } as never);
    vi.mocked(prisma.payrollPeriod.findFirst).mockResolvedValue({
      id: 'period', status: 'finalized', attendanceFrozenAt: new Date('2026-10-01')
    } as never);
    vi.mocked(prisma.payrollInput.findMany).mockResolvedValue([{
      id: 'input', notes: JSON.stringify({ employeeId: 'former-employee', employeeName: 'Former employee',
        employeeCode: 'EMP1', monthDays: 30, workingDays: 21, offDays: 8, payableDays: 11.5,
        lopDays: 9.5, halfDayDays: 1.5, halfDayCount: 3, lateMarkHalfDayLopDays: 0,
        paidLeaveDays: 0, presentDays: 10, absentDays: 9.5, holidayDays: 1, lateMarkCount: 8, notes: '' }),
      employee: { department: { name: 'PMC' } }
    }] as never);
    const report = await getTenantMonthlyAttendanceReportData({ tenantId: 'tenant', scope: 'tenant' } as TenantScopedSession,
      { month: '2026-09' });
    expect(prisma.employee.findMany).not.toHaveBeenCalled();
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].summary).toMatchObject({ presentAdjustedLeaves: 11.5, lop: 9.5, absent: 9.5, halfDay: 3 });
    expect(report.payrollFreeze?.rows[0].summary.payableDays).toBe(report.rows[0].summary.presentAdjustedLeaves);
    expect(report.dailyDetailsAvailable).toBe(false);
    expect(report.rows[0].cells.every(cell => cell.code === '')).toBe(true);
  });

  it('keeps saved daily attendance and totals together after a checkpoint is frozen', async () => {
    vi.mocked(prisma.tenantSettings.findUnique).mockResolvedValue({ defaultTimezone: 'Asia/Calcutta' } as never);
    vi.mocked(prisma.payrollPeriod.findFirst).mockResolvedValue({
      id: 'period', status: 'attendance_frozen', attendanceFrozenAt: new Date('2026-10-01')
    } as never);
    const savedCell = { ...createEmptyAttendanceReportCell('2026-09-04'), code: 'HD',
      isBeforeJoinDate: false, isScheduledWorkingDay: true, totalWorkedMinutes: 240 };
    vi.mocked(prisma.payrollInput.findMany).mockResolvedValue([{
      id: 'input', notes: JSON.stringify({ employeeId: 'employee', employeeName: 'Employee',
        employeeCode: 'EMP1', monthDays: 30, workingDays: 21, offDays: 8, payableDays: 20.5,
        lopDays: 0.5, halfDayDays: 0.5, halfDayCount: 1, lateMarkHalfDayLopDays: 0,
        paidLeaveDays: 0, presentDays: 20, absentDays: 0, holidayDays: 1, lateMarkCount: 0, notes: '',
        reportSnapshot: { cells: [savedCell], summary: { wfhWorkdays: 1, wfoWorkdays: 20 } } }),
      employee: { department: { name: 'PMC' } }
    }] as never);
    const report = await getTenantMonthlyAttendanceReportData({ tenantId: 'tenant', scope: 'tenant' } as TenantScopedSession,
      { month: '2026-09' });
    expect(prisma.employee.findMany).not.toHaveBeenCalled();
    expect(report.dailyDetailsAvailable).toBe(true);
    expect(report.rows[0].cells).toEqual([savedCell]);
    expect(report.rows[0].summary).toMatchObject({ presentAdjustedLeaves: 20.5, lop: 0.5, halfDay: 1, wfhWorkdays: 1 });
  });
});
