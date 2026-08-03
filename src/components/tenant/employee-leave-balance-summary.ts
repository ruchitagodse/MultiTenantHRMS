export type LeaveBalanceSummaryInput = {
  openingBalance: number;
  carryForward: number;
  accrued: number;
  released: number;
  correction: number;
  availablePaid: number;
  pendingReserved: number;
  approvedConsumed: number;
  loPDays: number;
};

export type LeaveBucketBalanceSummaryInput = LeaveBalanceSummaryInput & {
  bucketId: string;
  bucketCode: string;
  bucketName: string;
};

export type EmployeeLeaveBalanceSummaryRowsInput = {
  balance: LeaveBalanceSummaryInput;
  bucketBalances: LeaveBucketBalanceSummaryInput[];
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

const buildSummaryRow = (
  id: string,
  label: string,
  balance: LeaveBalanceSummaryInput,
  isTotal: boolean
): EmployeeLeaveBalanceSummaryRow => {
  const startingAndAdjustments = balance.openingBalance + balance.correction;
  const totalCredit =
    balance.openingBalance +
    balance.correction +
    balance.carryForward +
    balance.accrued +
    balance.released;

  return {
    id,
    label,
    openingBalance: startingAndAdjustments,
    carryForward: balance.carryForward,
    accrued: balance.accrued,
    released: balance.released,
    totalCredit,
    reserved: balance.pendingReserved,
    consumed: balance.approvedConsumed,
    loPDays: balance.loPDays,
    totalDebit: balance.pendingReserved + balance.approvedConsumed,
    availablePaid: balance.availablePaid,
    isTotal
  };
};

export const buildEmployeeLeaveBalanceSummaryRows = (
  data: EmployeeLeaveBalanceSummaryRowsInput
) => [
  ...data.bucketBalances.map((bucket) =>
    buildSummaryRow(bucket.bucketId, bucket.bucketCode || bucket.bucketName, bucket, false)
  ),
  buildSummaryRow('total', 'Total', data.balance, true)
];
