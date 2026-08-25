import { describe, expect, it } from 'vitest';
import {
  LeaveAccountingEntryType,
  LeaveRequestAllocationStatus,
  type Prisma
} from '@prisma/client';
import {
  buildLeaveAccountingPlan,
  releaseLeaveRequestAccounting
} from './leave-balance.service';

const defaultPolicyYear = {
  accrualYearStartMonth: 1,
  accrualYearStartDay: 1
} as const;

const day = (dateKey: string, weight = 1) => ({
  dateKey,
  leaveYear: Number(dateKey.slice(0, 4)),
  counted: true,
  weight
});

describe('leave-balance accounting plan', () => {
  it('splits paid leave and loss of pay when balance is insufficient', () => {
    const plan = buildLeaveAccountingPlan(
      [day('2026-06-01'), day('2026-06-02'), day('2026-06-03'), day('2026-06-04'), day('2026-06-05')],
      2,
      true,
      defaultPolicyYear
    );

    expect(plan.totalDays).toBe(5);
    expect(plan.totalPaidDays).toBe(2);
    expect(plan.totalLopDays).toBe(3);
    expect(plan.segments).toEqual([
      expect.objectContaining({
        leaveYear: 2026,
        totalDays: 5,
        paidDays: 2,
        lopDays: 3
      })
    ]);
  });

  it('allocates paid leave across yearly segments in chronological order', () => {
    const plan = buildLeaveAccountingPlan(
      [day('2026-12-31'), day('2027-01-01')],
      1,
      true,
      defaultPolicyYear
    );

    expect(plan.totalDays).toBe(2);
    expect(plan.totalPaidDays).toBe(1);
    expect(plan.totalLopDays).toBe(1);
    expect(plan.segments).toEqual([
      expect.objectContaining({
        leaveYear: 2026,
        totalDays: 1,
        paidDays: 1,
        lopDays: 0
      }),
      expect.objectContaining({
        leaveYear: 2027,
        totalDays: 1,
        paidDays: 0,
        lopDays: 1
      })
    ]);
  });

  it('rejects leave when loss of pay is disabled and balance is insufficient', () => {
    expect(() => {
      buildLeaveAccountingPlan([day('2026-06-01'), day('2026-06-02')], 1, false, defaultPolicyYear);
    }).toThrow(/Loss of Pay fallback is disabled/);
  });

  it('supports half-day leave weights in accounting plans', () => {
    const plan = buildLeaveAccountingPlan(
      [day('2026-06-01', 0.5), day('2026-06-02'), day('2026-06-03')],
      1,
      true,
      defaultPolicyYear
    );

    expect(plan.totalDays).toBe(2.5);
    expect(plan.totalPaidDays).toBe(1);
    expect(plan.totalLopDays).toBe(1.5);
    expect(plan.segments).toEqual([
      expect.objectContaining({
        leaveYear: 2026,
        totalDays: 2.5,
        paidDays: 1,
        lopDays: 1.5
      })
    ]);
  });
});

describe('releaseLeaveRequestAccounting', () => {
  it('creates only one release ledger entry when two releases race', async () => {
    const allocation: {
      id: string;
      tenantId: string;
      employeeId: string;
      requestId: string;
      bucketId: string;
      leaveYear: number;
      startDate: Date;
      endDate: Date;
      totalDays: number;
      paidDays: number;
      lopDays: number;
      status: LeaveRequestAllocationStatus;
      createdAt: Date;
      updatedAt: Date;
    } = {
      id: 'allocation-1',
      tenantId: 'tenant-1',
      employeeId: 'employee-1',
      requestId: 'request-1',
      bucketId: 'bucket-1',
      leaveYear: 2026,
      startDate: new Date('2026-08-08T00:00:00.000Z'),
      endDate: new Date('2026-08-08T00:00:00.000Z'),
      totalDays: 1,
      paidDays: 1,
      lopDays: 0,
      status: LeaveRequestAllocationStatus.consumed,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    const ledgerEntries: Array<{ entryType: LeaveAccountingEntryType }> = [];
    const tx = {
      leaveRequestAllocation: {
        findMany: async () => [allocation],
        updateMany: async () => {
          if (allocation.status === LeaveRequestAllocationStatus.released) {
            return { count: 0 };
          }

          allocation.status = LeaveRequestAllocationStatus.released;
          return { count: 1 };
        }
      },
      leaveBalanceLedger: {
        create: async ({ data }: { data: { entryType: LeaveAccountingEntryType } }) => {
          ledgerEntries.push(data);
          return data;
        }
      }
    } as unknown as Prisma.TransactionClient;

    await Promise.all([
      releaseLeaveRequestAccounting(tx, {
        tenantId: 'tenant-1',
        employeeId: 'employee-1',
        requestId: 'request-1',
        source: 'cancelled'
      }),
      releaseLeaveRequestAccounting(tx, {
        tenantId: 'tenant-1',
        employeeId: 'employee-1',
        requestId: 'request-1',
        source: 'cancelled'
      })
    ]);

    expect(allocation.status).toBe(LeaveRequestAllocationStatus.released);
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0]?.entryType).toBe(LeaveAccountingEntryType.release);
  });
});

