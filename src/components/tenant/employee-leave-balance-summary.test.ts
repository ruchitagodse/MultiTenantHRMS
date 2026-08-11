import { describe, expect, it } from 'vitest';
import { buildEmployeeLeaveBalanceSummaryRows } from './employee-leave-balance-summary';

describe('buildEmployeeLeaveBalanceSummaryRows', () => {
  it('keeps released and loss of pay informational instead of including them in credits or debits', () => {
    const rows = buildEmployeeLeaveBalanceSummaryRows({
      balance: {
        openingBalance: 2,
        carryForward: 0,
        accrued: 7,
        released: 2,
        correction: 0,
        availablePaid: 1,
        pendingReserved: 0,
        approvedConsumed: 8.5,
        loPDays: 8
      },
      bucketBalances: [
        {
          bucketId: 'pl',
          bucketCode: 'PL-BUCKET',
          bucketName: 'Privilege Leave',
          openingBalance: 2,
          carryForward: 0,
          accrued: 3,
          released: 1,
          correction: 0,
          availablePaid: 0,
          pendingReserved: 0,
          approvedConsumed: 5,
          loPDays: 5
        },
        {
          bucketId: 'clsl',
          bucketCode: 'CL/SL-BUCKET',
          bucketName: 'CL/SL',
          openingBalance: 0,
          carryForward: 0,
          accrued: 4,
          released: 1,
          correction: 0,
          availablePaid: 1,
          pendingReserved: 0,
          approvedConsumed: 3.5,
          loPDays: 3
        }
      ]
    });

    expect(rows[0]).toMatchObject({
      id: 'pl',
      totalCredit: 5,
      consumed: 5,
      loPDays: 5,
      totalDebit: 5,
      availablePaid: 0
    });
    expect(rows[1]).toMatchObject({
      id: 'clsl',
      totalCredit: 4,
      consumed: 3.5,
      loPDays: 3,
      totalDebit: 3.5,
      availablePaid: 1
    });
    expect(rows[2]).toMatchObject({
      id: 'total',
      totalCredit: 9,
      consumed: 8.5,
      loPDays: 8,
      totalDebit: 8.5,
      availablePaid: 1,
      isTotal: true
    });
  });
});
