import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  employees: vi.fn(),
  requests: vi.fn(),
  snapshots: vi.fn(),
  ledger: vi.fn(),
  distribute: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: {
    employee: { findMany: mocks.employees },
    leaveRequest: { findMany: mocks.requests },
    leaveBalanceSnapshot: { findMany: mocks.snapshots },
    leaveBalanceLedger: { findMany: mocks.ledger }
  }
}));

vi.mock('@/modules/leave-distribution/approved-leave-date-distribution.service', () => ({
  resolveApprovedLeaveDateDistribution: mocks.distribute
}));

import { getTenantAnnualLeaveReport } from './leave-report.service';

const employee = {
  id: 'employee-a', tenantId: 'tenant-a', displayName: 'Asha Kumar', email: 'asha@example.test',
  employeeCode: 'EMP-1', joinDate: null, employmentStatus: 'active', departmentId: 'department-a',
  officeId: null, office: null, department: { name: 'Engineering' }
};

const request = (id: string, leaveType: string) => ({
  id, tenantId: 'tenant-a', employeeId: 'employee-a', leaveType,
  startDate: new Date('2026-04-30T12:00:00.000Z'),
  endDate: new Date('2026-05-01T12:00:00.000Z'),
  halfDayPlacement: 'none', status: 'approved'
});

describe('getTenantAnnualLeaveReport', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.employees.mockResolvedValue([employee]);
    mocks.snapshots.mockResolvedValue([]);
    mocks.ledger.mockResolvedValue([]);
  });

  it('aggregates reconstructed CL, SL, PL, and LOP by their actual calendar dates', async () => {
    mocks.requests.mockResolvedValue([request('casual', 'Casual Leave'), request('sick', 'SL')]);
    mocks.distribute.mockImplementation(async ({ leaveRequest }: { leaveRequest: { id: string } }) =>
      leaveRequest.id === 'casual'
        ? {
            status: 'reconstructed',
            dates: [
              { dateKey: '2026-04-30', leaveType: 'Casual Leave', paidFraction: 0.5, lopFraction: 0 },
              { dateKey: '2026-05-01', leaveType: 'Casual Leave', paidFraction: 0.5, lopFraction: 0.5 }
            ]
          }
        : {
            status: 'reconstructed',
            dates: [{ dateKey: '2026-05-01', leaveType: 'SL', paidFraction: 1, lopFraction: 0 }]
          }
    );

    const [report] = await getTenantAnnualLeaveReport('tenant-a', 2026);

    expect(report.months[3]).toMatchObject({
      paidDays: 0.5, lopDays: 0, totalDays: 0.5, clDays: 0.5, slDays: 0, plDays: 0,
      breakdownStatus: 'reconstructed'
    });
    expect(report.months[4]).toMatchObject({
      paidDays: 1.5, lopDays: 0.5, totalDays: 2, clDays: 0.5, slDays: 1, plDays: 0,
      breakdownStatus: 'reconstructed'
    });
    expect(mocks.distribute).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 'tenant-a', employee, range: {
        startDate: new Date('2026-01-01T12:00:00.000Z'),
        endDate: new Date('2026-12-31T12:00:00.000Z')
      }
    }));
  });

  it('marks historical months unavailable instead of assigning an aggregate to a start month', async () => {
    mocks.requests.mockResolvedValue([request('unavailable', 'PL')]);
    mocks.distribute.mockResolvedValue({
      status: 'unavailable',
      reason: 'Historical work schedule data is unavailable for this leave request.',
      dates: []
    });

    const [report] = await getTenantAnnualLeaveReport('tenant-a', 2026);

    expect(report.months[3]).toMatchObject({
      totalDays: 0,
      breakdownStatus: 'unavailable',
      breakdownReason: 'Historical work schedule data is unavailable for this leave request.'
    });
    expect(report.months[4].breakdownStatus).toBe('unavailable');
    expect(report.hasUnsplitHistoricalAllocation).toBe(true);
  });

  it('preserves server-side employee filters without calling the helper for another tenant', async () => {
    mocks.employees.mockResolvedValue([
      employee,
      { ...employee, id: 'employee-b', tenantId: 'tenant-b', displayName: 'Other Tenant' }
    ]);
    mocks.requests.mockResolvedValue([]);

    const report = await getTenantAnnualLeaveReport('tenant-a', 2026, {
      search: 'asha', department: 'Engineering', employmentStatus: 'active'
    });

    expect(report).toHaveLength(1);
    expect(report[0].id).toBe('employee-a');
    expect(mocks.distribute).not.toHaveBeenCalled();
    expect(mocks.employees).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 'tenant-a' })
    }));
  });
});
