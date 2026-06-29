import { LeaveAccountingEntryType, LeaveRequestAllocationStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError, ValidationError } from '@/shared/errors';

export type LeaveBalancePolicy = {
  accrualSlabs: Array<{
    startDay: number;
    endDay: number | null;
    accrualAmount: number;
    sortOrder: number;
    isActive: boolean;
  }>;
  paidLeavesPerMonth: number;
  accrualEnabled: boolean;
  accrualStartsAfterProbation: boolean;
  accrualYearStartMonth: number;
  accrualYearStartDay: number;
  carryForwardEnabled: boolean;
  carryForwardLimit: number | null;
  yearlyBalanceCap: number | null;
  probationLeaveAllowed: boolean;
  paidLeaveDuringProbation: boolean;
  minimumServiceDaysBeforeLeave: number;
  allowLossOfPay: boolean;
  warnWhenLopApplies: boolean;
  blockRequestWhenBalanceZero: boolean;
};

export type LeaveBalanceSummary = {
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  openingBalance: number;
  carryForward: number;
  accrued: number;
  reserved: number;
  consumed: number;
  released: number;
  correction: number;
  availablePaid: number;
  pendingReserved: number;
  approvedConsumed: number;
  loPDays: number;
  calculatedAt: string;
};

export type LeaveAccountingDay = {
  dateKey: string;
  leaveYear: number;
  counted: boolean;
  weight: number;
};

export type LeaveDayFractionPlacement = 'none' | 'start' | 'end';

export type LeaveAccountingSegment = {
  leaveYear: number;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  paidDays: number;
  lopDays: number;
};

export type LeaveLedgerEntry = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  entryType: LeaveAccountingEntryType;
  amount: number;
  paidDays: number;
  lopDays: number;
  requestId: string | null;
  requestLeaveType: string | null;
  requestStartDate: string | null;
  requestEndDate: string | null;
  requestHalfDayPlacement: LeaveDayFractionPlacement | null;
  reason: string | null;
  createdAt: string;
};

export type LeaveAccrualRunEntry = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  accrualMonthKey: string;
  amount: number;
  status: string;
  createdAt: string;
};

export type LeaveLedgerView = {
  snapshot: LeaveBalanceSummary;
  ledgerEntries: LeaveLedgerEntry[];
  accrualRuns: LeaveAccrualRunEntry[];
};

export type SetEmployeeOpeningBalanceInput = {
  tenantId: string;
  employeeId: string;
  openingBalance: number;
  reason?: string | null;
  asOfDate?: Date;
  leaveYear?: number;
};

type YearBalanceContext = {
  tenantId: string;
  employeeId: string;
  year: number;
};

const toNumber = (value: { toNumber(): number } | number | null | undefined) => {
  if (value === null || value === undefined) {
    return 0;
  }

  if (typeof value === 'number') {
    return value;
  }

  return value.toNumber();
};

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const parseDateKey = (key: string) => new Date(`${key.slice(0, 10)}T00:00:00.000Z`);

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const addMonths = (date: Date, months: number) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));

const getMonthStart = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

const getMonthKey = (date: Date) =>
  `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

const getYear = (date: Date) => date.getUTCFullYear();

export const getPolicyLeaveYear = (
  date: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  const currentYearStart = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      policy.accrualYearStartMonth - 1,
      policy.accrualYearStartDay
    )
  );

  return date >= currentYearStart ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
};

export const getPolicyYearStart = (
  year: number,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) =>
  new Date(Date.UTC(year, policy.accrualYearStartMonth - 1, policy.accrualYearStartDay));

const getPolicyYearEnd = (
  year: number,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => new Date(getPolicyYearStart(year + 1, policy).getTime() - 1);

const buildDateKeysBetween = (
  startDate: Date,
  endDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>,
  fractionPlacement: LeaveDayFractionPlacement = 'none'
) => {
  const keys: LeaveAccountingDay[] = [];
  let cursor = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  const endKey = toDateKey(endDate);

  while (toDateKey(cursor) <= endKey) {
    keys.push({
      dateKey: toDateKey(cursor),
      leaveYear: getPolicyLeaveYear(cursor, policy),
      counted: true,
      weight: 1
    });
    cursor = addDays(cursor, 1);
  }

  if (fractionPlacement !== 'none' && keys.length > 0) {
    if (keys.length === 1 || fractionPlacement === 'start') {
      keys[0].weight = 0.5;
    } else {
      keys[keys.length - 1].weight = 0.5;
    }
  }

  return keys;
};

const groupDaysByYear = (
  days: LeaveAccountingDay[],
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  const orderedYears = Array.from(
    new Set(days.map((day) => day.leaveYear))
  ).sort((left, right) => left - right);

  return orderedYears.map((year) => {
    const yearDays = days.filter((day) => day.leaveYear === year && day.counted);
    return {
      leaveYear: year,
      totalDays: yearDays.reduce((total, day) => total + day.weight, 0),
      startDate: yearDays[0] ? parseDateKey(yearDays[0].dateKey) : getPolicyYearStart(year, policy),
      endDate: yearDays[yearDays.length - 1]
        ? parseDateKey(yearDays[yearDays.length - 1].dateKey)
        : getPolicyYearEnd(year, policy)
    };
  });
};

const aggregateDecimal = <T,>(
  rows: T[],
  pick: (row: T) => { toNumber(): number } | number | null | undefined
) => rows.reduce((total, row) => total + toNumber(pick(row)), 0);

const getEmployeeForAccounting = async (
  db: Prisma.TransactionClient | typeof prisma,
  tenantId: string,
  employeeId: string
) => {
  const employee = await db.employee.findFirst({
    where: {
      tenantId,
      id: employeeId
    },
    select: {
      id: true,
      tenantId: true,
      joinDate: true,
      plannedConfirmationDate: true,
      actualConfirmationDate: true,
      employeeStatus: true,
      employmentStatus: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const getConfirmationAnchor = (employee: {
  actualConfirmationDate: Date | null;
}) => employee.actualConfirmationDate ?? null;

const getAccrualStartDate = (
  employee: {
    actualConfirmationDate: Date | null;
  },
  policy: LeaveBalancePolicy
) => {
  const anchor = getConfirmationAnchor(employee);

  if (!anchor) {
    return null;
  }

  if (!policy.accrualStartsAfterProbation) {
    return anchor;
  }

  const monthStart = getMonthStart(anchor);
  return anchor.getUTCDate() === 1 ? monthStart : addMonths(monthStart, 1);
};

const getActiveAccrualSlabs = (policy: LeaveBalancePolicy) =>
  [...policy.accrualSlabs]
    .filter((slab) => slab.isActive)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.startDay - right.startDay);

const getFirstEligibleMonthAccrualAmount = (
  slabs: LeaveBalancePolicy['accrualSlabs'],
  anchorDate: Date
) => {
  const dayOfMonth = anchorDate.getUTCDate();
  const matchingSlab = slabs.find(
    (slab) =>
      dayOfMonth >= slab.startDay &&
      dayOfMonth <= (slab.endDay ?? 31)
  );

  return matchingSlab?.accrualAmount ?? null;
};

const getPolicyPaidBalanceCap = (
  policy: LeaveBalancePolicy,
  currentAvailable: number
) => {
  if (policy.yearlyBalanceCap === null) {
    return null;
  }

  return Math.max(0, policy.yearlyBalanceCap - currentAvailable);
};

const ensureCarryForwardLedgerEntry = async (
  tx: Prisma.TransactionClient,
  context: YearBalanceContext,
  policy: LeaveBalancePolicy
) => {
  const existingCarryForward = await tx.leaveBalanceLedger.findFirst({
    where: {
      tenantId: context.tenantId,
      employeeId: context.employeeId,
      leaveYear: context.year,
      entryType: LeaveAccountingEntryType.carry_forward
    }
  });

  const previousYear = context.year - 1;
  if (previousYear < 1970) {
    return null;
  }

  const previousSnapshot = await tx.leaveBalanceSnapshot.findUnique({
    where: {
      tenantId_employeeId_leaveYear: {
        tenantId: context.tenantId,
        employeeId: context.employeeId,
        leaveYear: previousYear
      }
    }
  });

  const previousClosing = previousSnapshot
    ? toNumber(previousSnapshot.availablePaid)
    : aggregateDecimal(
        await tx.leaveBalanceLedger.findMany({
          where: {
            tenantId: context.tenantId,
            employeeId: context.employeeId,
            leaveYear: previousYear
          }
        }),
        (row) => row.amount
      );

  const carryForwardAmount = policy.carryForwardEnabled
    ? Math.max(
        0,
        policy.carryForwardLimit === null
          ? previousClosing
          : Math.min(previousClosing, policy.carryForwardLimit)
      )
    : 0;

  if (existingCarryForward) {
    const currentAmount = toNumber(existingCarryForward.amount);
    const delta = carryForwardAmount - currentAmount;

    if (Math.abs(delta) > 0.0001) {
      await tx.leaveBalanceLedger.create({
        data: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          leaveYear: context.year,
          entryType: LeaveAccountingEntryType.correction,
          amount: delta,
          paidDays: Math.abs(delta),
          lopDays: 0,
          reason: 'Carry-forward recalculation correction'
        }
      });
    }

    return existingCarryForward;
  }

  if (carryForwardAmount <= 0) {
    return null;
  }

  return tx.leaveBalanceLedger.create({
    data: {
      tenantId: context.tenantId,
      employeeId: context.employeeId,
      leaveYear: context.year,
      entryType: LeaveAccountingEntryType.carry_forward,
      amount: carryForwardAmount,
      paidDays: carryForwardAmount,
      lopDays: 0,
      reason: 'Year opening carry-forward'
    }
  });
};

const ensureMonthlyAccruals = async (
  tx: Prisma.TransactionClient,
  context: YearBalanceContext,
  employee: {
    joinDate: Date | null;
    plannedConfirmationDate: Date | null;
    actualConfirmationDate: Date | null;
  },
  policy: LeaveBalancePolicy,
  asOfDate: Date
) => {
  if (!policy.accrualEnabled) {
    return;
  }

  const accrualAnchor = getConfirmationAnchor(employee);
  if (!accrualAnchor || accrualAnchor > asOfDate) {
    return;
  }

  const yearStart = getPolicyYearStart(context.year, policy);
  const asOfMonthStart = getMonthStart(asOfDate);
  const firstEligibleMonthStart = getMonthStart(accrualAnchor);
  const activeAccrualSlabs = getActiveAccrualSlabs(policy);
  const shouldApplyFirstMonthSlab = activeAccrualSlabs.length > 0;
  let cursor: Date;

  if (firstEligibleMonthStart < yearStart) {
    cursor = yearStart;
  } else if (shouldApplyFirstMonthSlab) {
    cursor = firstEligibleMonthStart;
  } else {
    const accrualStartDate = getAccrualStartDate(employee, policy);
    if (!accrualStartDate) {
      return;
    }

    cursor =
      accrualStartDate.getUTCDate() === 1
        ? getMonthStart(accrualStartDate)
        : addMonths(getMonthStart(accrualStartDate), 1);
  }

  while (cursor <= asOfMonthStart) {
    const accrualMonthKey = getMonthKey(cursor);
    const accrualYear = getPolicyLeaveYear(cursor, policy);

    const existingRun = await tx.leaveAccrualRun.findUnique({
      where: {
        tenantId_employeeId_accrualMonthKey: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          accrualMonthKey
        }
      }
    });

    if (!existingRun) {
      const currentLedger = await tx.leaveBalanceLedger.findMany({
        where: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          leaveYear: accrualYear
        }
      });
      const currentAvailable = aggregateDecimal(currentLedger, (row) => row.amount);
      const remainingCap = getPolicyPaidBalanceCap(policy, currentAvailable);
      const isFirstEligibleMonth =
        cursor.getUTCFullYear() === firstEligibleMonthStart.getUTCFullYear() &&
        cursor.getUTCMonth() === firstEligibleMonthStart.getUTCMonth();
      const scheduledAccrualAmount =
        isFirstEligibleMonth && shouldApplyFirstMonthSlab
          ? getFirstEligibleMonthAccrualAmount(activeAccrualSlabs, accrualAnchor) ??
            policy.paidLeavesPerMonth
          : policy.paidLeavesPerMonth;
      const accrualAmount =
        remainingCap === null
          ? scheduledAccrualAmount
          : Math.min(scheduledAccrualAmount, remainingCap);

      await tx.leaveAccrualRun.create({
        data: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          leaveYear: accrualYear,
          accrualMonthKey,
          amount: accrualAmount,
          status: accrualAmount > 0 ? 'applied' : 'skipped'
        }
      });

      if (accrualAmount > 0) {
        await tx.leaveBalanceLedger.create({
          data: {
            tenantId: context.tenantId,
            employeeId: context.employeeId,
            leaveYear: accrualYear,
            entryType: LeaveAccountingEntryType.accrual,
            amount: accrualAmount,
            paidDays: accrualAmount,
            lopDays: 0,
            reason:
              isFirstEligibleMonth && shouldApplyFirstMonthSlab
                ? `First eligible month accrual for ${accrualMonthKey}`
                : `Monthly accrual for ${accrualMonthKey}`
          }
        });
      }
    }

    cursor = addMonths(cursor, 1);
  }
};

export const refreshEmployeeLeaveBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy
) => {
  const employee = await getEmployeeForAccounting(tx, tenantId, employeeId);
  const leaveYear = getPolicyLeaveYear(asOfDate, policy);

  await ensureCarryForwardLedgerEntry(
    tx,
    {
      tenantId,
      employeeId,
      year: leaveYear
    },
    policy
  );

  await ensureMonthlyAccruals(
    tx,
    {
      tenantId,
      employeeId,
      year: leaveYear
    },
    employee,
    policy,
    asOfDate
  );

  const [ledgerEntries, allocations] = await Promise.all([
    tx.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      }
    }),
    tx.leaveRequestAllocation.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      }
    })
  ]);

  const carryForward = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.carry_forward),
    (entry) => entry.amount
  );
  const openingBalance = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.opening_balance),
    (entry) => entry.amount
  );
  const accrued = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.accrual),
    (entry) => entry.amount
  );
  const released = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.release),
    (entry) => entry.amount
  );
  const correction = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.correction),
    (entry) => entry.amount
  );
  const reserved = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.reserve),
    (entry) => Math.abs(toNumber(entry.amount))
  );
  const consumed = aggregateDecimal(
    allocations.filter((allocation) => allocation.status === LeaveRequestAllocationStatus.consumed),
    (allocation) => allocation.paidDays
  );
  const pendingReserved = aggregateDecimal(
    allocations.filter((allocation) => allocation.status === LeaveRequestAllocationStatus.reserved),
    (allocation) => allocation.paidDays
  );
  const approvedConsumed = consumed;
  const loPDays = aggregateDecimal(allocations, (allocation) => allocation.lopDays);
  const availablePaid = Math.max(
    0,
    openingBalance + carryForward + accrued + released + correction - reserved
  );

  const snapshot = await tx.leaveBalanceSnapshot.upsert({
    where: {
      tenantId_employeeId_leaveYear: {
        tenantId,
        employeeId,
        leaveYear
      }
    },
    update: {
      openingBalance,
      carryForward,
      accrued,
      reserved,
      consumed,
      released,
      correction,
      availablePaid,
      calculatedAt: new Date()
    },
    create: {
      tenantId,
      employeeId,
      leaveYear,
      openingBalance,
      carryForward,
      accrued,
      reserved,
      consumed,
      released,
      correction,
      availablePaid,
      calculatedAt: new Date()
    }
  });

  return formatSnapshot(snapshot, {
    pendingReserved,
    approvedConsumed,
    loPDays
  });
};

export const setEmployeeOpeningBalance = async (
  tx: Prisma.TransactionClient,
  input: SetEmployeeOpeningBalanceInput
) => {
  const leaveYear = input.leaveYear ?? getYear(input.asOfDate ?? new Date());
  const normalizedOpeningBalance = Math.max(0, input.openingBalance);
  const existingOpeningBalance = await tx.leaveBalanceLedger.findFirst({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      leaveYear,
      entryType: LeaveAccountingEntryType.opening_balance
    }
  });

  if (!existingOpeningBalance) {
    if (normalizedOpeningBalance > 0) {
      await tx.leaveBalanceLedger.create({
        data: {
          tenantId: input.tenantId,
          employeeId: input.employeeId,
          leaveYear,
          entryType: LeaveAccountingEntryType.opening_balance,
          amount: normalizedOpeningBalance,
          paidDays: normalizedOpeningBalance,
          lopDays: 0,
          reason: input.reason ?? 'Manual opening balance import'
        }
      });
    }

    return;
  }

  const currentAmount = toNumber(existingOpeningBalance.amount);
  const delta = normalizedOpeningBalance - currentAmount;

  if (Math.abs(delta) < 0.0001) {
    return;
  }

  await tx.leaveBalanceLedger.create({
    data: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      leaveYear,
      entryType: LeaveAccountingEntryType.correction,
      amount: delta,
      paidDays: Math.abs(delta),
      lopDays: 0,
      reason: input.reason ?? 'Opening balance adjustment'
    }
  });
};

const formatSnapshot = (
  snapshot: {
    tenantId: string;
    employeeId: string;
    leaveYear: number;
    openingBalance: { toNumber(): number } | number;
    carryForward: { toNumber(): number } | number;
    accrued: { toNumber(): number } | number;
    reserved: { toNumber(): number } | number;
    consumed: { toNumber(): number } | number;
    released: { toNumber(): number } | number;
    correction: { toNumber(): number } | number;
    availablePaid: { toNumber(): number } | number;
    calculatedAt: Date;
  },
  extras: {
    pendingReserved: number;
    approvedConsumed: number;
    loPDays: number;
  }
): LeaveBalanceSummary => ({
  tenantId: snapshot.tenantId,
  employeeId: snapshot.employeeId,
  leaveYear: snapshot.leaveYear,
  openingBalance: toNumber(snapshot.openingBalance),
  carryForward: toNumber(snapshot.carryForward),
  accrued: toNumber(snapshot.accrued),
  reserved: toNumber(snapshot.reserved),
  consumed: toNumber(snapshot.consumed),
  released: toNumber(snapshot.released),
  correction: toNumber(snapshot.correction),
  availablePaid: toNumber(snapshot.availablePaid),
  pendingReserved: extras.pendingReserved,
  approvedConsumed: extras.approvedConsumed,
  loPDays: extras.loPDays,
  calculatedAt: snapshot.calculatedAt.toISOString()
});

export const getEmployeeLeaveBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy
) => refreshEmployeeLeaveBalanceSnapshot(tx, tenantId, employeeId, asOfDate, policy);

export const getStoredEmployeeLeaveBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  const leaveYear = getPolicyLeaveYear(asOfDate, policy);
  const [snapshot, ledgerEntries, allocations] = await Promise.all([
    tx.leaveBalanceSnapshot.findUnique({
      where: {
        tenantId_employeeId_leaveYear: {
          tenantId,
          employeeId,
          leaveYear
        }
      }
    }),
    tx.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      }
    }),
    tx.leaveRequestAllocation.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      }
    })
  ]);

  const pendingReserved = aggregateDecimal(
    allocations.filter((allocation) => allocation.status === LeaveRequestAllocationStatus.reserved),
    (allocation) => allocation.paidDays
  );
  const approvedConsumed = aggregateDecimal(
    allocations.filter((allocation) => allocation.status === LeaveRequestAllocationStatus.consumed),
    (allocation) => allocation.paidDays
  );
  const loPDays = aggregateDecimal(allocations, (allocation) => allocation.lopDays);

  if (snapshot) {
    return formatSnapshot(snapshot, {
      pendingReserved,
      approvedConsumed,
      loPDays
    });
  }

  const openingBalance = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.opening_balance),
    (entry) => entry.amount
  );
  const carryForward = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.carry_forward),
    (entry) => entry.amount
  );
  const accrued = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.accrual),
    (entry) => entry.amount
  );
  const reserved = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.reserve),
    (entry) => Math.abs(toNumber(entry.amount))
  );
  const consumed = approvedConsumed;
  const released = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.release),
    (entry) => entry.amount
  );
  const correction = aggregateDecimal(
    ledgerEntries.filter((entry) => entry.entryType === LeaveAccountingEntryType.correction),
    (entry) => entry.amount
  );
  const availablePaid = Math.max(
    0,
    openingBalance + carryForward + accrued + released + correction - reserved
  );

  return formatSnapshot(
    {
      tenantId,
      employeeId,
      leaveYear,
      openingBalance,
      carryForward,
      accrued,
      reserved,
      consumed,
      released,
      correction,
      availablePaid,
      calculatedAt: asOfDate
    },
    {
      pendingReserved,
      approvedConsumed,
      loPDays
    }
  );
};

export const getEmployeeLeaveLedgerView = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy
) => {
  const snapshot = await refreshEmployeeLeaveBalanceSnapshot(tx, tenantId, employeeId, asOfDate, policy);
  const leaveYear = snapshot.leaveYear;

  const [ledgerEntries, accrualRuns] = await Promise.all([
    tx.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      },
      orderBy: [
        {
          createdAt: 'asc'
        }
      ]
    }),
    tx.leaveAccrualRun.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      },
      orderBy: [
        {
          accrualMonthKey: 'asc'
        }
      ]
    })
  ]);

  const requestIds = ledgerEntries
    .map((entry) => entry.requestId)
    .filter((requestId): requestId is string => Boolean(requestId));

  const leaveRequests = requestIds.length
    ? await tx.leaveRequest.findMany({
        where: {
          tenantId,
          employeeId,
          id: {
            in: requestIds
          }
        },
        select: {
          id: true,
          leaveType: true,
          startDate: true,
          endDate: true,
          halfDayPlacement: true
        }
      })
    : [];

  const requestById = new Map(
    leaveRequests.map((request) => [
      request.id,
      {
        leaveType: request.leaveType,
        startDate: request.startDate.toISOString(),
        endDate: request.endDate.toISOString(),
        halfDayPlacement: request.halfDayPlacement
      }
    ])
  );

  return {
    snapshot,
    ledgerEntries: ledgerEntries.map((entry) => ({
      id: entry.id,
      tenantId: entry.tenantId,
      employeeId: entry.employeeId,
      leaveYear: entry.leaveYear,
      entryType: entry.entryType,
      amount: toNumber(entry.amount),
      paidDays: toNumber(entry.paidDays),
      lopDays: toNumber(entry.lopDays),
      requestId: entry.requestId,
      requestLeaveType: entry.requestId ? requestById.get(entry.requestId)?.leaveType ?? null : null,
      requestStartDate: entry.requestId ? requestById.get(entry.requestId)?.startDate ?? null : null,
      requestEndDate: entry.requestId ? requestById.get(entry.requestId)?.endDate ?? null : null,
      requestHalfDayPlacement: entry.requestId
        ? requestById.get(entry.requestId)?.halfDayPlacement ?? null
        : null,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString()
    })),
    accrualRuns: accrualRuns.map((run) => ({
      id: run.id,
      tenantId: run.tenantId,
      employeeId: run.employeeId,
      leaveYear: run.leaveYear,
      accrualMonthKey: run.accrualMonthKey,
      amount: toNumber(run.amount),
      status: run.status,
      createdAt: run.createdAt.toISOString()
    }))
  } satisfies LeaveLedgerView;
};

export const getStoredEmployeeLeaveLedgerView = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  const snapshot = await getStoredEmployeeLeaveBalanceSnapshot(
    tx,
    tenantId,
    employeeId,
    asOfDate,
    policy
  );
  const leaveYear = snapshot.leaveYear;

  const [ledgerEntries, accrualRuns] = await Promise.all([
    tx.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      },
      orderBy: [
        {
          createdAt: 'asc'
        }
      ]
    }),
    tx.leaveAccrualRun.findMany({
      where: {
        tenantId,
        employeeId,
        leaveYear
      },
      orderBy: [
        {
          accrualMonthKey: 'asc'
        }
      ]
    })
  ]);

  const requestIds = ledgerEntries
    .map((entry) => entry.requestId)
    .filter((requestId): requestId is string => Boolean(requestId));

  const leaveRequests = requestIds.length
    ? await tx.leaveRequest.findMany({
        where: {
          tenantId,
          employeeId,
          id: {
            in: requestIds
          }
        },
        select: {
          id: true,
          leaveType: true,
          startDate: true,
          endDate: true,
          halfDayPlacement: true
        }
      })
    : [];

  const requestById = new Map(
    leaveRequests.map((request) => [
      request.id,
      {
        leaveType: request.leaveType,
        startDate: request.startDate.toISOString(),
        endDate: request.endDate.toISOString(),
        halfDayPlacement: request.halfDayPlacement
      }
    ])
  );

  return {
    snapshot,
    ledgerEntries: ledgerEntries.map((entry) => ({
      id: entry.id,
      tenantId: entry.tenantId,
      employeeId: entry.employeeId,
      leaveYear: entry.leaveYear,
      entryType: entry.entryType,
      amount: toNumber(entry.amount),
      paidDays: toNumber(entry.paidDays),
      lopDays: toNumber(entry.lopDays),
      requestId: entry.requestId,
      requestLeaveType: entry.requestId ? requestById.get(entry.requestId)?.leaveType ?? null : null,
      requestStartDate: entry.requestId ? requestById.get(entry.requestId)?.startDate ?? null : null,
      requestEndDate: entry.requestId ? requestById.get(entry.requestId)?.endDate ?? null : null,
      requestHalfDayPlacement: entry.requestId
        ? requestById.get(entry.requestId)?.halfDayPlacement ?? null
        : null,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString()
    })),
    accrualRuns: accrualRuns.map((run) => ({
      id: run.id,
      tenantId: run.tenantId,
      employeeId: run.employeeId,
      leaveYear: run.leaveYear,
      accrualMonthKey: run.accrualMonthKey,
      amount: toNumber(run.amount),
      status: run.status,
      createdAt: run.createdAt.toISOString()
    }))
  } satisfies LeaveLedgerView;
};

export const buildLeaveAccountingPlan = (
  days: LeaveAccountingDay[],
  availablePaidBalance: number,
  canUseLop: boolean,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  const segments = groupDaysByYear(days, policy);
  let remainingPaid = availablePaidBalance;

  const plannedSegments = segments.map((segment) => {
    const paidDays = Math.min(segment.totalDays, Math.max(0, remainingPaid));
    const lopDays = segment.totalDays - paidDays;
    remainingPaid -= paidDays;

    if (lopDays > 0 && !canUseLop) {
      throw new ValidationError('Paid balance is insufficient and Loss of Pay fallback is disabled');
    }

    return {
      leaveYear: segment.leaveYear,
      startDate: segment.startDate,
      endDate: segment.endDate,
      totalDays: segment.totalDays,
      paidDays,
      lopDays
    } satisfies LeaveAccountingSegment;
  });

  return {
    segments: plannedSegments,
    totalPaidDays: plannedSegments.reduce((total, segment) => total + segment.paidDays, 0),
    totalLopDays: plannedSegments.reduce((total, segment) => total + segment.lopDays, 0),
    totalDays: plannedSegments.reduce((total, segment) => total + segment.totalDays, 0)
  };
};

export const createLeaveRequestAccounting = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    requestId: string;
    segments: LeaveAccountingSegment[];
  }
) => {
  await Promise.all(
    input.segments.map(async (segment) => {
      await tx.leaveRequestAllocation.create({
        data: {
          tenantId: input.tenantId,
          employeeId: input.employeeId,
          requestId: input.requestId,
          leaveYear: segment.leaveYear,
          startDate: segment.startDate,
          endDate: segment.endDate,
          totalDays: segment.totalDays,
          paidDays: segment.paidDays,
          lopDays: segment.lopDays,
          status: segment.paidDays > 0 ? LeaveRequestAllocationStatus.reserved : LeaveRequestAllocationStatus.reserved
        }
      });

      if (segment.paidDays > 0) {
        await tx.leaveBalanceLedger.create({
          data: {
            tenantId: input.tenantId,
            employeeId: input.employeeId,
            leaveYear: segment.leaveYear,
            requestId: input.requestId,
            entryType: LeaveAccountingEntryType.reserve,
            amount: -segment.paidDays,
            paidDays: segment.paidDays,
            lopDays: segment.lopDays,
            reason: 'Leave request reservation'
          }
        });
      }
    })
  );
};

export const markLeaveRequestAccountingConsumed = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    requestId: string;
    reason?: string | null;
  }
) => {
  const allocations = await tx.leaveRequestAllocation.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      requestId: input.requestId
    }
  });

  await Promise.all(
    allocations.map((allocation) =>
      tx.leaveRequestAllocation.update({
        where: { id: allocation.id },
        data: {
          status: LeaveRequestAllocationStatus.consumed
        }
      })
    )
  );

  await Promise.all(
    allocations.map((allocation) =>
      tx.leaveBalanceLedger.create({
        data: {
          tenantId: input.tenantId,
          employeeId: input.employeeId,
          leaveYear: allocation.leaveYear,
          requestId: input.requestId,
          entryType: LeaveAccountingEntryType.consume,
          amount: 0,
          paidDays: allocation.paidDays,
          lopDays: allocation.lopDays,
          reason: input.reason ?? 'Leave request approved'
        }
      })
    )
  );
};

export const releaseLeaveRequestAccounting = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    requestId: string;
    reason?: string | null;
    source: 'declined' | 'cancelled';
  }
) => {
  const allocations = await tx.leaveRequestAllocation.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      requestId: input.requestId
    }
  });

  await Promise.all(
    allocations.map((allocation) =>
      tx.leaveRequestAllocation.update({
        where: { id: allocation.id },
        data: {
          status: LeaveRequestAllocationStatus.released
        }
      })
    )
  );

  await Promise.all(
    allocations
      .filter((allocation) => toNumber(allocation.paidDays) > 0)
      .map((allocation) =>
        tx.leaveBalanceLedger.create({
          data: {
            tenantId: input.tenantId,
            employeeId: input.employeeId,
            leaveYear: allocation.leaveYear,
            requestId: input.requestId,
            entryType: LeaveAccountingEntryType.release,
            amount: allocation.paidDays,
            paidDays: allocation.paidDays,
            lopDays: allocation.lopDays,
            reason:
              input.reason ??
              (input.source === 'declined' ? 'Leave request declined' : 'Leave request cancelled')
          }
        })
      )
  );
};

export const getLeaveRequestDateDays = (
  startDate: Date,
  endDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>,
  fractionPlacement: LeaveDayFractionPlacement = 'none'
) => buildDateKeysBetween(startDate, endDate, policy, fractionPlacement);

export const getLeaveAccountingPlanForDates = (
  days: LeaveAccountingDay[],
  availablePaidBalance: number,
  canUseLop: boolean,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => buildLeaveAccountingPlan(days, availablePaidBalance, canUseLop, policy);
