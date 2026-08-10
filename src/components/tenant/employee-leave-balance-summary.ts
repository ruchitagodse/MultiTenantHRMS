type LeaveBucketBalance = {
  bucketId: string;
  bucketCode: string;
  bucketName: string;
  openingBalance: number;
  carryForward: number;
  accrued: number;
  released: number;
  correction: number;
  reserved: number;
  consumed: number;
  loPDays: number;
  availablePaid: number;
};

type LeaveBalanceSource = {
  bucketBalances: LeaveBucketBalance[];
};

export type EmployeeLeaveBalanceSummaryRow = {
  id: string;
  label: string;
  openingBalance: number;
  carryForward: number;
  accrued: number;
  released: number;
  totalCredit: number;
  reserved: number;
  consumed: number;
  loPDays: number;
  totalDebit: number;
  availablePaid: number;
  isTotal: boolean;
};

const toSummaryRow = (bucket: LeaveBucketBalance): EmployeeLeaveBalanceSummaryRow => {
  const openingBalance = bucket.openingBalance + bucket.correction;
  const totalCredit = openingBalance + bucket.carryForward + bucket.accrued + bucket.released;
  const totalDebit = bucket.reserved + bucket.consumed;

  return {
    id: bucket.bucketId,
    label: bucket.bucketCode || bucket.bucketName,
    openingBalance,
    carryForward: bucket.carryForward,
    accrued: bucket.accrued,
    released: bucket.released,
    totalCredit,
    reserved: bucket.reserved,
    consumed: bucket.consumed,
    loPDays: bucket.loPDays,
    totalDebit,
    availablePaid: bucket.availablePaid,
    isTotal: false
  };
};

export const buildEmployeeLeaveBalanceSummaryRows = (data: LeaveBalanceSource) => {
  const rows = data.bucketBalances.map(toSummaryRow);

  if (rows.length < 2) {
    return rows;
  }

  const total = rows.reduce<EmployeeLeaveBalanceSummaryRow>(
    (sum, row) => ({
      ...sum,
      openingBalance: sum.openingBalance + row.openingBalance,
      carryForward: sum.carryForward + row.carryForward,
      accrued: sum.accrued + row.accrued,
      released: sum.released + row.released,
      totalCredit: sum.totalCredit + row.totalCredit,
      reserved: sum.reserved + row.reserved,
      consumed: sum.consumed + row.consumed,
      loPDays: sum.loPDays + row.loPDays,
      totalDebit: sum.totalDebit + row.totalDebit,
      availablePaid: sum.availablePaid + row.availablePaid
    }),
    {
      id: 'total',
      label: 'Total',
      openingBalance: 0,
      carryForward: 0,
      accrued: 0,
      released: 0,
      totalCredit: 0,
      reserved: 0,
      consumed: 0,
      loPDays: 0,
      totalDebit: 0,
      availablePaid: 0,
      isTotal: true
    }
  );

  return [...rows, total];
};
