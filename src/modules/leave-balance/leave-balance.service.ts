import { LeaveAccountingEntryType, LeaveRequestAllocationStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import {
  ensureEmployeeLeaveBucketHistory,
  ensureTenantLeaveBuckets,
  getLeaveBucketById
} from '@/modules/leave-buckets/leave-buckets.service';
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

export type LeaveBucketConfig = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  status: 'active' | 'archived';
  creditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly';
  creditTiming: 'period_start' | 'period_end';
  creditCount: number;
  carryForwardEnabled: boolean;
  carryForwardLimit: number | null;
  yearlyBalanceCap: number | null;
  isDefault: boolean;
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
  bucketId: string | null;
  bucketName: string | null;
  bucketCode: string | null;
  bucketCreditFrequency: LeaveBucketConfig['creditFrequency'] | null;
  bucketCreditTiming: LeaveBucketConfig['creditTiming'] | null;
  entryType: LeaveAccountingEntryType;
  amount: number;
  paidDays: number;
  lopDays: number;
  requestId: string | null;
  requestLeaveType: string | null;
  requestStartDate: string | null;
  requestEndDate: string | null;
  requestHalfDayPlacement: LeaveDayFractionPlacement | null;
  accrualMonthKey: string | null;
  accrualPeriodLabel: string | null;
  accrualPeriodStart: string | null;
  accrualPeriodEnd: string | null;
  accrualCreditedOn: string | null;
  reason: string | null;
  createdAt: string;
};

export type LeaveAccrualRunEntry = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  bucketId: string | null;
  bucketName: string | null;
  bucketCode: string | null;
  bucketCreditFrequency: LeaveBucketConfig['creditFrequency'] | null;
  bucketCreditTiming: LeaveBucketConfig['creditTiming'] | null;
  accrualMonthKey: string;
  amount: number;
  status: string;
  accrualPeriodLabel: string | null;
  accrualPeriodStart: string | null;
  accrualPeriodEnd: string | null;
  accrualCreditedOn: string | null;
  createdAt: string;
};

export type LeaveLedgerView = {
  snapshot: LeaveBalanceSummary;
  bucketBalances: LeaveBucketBalanceSnapshot[];
  ledgerEntries: LeaveLedgerEntry[];
  accrualRuns: LeaveAccrualRunEntry[];
};

export type SetEmployeeOpeningBalanceInput = {
  tenantId: string;
  employeeId: string;
  bucketId?: string | null;
  openingBalance: number;
  reason?: string | null;
  asOfDate?: Date;
  leaveYear?: number;
};

export type CreateEmployeeManualLeaveAdjustmentInput = {
  tenantId: string;
  employeeId: string;
  bucketId?: string | null;
  amount: number;
  reason?: string | null;
  asOfDate?: Date;
  leaveYear?: number;
};

type YearBalanceContext = {
  tenantId: string;
  employeeId: string;
  bucketId: string;
  year: number;
};

type LeaveBucketBalanceSummary = LeaveBalanceSummary & {
  bucketId: string;
  bucketCode: string;
  bucketName: string;
};

export type LeaveBucketBalanceSnapshot = LeaveBucketBalanceSummary;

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

const extractAccrualMonthKeyFromReason = (reason: string | null) => {
  if (!reason) {
    return null;
  }

  const match = reason.match(/(\d{4}-\d{2})/);
  return match?.[1] ?? null;
};

const getYear = (date: Date) => date.getUTCFullYear();

const getDaysInMonth = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

const getCycleBoundaryForMonth = (year: number, monthIndex: number, anchorDay: number) =>
  new Date(Date.UTC(year, monthIndex, Math.min(anchorDay, getDaysInMonth(year, monthIndex))));

const getCycleStartForDate = (
  date: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartDay'>
) => {
  const currentBoundary = getCycleBoundaryForMonth(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    policy.accrualYearStartDay
  );

  if (date >= currentBoundary) {
    return currentBoundary;
  }

  const previousMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
  return getCycleBoundaryForMonth(
    previousMonth.getUTCFullYear(),
    previousMonth.getUTCMonth(),
    policy.accrualYearStartDay
  );
};

const getFirstCycleStartOnOrAfter = (
  date: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartDay'>
) => {
  const currentBoundary = getCycleBoundaryForMonth(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    policy.accrualYearStartDay
  );

  if (date <= currentBoundary) {
    return currentBoundary;
  }

  const nextMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
  return getCycleBoundaryForMonth(
    nextMonth.getUTCFullYear(),
    nextMonth.getUTCMonth(),
    policy.accrualYearStartDay
  );
};

const addCycleMonths = (
  date: Date,
  months: number,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartDay'>
) => {
  const shiftedMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  return getCycleBoundaryForMonth(
    shiftedMonth.getUTCFullYear(),
    shiftedMonth.getUTCMonth(),
    policy.accrualYearStartDay
  );
};

const getFrequencyMonthStep = (frequency: LeaveBucketConfig['creditFrequency']) => {
  switch (frequency) {
    case 'quarterly':
      return 3;
    case 'yearly':
      return 12;
    case 'monthly':
      return 1;
    default:
      return 0;
  }
};

const formatAccrualPeriodLabel = (
  cycleStart: Date,
  cycleEnd: Date,
  bucket: Pick<LeaveBucketConfig, 'creditFrequency'>,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartDay'>
) => {
  const isMonthlyCalendarCycle =
    bucket.creditFrequency === 'monthly' &&
    policy.accrualYearStartDay === 1 &&
    cycleStart.getUTCDate() === 1 &&
    cycleEnd.getUTCDate() ===
      getDaysInMonth(cycleEnd.getUTCFullYear(), cycleEnd.getUTCMonth()) &&
    cycleStart.getUTCMonth() === cycleEnd.getUTCMonth() &&
    cycleStart.getUTCFullYear() === cycleEnd.getUTCFullYear();

  if (isMonthlyCalendarCycle) {
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric'
    }).format(cycleStart);
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
  return `${formatter.format(cycleStart)} - ${formatter.format(cycleEnd)}`;
};

const getAccrualPeriodDetails = (
  accrualMonthKey: string,
  bucket: Pick<LeaveBucketConfig, 'creditFrequency' | 'creditTiming'>,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartDay'>
) => {
  const [yearPart, monthPart] = accrualMonthKey.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  const creditedOn = getCycleBoundaryForMonth(year, month - 1, policy.accrualYearStartDay);
  const cycleStepMonths = getFrequencyMonthStep(bucket.creditFrequency);
  if (cycleStepMonths <= 0) {
    return null;
  }

  const cycleStart =
    bucket.creditTiming === 'period_end'
      ? addCycleMonths(creditedOn, -cycleStepMonths, policy)
      : creditedOn;
  const cycleEndExclusive =
    bucket.creditTiming === 'period_end'
      ? creditedOn
      : addCycleMonths(creditedOn, cycleStepMonths, policy);
  const cycleEnd = addDays(cycleEndExclusive, -1);

  return {
    accrualMonthKey,
    periodLabel: formatAccrualPeriodLabel(cycleStart, cycleEnd, bucket, policy),
    periodStart: cycleStart.toISOString(),
    periodEnd: cycleEnd.toISOString(),
    creditedOn: creditedOn.toISOString()
  };
};

const formatLeaveBucketConfig = (bucket: {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  status: 'active' | 'archived';
  creditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly';
  creditTiming: 'period_start' | 'period_end';
  creditCount: { toNumber(): number };
  carryForwardEnabled: boolean;
  carryForwardLimit: { toNumber(): number } | null;
  yearlyBalanceCap: { toNumber(): number } | null;
  isDefault: boolean;
}): LeaveBucketConfig => ({
  id: bucket.id,
  tenantId: bucket.tenantId,
  name: bucket.name,
  code: bucket.code,
  status: bucket.status,
  creditFrequency: bucket.creditFrequency,
  creditTiming: bucket.creditTiming,
  creditCount: bucket.creditCount.toNumber(),
  carryForwardEnabled: bucket.carryForwardEnabled,
  carryForwardLimit: bucket.carryForwardLimit?.toNumber() ?? null,
  yearlyBalanceCap: bucket.yearlyBalanceCap?.toNumber() ?? null,
  isDefault: bucket.isDefault
});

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

const getBucketPaidBalanceCap = (
  bucket: LeaveBucketConfig,
  currentAvailable: number
) => {
  if (bucket.yearlyBalanceCap === null) {
    return null;
  }

  return Math.max(0, bucket.yearlyBalanceCap - currentAvailable);
};

const ensureCarryForwardLedgerEntry = async (
  tx: Prisma.TransactionClient,
  context: YearBalanceContext,
  bucket: LeaveBucketConfig
) => {
  const existingCarryForward = await tx.leaveBalanceLedger.findFirst({
    where: {
      tenantId: context.tenantId,
      employeeId: context.employeeId,
      bucketId: context.bucketId,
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
      tenantId_employeeId_bucketId_leaveYear: {
        tenantId: context.tenantId,
        employeeId: context.employeeId,
        bucketId: context.bucketId,
        leaveYear: previousYear
      }
    }
  });

  // Carry-forward is calculated only from an existing prior-year closing
  // snapshot. Do not rebuild a deleted historical year from ledger rows.
  if (!previousSnapshot) {
    return existingCarryForward ?? null;
  }

  const previousClosing = toNumber(previousSnapshot.availablePaid);

  const carryForwardAmount = bucket.carryForwardEnabled
    ? Math.max(
        0,
        bucket.carryForwardLimit === null
          ? previousClosing
          : Math.min(previousClosing, bucket.carryForwardLimit)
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
          bucketId: context.bucketId,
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
      bucketId: context.bucketId,
      leaveYear: context.year,
      entryType: LeaveAccountingEntryType.carry_forward,
      amount: carryForwardAmount,
      paidDays: carryForwardAmount,
      lopDays: 0,
      reason: 'Year opening carry-forward'
    }
  });
};

const ensureBucketAccruals = async (
  tx: Prisma.TransactionClient,
  context: YearBalanceContext,
  employee: {
    joinDate: Date | null;
    plannedConfirmationDate: Date | null;
    actualConfirmationDate: Date | null;
  },
  policy: LeaveBalancePolicy,
  bucket: LeaveBucketConfig,
  asOfDate: Date,
  options: { allowHistoricalBackfill?: boolean; targetAccrualMonthKey?: string } = {}
) => {
  if (!policy.accrualEnabled || bucket.creditFrequency === 'none' || bucket.creditCount <= 0) {
    return;
  }

  const accrualAnchor = getConfirmationAnchor(employee);
  if (!accrualAnchor || accrualAnchor > asOfDate) {
    return;
  }

  const cycleStepMonths = getFrequencyMonthStep(bucket.creditFrequency);
  if (cycleStepMonths <= 0) {
    return;
  }

  const yearStart = getPolicyYearStart(context.year, policy);
  const activeAccrualSlabs = getActiveAccrualSlabs(policy);
  const shouldApplyFirstMonthSlab = bucket.isDefault && activeAccrualSlabs.length > 0;
  const accrualStartDate = getAccrualStartDate(employee, policy);
  if (!accrualStartDate) {
    return;
  }

  const firstEligibleCycleBoundary = shouldApplyFirstMonthSlab
    ? getCycleStartForDate(accrualAnchor, policy)
    : getFirstCycleStartOnOrAfter(accrualStartDate, policy);
  let cursor = firstEligibleCycleBoundary < yearStart ? yearStart : firstEligibleCycleBoundary;

  while (cursor <= asOfDate) {
    const postingDate =
      bucket.creditTiming === 'period_end'
        ? addCycleMonths(cursor, cycleStepMonths, policy)
        : cursor;

    if (postingDate > asOfDate) {
      break;
    }

    const accrualMonthKey = getMonthKey(postingDate);
    const accrualYear = getPolicyLeaveYear(postingDate, policy);

    const existingRun = await tx.leaveAccrualRun.findUnique({
      where: {
        tenantId_employeeId_bucketId_accrualMonthKey: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          bucketId: context.bucketId,
          accrualMonthKey
        }
      }
    });

    // Compare calendar dates, not timestamps. A posting scheduled for today
    // is valid throughout the day, even though its posting date is midnight.
    const isHistoricalPosting = toDateKey(postingDate) < toDateKey(asOfDate);
    if (
      !existingRun &&
      (!isHistoricalPosting || options.allowHistoricalBackfill) &&
      (!options.targetAccrualMonthKey || options.targetAccrualMonthKey === accrualMonthKey)
    ) {
      const currentLedger = await tx.leaveBalanceLedger.findMany({
        where: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          bucketId: context.bucketId,
          leaveYear: accrualYear
        }
      });
      const currentAvailable = aggregateDecimal(currentLedger, (row) => row.amount);
      const remainingCap = getBucketPaidBalanceCap(bucket, currentAvailable);
      const isFirstEligibleCycle =
        cursor.getUTCFullYear() === firstEligibleCycleBoundary.getUTCFullYear() &&
        cursor.getUTCMonth() === firstEligibleCycleBoundary.getUTCMonth();
      const scheduledAccrualAmount =
        isFirstEligibleCycle && shouldApplyFirstMonthSlab
          ? getFirstEligibleMonthAccrualAmount(activeAccrualSlabs, accrualAnchor) ??
            bucket.creditCount
          : bucket.creditCount;
      const accrualAmount =
        remainingCap === null
          ? scheduledAccrualAmount
          : Math.min(scheduledAccrualAmount, remainingCap);

      await tx.leaveAccrualRun.create({
        data: {
          tenantId: context.tenantId,
          employeeId: context.employeeId,
          bucketId: context.bucketId,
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
            bucketId: context.bucketId,
            leaveYear: accrualYear,
            entryType: LeaveAccountingEntryType.accrual,
            amount: accrualAmount,
            paidDays: accrualAmount,
            lopDays: 0,
            reason:
              isFirstEligibleCycle && shouldApplyFirstMonthSlab
                ? `First eligible month accrual for ${accrualMonthKey}`
                : `${bucket.creditFrequency} accrual for ${accrualMonthKey}`
          }
        });
      }
    }

    cursor = addCycleMonths(cursor, cycleStepMonths, policy);
  }
};

const refreshEmployeeLeaveBucketBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy,
  bucket: LeaveBucketConfig,
  options: { allowHistoricalBackfill?: boolean; targetAccrualMonthKey?: string } = {}
): Promise<LeaveBucketBalanceSummary> => {
  const employee = await getEmployeeForAccounting(tx, tenantId, employeeId);
  const leaveYear = getPolicyLeaveYear(asOfDate, policy);

  await ensureCarryForwardLedgerEntry(
    tx,
    {
      tenantId,
      employeeId,
      bucketId: bucket.id,
      year: leaveYear
    },
    bucket
  );

  await ensureBucketAccruals(
    tx,
    {
      tenantId,
      employeeId,
      bucketId: bucket.id,
      year: leaveYear
    },
    employee,
    policy,
    bucket,
    asOfDate,
    options
  );

  const [ledgerEntries, allocations] = await Promise.all([
    tx.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        employeeId,
        bucketId: bucket.id,
        leaveYear
      }
    }),
    tx.leaveRequestAllocation.findMany({
      where: {
        tenantId,
        employeeId,
        bucketId: bucket.id,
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
      tenantId_employeeId_bucketId_leaveYear: {
        tenantId,
        employeeId,
        bucketId: bucket.id,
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
      bucketId: bucket.id,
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

  return {
    ...formatSnapshot(snapshot, {
      pendingReserved,
      approvedConsumed,
      loPDays
    }),
    bucketId: bucket.id,
    bucketCode: bucket.code,
    bucketName: bucket.name
  };
};

const aggregateBucketSnapshots = (
  snapshots: LeaveBucketBalanceSummary[],
  tenantId: string,
  employeeId: string,
  leaveYear: number,
  calculatedAt: Date
) =>
  formatSnapshot(
    {
      tenantId,
      employeeId,
      leaveYear,
      openingBalance: snapshots.reduce((total, snapshot) => total + snapshot.openingBalance, 0),
      carryForward: snapshots.reduce((total, snapshot) => total + snapshot.carryForward, 0),
      accrued: snapshots.reduce((total, snapshot) => total + snapshot.accrued, 0),
      reserved: snapshots.reduce((total, snapshot) => total + snapshot.reserved, 0),
      consumed: snapshots.reduce((total, snapshot) => total + snapshot.consumed, 0),
      released: snapshots.reduce((total, snapshot) => total + snapshot.released, 0),
      correction: snapshots.reduce((total, snapshot) => total + snapshot.correction, 0),
      availablePaid: snapshots.reduce((total, snapshot) => total + snapshot.availablePaid, 0),
      calculatedAt
    },
    {
      pendingReserved: snapshots.reduce(
        (total, snapshot) => total + snapshot.pendingReserved,
        0
      ),
      approvedConsumed: snapshots.reduce(
        (total, snapshot) => total + snapshot.approvedConsumed,
        0
      ),
      loPDays: snapshots.reduce((total, snapshot) => total + snapshot.loPDays, 0)
    }
  );

export const refreshEmployeeLeaveBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy,
  options: { allowHistoricalBackfill?: boolean; targetAccrualMonthKey?: string } = {}
) => {
  await ensureEmployeeLeaveBucketHistory(tx, tenantId, employeeId);
  const { buckets } = await ensureTenantLeaveBuckets(tx, tenantId);
  const leaveYear = getPolicyLeaveYear(asOfDate, policy);
  const bucketSnapshots = await Promise.all(
    buckets.map((bucket) =>
      refreshEmployeeLeaveBucketBalanceSnapshot(
        tx,
        tenantId,
        employeeId,
        asOfDate,
        policy,
        formatLeaveBucketConfig(bucket as Parameters<typeof formatLeaveBucketConfig>[0]),
        options
      )
    )
  );

  return aggregateBucketSnapshots(bucketSnapshots, tenantId, employeeId, leaveYear, new Date());
};

export const getEmployeeLeaveBucketBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  bucketId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy
) => {
  await ensureEmployeeLeaveBucketHistory(tx, tenantId, employeeId);
  const bucket = formatLeaveBucketConfig(
    await getLeaveBucketById(tx, tenantId, bucketId)
  );

  return refreshEmployeeLeaveBucketBalanceSnapshot(
    tx,
    tenantId,
    employeeId,
    asOfDate,
    policy,
    bucket
  );
};

export const getEmployeeLeaveBucketBalanceSnapshots = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: LeaveBalancePolicy
) => {
  await ensureEmployeeLeaveBucketHistory(tx, tenantId, employeeId);
  const { buckets } = await ensureTenantLeaveBuckets(tx, tenantId);

  return Promise.all(
    buckets.map((bucket) =>
      refreshEmployeeLeaveBucketBalanceSnapshot(
        tx,
        tenantId,
        employeeId,
        asOfDate,
        policy,
        formatLeaveBucketConfig(bucket as Parameters<typeof formatLeaveBucketConfig>[0])
      )
    )
  );
};

export const setEmployeeOpeningBalance = async (
  tx: Prisma.TransactionClient,
  input: SetEmployeeOpeningBalanceInput
) => {
  const defaultBucket = await ensureEmployeeLeaveBucketHistory(tx, input.tenantId, input.employeeId);
  const bucketId = input.bucketId ?? defaultBucket.id;
  const leaveYear = input.leaveYear ?? getYear(input.asOfDate ?? new Date());
  const normalizedOpeningBalance = Math.max(0, input.openingBalance);
  const existingOpeningBalance = await tx.leaveBalanceLedger.findFirst({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      bucketId,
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
          bucketId,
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
      bucketId,
      leaveYear,
      entryType: LeaveAccountingEntryType.correction,
      amount: delta,
      paidDays: Math.abs(delta),
      lopDays: 0,
      reason: input.reason ?? 'Opening balance adjustment'
    }
  });
};

export const createEmployeeManualLeaveAdjustment = async (
  tx: Prisma.TransactionClient,
  input: CreateEmployeeManualLeaveAdjustmentInput
) => {
  const defaultBucket = await ensureEmployeeLeaveBucketHistory(tx, input.tenantId, input.employeeId);
  const bucketId = input.bucketId ?? defaultBucket.id;
  const leaveYear = input.leaveYear ?? getYear(input.asOfDate ?? new Date());
  const normalizedAmount = input.amount;

  if (!Number.isFinite(normalizedAmount) || Math.abs(normalizedAmount) < 0.0001) {
    return;
  }

  await tx.leaveBalanceLedger.create({
    data: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      bucketId,
      leaveYear,
      entryType: LeaveAccountingEntryType.correction,
      amount: normalizedAmount,
      paidDays: Math.abs(normalizedAmount),
      lopDays: 0,
      reason: input.reason ?? 'Manual leave balance adjustment'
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

const getStoredEmployeeLeaveBucketBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  bucket: LeaveBucketConfig,
  asOfDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  const leaveYear = getPolicyLeaveYear(asOfDate, policy);
  const [snapshot, ledgerEntries, allocations] = await Promise.all([
    tx.leaveBalanceSnapshot.findUnique({
      where: {
        tenantId_employeeId_bucketId_leaveYear: {
          tenantId,
          employeeId,
          bucketId: bucket.id,
          leaveYear
        }
      }
    }),
    tx.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        employeeId,
        bucketId: bucket.id,
        leaveYear
      }
    }),
    tx.leaveRequestAllocation.findMany({
      where: {
        tenantId,
        employeeId,
        bucketId: bucket.id,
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
    return {
      ...formatSnapshot(snapshot, {
        pendingReserved,
        approvedConsumed,
        loPDays
      }),
      bucketId: bucket.id,
      bucketCode: bucket.code,
      bucketName: bucket.name
    } satisfies LeaveBucketBalanceSummary;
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

  return {
    ...formatSnapshot(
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
    ),
    bucketId: bucket.id,
    bucketCode: bucket.code,
    bucketName: bucket.name
  } satisfies LeaveBucketBalanceSummary;
};

export const getStoredEmployeeLeaveBalanceSnapshot = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  await ensureEmployeeLeaveBucketHistory(tx, tenantId, employeeId);
  const { buckets } = await ensureTenantLeaveBuckets(tx, tenantId);
  const leaveYear = getPolicyLeaveYear(asOfDate, policy);
  const bucketSnapshots = await Promise.all(
    buckets.map((bucket) =>
      getStoredEmployeeLeaveBucketBalanceSnapshot(
        tx,
        tenantId,
        employeeId,
        formatLeaveBucketConfig(bucket as Parameters<typeof formatLeaveBucketConfig>[0]),
        asOfDate,
        policy
      )
    )
  );

  return aggregateBucketSnapshots(bucketSnapshots, tenantId, employeeId, leaveYear, asOfDate);
};

export const getStoredEmployeeLeaveBucketBalanceSnapshots = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  asOfDate: Date,
  policy: Pick<LeaveBalancePolicy, 'accrualYearStartMonth' | 'accrualYearStartDay'>
) => {
  await ensureEmployeeLeaveBucketHistory(tx, tenantId, employeeId);
  const { buckets } = await ensureTenantLeaveBuckets(tx, tenantId);

  return Promise.all(
    buckets.map((bucket) =>
      getStoredEmployeeLeaveBucketBalanceSnapshot(
        tx,
        tenantId,
        employeeId,
        formatLeaveBucketConfig(bucket as Parameters<typeof formatLeaveBucketConfig>[0]),
        asOfDate,
        policy
      )
    )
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
  const bucketBalances = await getEmployeeLeaveBucketBalanceSnapshots(
    tx,
    tenantId,
    employeeId,
    asOfDate,
    policy
  );
  const leaveYear = snapshot.leaveYear;

  const { buckets } = await ensureTenantLeaveBuckets(tx, tenantId);
  const bucketById = new Map(
    buckets.map((bucket) => [
      bucket.id,
      {
        code: bucket.code,
        name: bucket.name,
        creditFrequency: bucket.creditFrequency,
        creditTiming: bucket.creditTiming
      }
    ])
  );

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
    bucketBalances,
    ledgerEntries: ledgerEntries.map((entry) => {
      const bucketMeta = entry.bucketId ? bucketById.get(entry.bucketId) ?? null : null;
      const accrualMonthKey =
        entry.entryType === LeaveAccountingEntryType.accrual
          ? extractAccrualMonthKeyFromReason(entry.reason)
          : null;
      const accrualPeriod =
        accrualMonthKey && bucketMeta
          ? getAccrualPeriodDetails(
              accrualMonthKey,
              {
                creditFrequency: bucketMeta.creditFrequency,
                creditTiming: bucketMeta.creditTiming
              },
              policy
            )
          : null;

      return {
        id: entry.id,
        tenantId: entry.tenantId,
        employeeId: entry.employeeId,
        leaveYear: entry.leaveYear,
        bucketId: entry.bucketId,
        bucketName: bucketMeta?.name ?? null,
        bucketCode: bucketMeta?.code ?? null,
        bucketCreditFrequency: bucketMeta?.creditFrequency ?? null,
        bucketCreditTiming: bucketMeta?.creditTiming ?? null,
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
        accrualMonthKey: accrualPeriod?.accrualMonthKey ?? null,
        accrualPeriodLabel: accrualPeriod?.periodLabel ?? null,
        accrualPeriodStart: accrualPeriod?.periodStart ?? null,
        accrualPeriodEnd: accrualPeriod?.periodEnd ?? null,
        accrualCreditedOn: accrualPeriod?.creditedOn ?? null,
        reason: entry.reason,
        createdAt: entry.createdAt.toISOString()
      };
    }),
    accrualRuns: accrualRuns.map((run) => {
      const bucketMeta = run.bucketId ? bucketById.get(run.bucketId) ?? null : null;
      const accrualPeriod = bucketMeta
        ? getAccrualPeriodDetails(
            run.accrualMonthKey,
            {
              creditFrequency: bucketMeta.creditFrequency,
              creditTiming: bucketMeta.creditTiming
            },
            policy
          )
        : null;

      return {
        id: run.id,
        tenantId: run.tenantId,
        employeeId: run.employeeId,
        leaveYear: run.leaveYear,
        bucketId: run.bucketId,
        bucketName: bucketMeta?.name ?? null,
        bucketCode: bucketMeta?.code ?? null,
        bucketCreditFrequency: bucketMeta?.creditFrequency ?? null,
        bucketCreditTiming: bucketMeta?.creditTiming ?? null,
        accrualMonthKey: run.accrualMonthKey,
        amount: toNumber(run.amount),
        status: run.status,
        accrualPeriodLabel: accrualPeriod?.periodLabel ?? null,
        accrualPeriodStart: accrualPeriod?.periodStart ?? null,
        accrualPeriodEnd: accrualPeriod?.periodEnd ?? null,
        accrualCreditedOn: accrualPeriod?.creditedOn ?? null,
        createdAt: run.createdAt.toISOString()
      };
    })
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
  const bucketBalances = await getStoredEmployeeLeaveBucketBalanceSnapshots(
    tx,
    tenantId,
    employeeId,
    asOfDate,
    policy
  );
  const leaveYear = snapshot.leaveYear;

  const { buckets } = await ensureTenantLeaveBuckets(tx, tenantId);
  const bucketById = new Map(
    buckets.map((bucket) => [
      bucket.id,
      {
        code: bucket.code,
        name: bucket.name,
        creditFrequency: bucket.creditFrequency,
        creditTiming: bucket.creditTiming
      }
    ])
  );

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
    bucketBalances,
    ledgerEntries: ledgerEntries.map((entry) => {
      const bucketMeta = entry.bucketId ? bucketById.get(entry.bucketId) ?? null : null;
      const accrualMonthKey =
        entry.entryType === LeaveAccountingEntryType.accrual
          ? extractAccrualMonthKeyFromReason(entry.reason)
          : null;
      const accrualPeriod =
        accrualMonthKey && bucketMeta
          ? getAccrualPeriodDetails(
              accrualMonthKey,
              {
                creditFrequency: bucketMeta.creditFrequency,
                creditTiming: bucketMeta.creditTiming
              },
              policy
            )
          : null;

      return {
        id: entry.id,
        tenantId: entry.tenantId,
        employeeId: entry.employeeId,
        leaveYear: entry.leaveYear,
        bucketId: entry.bucketId,
        bucketName: bucketMeta?.name ?? null,
        bucketCode: bucketMeta?.code ?? null,
        bucketCreditFrequency: bucketMeta?.creditFrequency ?? null,
        bucketCreditTiming: bucketMeta?.creditTiming ?? null,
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
        accrualMonthKey: accrualPeriod?.accrualMonthKey ?? null,
        accrualPeriodLabel: accrualPeriod?.periodLabel ?? null,
        accrualPeriodStart: accrualPeriod?.periodStart ?? null,
        accrualPeriodEnd: accrualPeriod?.periodEnd ?? null,
        accrualCreditedOn: accrualPeriod?.creditedOn ?? null,
        reason: entry.reason,
        createdAt: entry.createdAt.toISOString()
      };
    }),
    accrualRuns: accrualRuns.map((run) => {
      const bucketMeta = run.bucketId ? bucketById.get(run.bucketId) ?? null : null;
      const accrualPeriod = bucketMeta
        ? getAccrualPeriodDetails(
            run.accrualMonthKey,
            {
              creditFrequency: bucketMeta.creditFrequency,
              creditTiming: bucketMeta.creditTiming
            },
            policy
          )
        : null;

      return {
        id: run.id,
        tenantId: run.tenantId,
        employeeId: run.employeeId,
        leaveYear: run.leaveYear,
        bucketId: run.bucketId,
        bucketName: bucketMeta?.name ?? null,
        bucketCode: bucketMeta?.code ?? null,
        bucketCreditFrequency: bucketMeta?.creditFrequency ?? null,
        bucketCreditTiming: bucketMeta?.creditTiming ?? null,
        accrualMonthKey: run.accrualMonthKey,
        amount: toNumber(run.amount),
        status: run.status,
        accrualPeriodLabel: accrualPeriod?.periodLabel ?? null,
        accrualPeriodStart: accrualPeriod?.periodStart ?? null,
        accrualPeriodEnd: accrualPeriod?.periodEnd ?? null,
        accrualCreditedOn: accrualPeriod?.creditedOn ?? null,
        createdAt: run.createdAt.toISOString()
      };
    })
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
    bucketId?: string | null;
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
          bucketId: input.bucketId ?? null,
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
            bucketId: input.bucketId ?? null,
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
          bucketId: allocation.bucketId,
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
      requestId: input.requestId,
      status: {
        in: [
          LeaveRequestAllocationStatus.reserved,
          LeaveRequestAllocationStatus.consumed
        ]
      }
    }
  });

  await Promise.all(
    allocations.map(async (allocation) => {
      const transition = await tx.leaveRequestAllocation.updateMany({
        where: {
          id: allocation.id,
          status: {
            in: [
              LeaveRequestAllocationStatus.reserved,
              LeaveRequestAllocationStatus.consumed
            ]
          }
        },
        data: {
          status: LeaveRequestAllocationStatus.released
        }
      });

      if (transition.count !== 1 || toNumber(allocation.paidDays) <= 0) {
        return;
      }

      await tx.leaveBalanceLedger.create({
          data: {
            tenantId: input.tenantId,
            employeeId: input.employeeId,
            bucketId: allocation.bucketId,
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
        });
    })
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
