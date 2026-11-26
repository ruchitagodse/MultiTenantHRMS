import { Prisma, type PayrollPeriodStatus, type PayrollRunStatus } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { prisma } from '@/shared/db/prisma';
import { notifyEvent } from '@/modules/notifications';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { formatPayslipOfficeAddressLines } from '@/shared/payslip-company-address';
import { parseLegacyAddressText } from '@/shared/structured-address';
import { attendanceUtils, getTenantMonthlyAttendanceReportData } from '@/modules/attendance';
import {
  getSavedAttendanceReportRowsForPayroll,
  reopenAttendanceReportPeriod
} from '@/modules/attendance/attendance-report-store.service';
import { formatWorkSchedule } from '@/modules/work-schedules';

const decimal = (value: number | string | Prisma.Decimal) => new Prisma.Decimal(value);
const zero = () => decimal(0);
const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? 0 : value instanceof Prisma.Decimal ? value.toNumber() : value;

type SalaryProrationMethod = 'calendar_days' | 'working_days' | 'fixed_30_days';

type PayslipCompanySnapshot = {
  name: string;
  logoUrl: string | null;
  officeAddressLines: string[];
};

type SalaryAssignmentBandSnapshot = {
  id: string;
  code: string;
  name: string;
  gradeCode: string | null;
  gradeName: string | null;
  minSalary: number | null;
  maxSalary: number | null;
};

const buildSalaryAssignmentBandSnapshot = (band: {
  id: string;
  code: string;
  name: string;
  gradeCode: string | null;
  gradeName: string | null;
  minSalary: Prisma.Decimal | null;
  maxSalary: Prisma.Decimal | null;
} | null): SalaryAssignmentBandSnapshot | null =>
  band
    ? {
        id: band.id,
        code: band.code,
        name: band.name,
        gradeCode: band.gradeCode,
        gradeName: band.gradeName,
        minSalary: band.minSalary?.toNumber() ?? null,
        maxSalary: band.maxSalary?.toNumber() ?? null
      }
    : null;

const toNullableJsonInput = (value: Prisma.JsonValue | Prisma.InputJsonValue | null) =>
  value == null ? Prisma.DbNull : (value as Prisma.InputJsonValue);

const lockEmployeeSalaryAssignments = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string
) => {
  const lockKey = `${tenantId}:${employeeId}`;

  await tx.$queryRaw<Array<{ locked: number }>>`
    WITH employee_salary_lock AS MATERIALIZED (
      SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0::bigint))
    )
    SELECT 1::int AS locked
    FROM employee_salary_lock
  `;
};

const buildPayslipCompanySnapshot = (settings: {
  legalCompanyName?: string | null;
  brandingName?: string | null;
  logoUrl?: string | null;
  officeAddressStreetName?: string | null;
  officeAddressLandmark?: string | null;
  officeAddressCity?: string | null;
  officeAddressState?: string | null;
  officeAddressPostalCode?: string | null;
  officeAddressCountry?: string | null;
  registeredAddress?: string | null;
} | null): PayslipCompanySnapshot => {
  const structuredOfficeAddressLines = formatPayslipOfficeAddressLines({
    streetName: settings?.officeAddressStreetName,
    landmark: settings?.officeAddressLandmark,
    city: settings?.officeAddressCity,
    state: settings?.officeAddressState,
    postalCode: settings?.officeAddressPostalCode,
    country: settings?.officeAddressCountry
  });
  const officeAddressLines = structuredOfficeAddressLines.length > 0
    ? structuredOfficeAddressLines
    : formatPayslipOfficeAddressLines(parseLegacyAddressText(settings?.registeredAddress));

  return {
    name: settings?.legalCompanyName ?? settings?.brandingName ?? 'Company',
    logoUrl: settings?.logoUrl ?? null,
    officeAddressLines
  };
};

type FrozenAttendanceSummary = {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  monthDays: number;
  calendarDays: number;
  scheduledWorkingDays: number;
  fullPeriodScheduledWorkingDays: number;
  workingDays: number;
  offDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  payableDays: number;
  lopDays: number;
  workingDayPayableDays: number;
  workingDayLopDays: number;
  calendarDayPayableDays: number;
  calendarDayLopDays: number;
  employmentWindowStart: string;
  employmentWindowEnd: string;
  employmentWindowCalendarDays: number;
  preJoiningNonServiceDays: number;
  salaryEligibleCalendarDays: number;
  salaryEligibleWorkingDays: number;
  joiningAdjustmentDays: number;
  exitAdjustmentDays: number;
  halfDayDays: number;
  halfDayCount: number;
  lateMarkHalfDayLopDays: number;
  paidLeaveDays: number;
  presentDays: number;
  absentDays: number;
  lateMarkCount: number;
  notes: string;
  nonWorkingDayLopDays?: number;
  reportSnapshot?: Prisma.InputJsonValue;
};

const addUtcDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const getPayrollBusinessDateKey = (value: Date) => value.toISOString().slice(0, 10);

const getPayrollScheduleDaySnapshot = (
  resolution: {
    workSchedule: ReturnType<typeof formatWorkSchedule>;
  },
  businessDateKey: string
) =>
  attendanceUtils.getScheduleDaySnapshot(
    resolution as unknown as Parameters<typeof attendanceUtils.getScheduleDaySnapshot>[0],
    businessDateKey
  );

type PayrollScheduleResolutionSubject = {
  id: string;
  tenantId: string;
  departmentId: string | null;
  office: string | null;
};

type PayrollResolvedMonthScheduleAssignment = {
  id: string;
  assigneeType: 'employee' | 'department' | 'office' | 'tenant';
  assigneeId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  workSchedule: ReturnType<typeof formatWorkSchedule>;
};

type PayrollResolvedMonthScheduleContext = {
  resolution: {
    source: 'employee' | 'department' | 'office' | 'tenant';
    sourceLabel: string;
    assignmentId: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
    workSchedule: ReturnType<typeof formatWorkSchedule>;
  };
  scheduleDay: ReturnType<typeof getPayrollScheduleDaySnapshot>;
  holidayLookupKey: string;
};

const employeePayslipProfileSelect = Prisma.validator<Prisma.EmployeeSelect>()({
  id: true,
  displayName: true,
  employeeCode: true,
  joinDate: true,
  designation: true,
  office: true,
  department: {
    select: {
      name: true
    }
  },
  jobTitleRecord: {
    select: {
      title: true
    }
  },
  officeRecord: {
    select: {
      name: true
    }
  },
  statutoryDetails: {
    select: {
      panNumber: true,
      uanNumber: true,
      epsAccountNumber: true
    }
  },
  personalDetails: {
    select: {
      gender: true
    }
  },
  bankDetails: {
    select: {
      bankName: true,
      bankAccountNumber: true
    }
  },
  employeeBandRecord: {
    select: {
      id: true,
      code: true,
      name: true,
      gradeCode: true,
      gradeName: true,
      minSalary: true,
      maxSalary: true
    }
  }
});

type EmployeePayslipProfileRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeePayslipProfileSelect;
}>;

const ensureTenantAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const ensureTenantScope = (tenantId: string, session: TenantScopedSession) => {
  ensureTenantAdmin(session);

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Payroll');
  }
};

const createSalaryComponentSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40),
  componentType: z.enum(['earning', 'deduction']),
  calculationMode: z.enum(['fixed', 'formula', 'input_based']),
  inputBehavior: z.enum(['per_payroll', 'employee_recurring']).nullable().optional(),
  isTaxable: z.boolean().default(false),
  isProratable: z.boolean().default(false),
  isActive: z.boolean().default(true)
});

const updateSalaryComponentSchema = createSalaryComponentSchema.partial().extend({
  tenantId: z.string().min(1),
  componentId: z.string().min(1)
});

const salaryStructureComponentInputSchema = z.object({
  salaryComponentId: z.string().min(1),
  amountOrPercent: z.coerce.number(),
  valueMode: z.enum(['amount', 'percent']),
  sortOrder: z.coerce.number().int().min(0).default(0)
});

const createSalaryStructureSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(240).optional().nullable(),
  prorationMethod: z.enum(['calendar_days', 'working_days', 'fixed_30_days']).default('working_days'),
  isActive: z.boolean().default(true),
  components: z.array(salaryStructureComponentInputSchema).default([])
});

const updateSalaryStructureSchema = createSalaryStructureSchema.partial().extend({
  tenantId: z.string().min(1),
  structureId: z.string().min(1)
});

const recurringInputValueSchema = z.object({
  salaryComponentId: z.string().min(1),
  amount: z.coerce.number()
});

const assignEmployeeSalaryRecurringValuesSchema = z.array(recurringInputValueSchema).default([]);

const assignEmployeeSalaryStructureSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  salaryStructureId: z.string().min(1),
  effectiveFrom: z.string().trim().min(10),
  effectiveTo: z.string().trim().min(10).optional().nullable(),
  monthlyGross: z.coerce.number().positive(),
  monthlyCtc: z.coerce.number().positive().optional().nullable(),
  isActive: z.boolean().default(true),
  recurringInputValues: assignEmployeeSalaryRecurringValuesSchema
});

const reviseEmployeeSalaryAssignmentSchema = z.object({
  tenantId: z.string().min(1),
  assignmentId: z.string().min(1),
  effectiveEndMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  salaryStructureId: z.string().min(1),
  employeeBandId: z.string().min(1).optional().nullable(),
  monthlyGross: z.coerce.number().positive(),
  monthlyCtc: z.coerce.number().positive().optional().nullable(),
  recurringInputValues: assignEmployeeSalaryRecurringValuesSchema
});

const createPayrollPeriodSchema = z.object({
  tenantId: z.string().min(1),
  periodYear: z.coerce.number().int().min(2000).max(2100),
  periodMonth: z.coerce.number().int().min(1).max(12)
});

const createPayrollInputSchema = z.object({
  tenantId: z.string().min(1),
  payrollPeriodId: z.string().min(1),
  employeeId: z.string().min(1),
  inputType: z.string().trim().min(2).max(60),
  amountOrValue: z.coerce.number(),
  notes: z.string().trim().max(4000).optional().nullable()
});

/** Attendance summaries are stored as payroll inputs of this type; users may not write or delete them. */
const assertInputTypeNotReserved = (inputType: string) => {
  if (inputType === 'attendance_summary') {
    throw new ValidationError('This input type is reserved for attendance and cannot be changed here.');
  }
};

const deletePayrollInputSchema = z.object({
  tenantId: z.string().min(1),
  payrollPeriodId: z.string().min(1),
  employeeId: z.string().min(1),
  inputType: z.string().trim().min(2).max(60)
});

const formatPayrollPeriod = (period: {
  id: string;
  tenantId: string;
  periodLabel: string;
  periodYear: number;
  periodMonth: number;
  startDate: Date;
  endDate: Date;
  status: PayrollPeriodStatus;
  attendanceFrozenAt: Date | null;
  variableInputFrozenAt: Date | null;
  finalizedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    runs: number;
    payslips: number;
    inputs: number;
  };
}) => ({
  id: period.id,
  tenantId: period.tenantId,
  periodLabel: period.periodLabel,
  periodYear: period.periodYear,
  periodMonth: period.periodMonth,
  startDate: period.startDate.toISOString(),
  endDate: period.endDate.toISOString(),
  status: period.status,
  attendanceFrozenAt: period.attendanceFrozenAt?.toISOString() ?? null,
  variableInputFrozenAt: period.variableInputFrozenAt?.toISOString() ?? null,
  finalizedAt: period.finalizedAt?.toISOString() ?? null,
  createdAt: period.createdAt.toISOString(),
  updatedAt: period.updatedAt.toISOString(),
  counts: period._count ?? {
    runs: 0,
    payslips: 0,
    inputs: 0
  }
});

const formatSalaryComponent = (component: {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  componentType: 'earning' | 'deduction';
  calculationMode: 'fixed' | 'formula' | 'input_based';
  inputBehavior: 'per_payroll' | 'employee_recurring' | null;
  isTaxable: boolean;
  isProratable: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  ...component,
  createdAt: component.createdAt.toISOString(),
  updatedAt: component.updatedAt.toISOString()
});

const formatSalaryStructure = (structure: {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  prorationMethod: SalaryProrationMethod;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  components?: Array<{
    id: string;
    amountOrPercent: Prisma.Decimal;
    valueMode: 'amount' | 'percent';
    sortOrder: number;
    salaryComponent: {
      id: string;
      name: string;
      code: string;
      componentType: 'earning' | 'deduction';
      calculationMode: 'fixed' | 'formula' | 'input_based';
      inputBehavior: 'per_payroll' | 'employee_recurring' | null;
      isTaxable: boolean;
      isProratable: boolean;
      isActive: boolean;
    };
  }>;
}) => ({
  id: structure.id,
  tenantId: structure.tenantId,
  name: structure.name,
  description: structure.description,
  prorationMethod: structure.prorationMethod,
  isActive: structure.isActive,
  createdAt: structure.createdAt.toISOString(),
  updatedAt: structure.updatedAt.toISOString(),
  components:
    structure.components?.map((component) => ({
      id: component.id,
      amountOrPercent: toNumber(component.amountOrPercent),
      valueMode: component.valueMode,
      sortOrder: component.sortOrder,
      salaryComponent: component.salaryComponent
    })) ?? []
});

const formatAssignment = (assignment: {
  id: string;
  tenantId: string;
  employeeId: string;
  salaryStructureId: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  monthlyGross: Prisma.Decimal;
  monthlyCtc: Prisma.Decimal | null;
  isActive: boolean;
  supersedesAssignmentId: string | null;
  bandSnapshotJson: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  salaryStructure?: {
    id: string;
    name: string;
    description: string | null;
    prorationMethod: SalaryProrationMethod;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    components?: Array<{
      id: string;
      amountOrPercent: Prisma.Decimal;
      valueMode: 'amount' | 'percent';
      sortOrder: number;
      salaryComponent: {
        id: string;
        name: string;
        code: string;
        componentType: 'earning' | 'deduction';
        calculationMode: 'fixed' | 'formula' | 'input_based';
        inputBehavior: 'per_payroll' | 'employee_recurring' | null;
        isTaxable: boolean;
        isProratable: boolean;
        isActive: boolean;
      };
    }>;
  };
  recurringInputValues?: Array<{
    id: string;
    salaryComponentId: string;
    amount: Prisma.Decimal;
    createdAt: Date;
    updatedAt: Date;
  }>;
}) => ({
  id: assignment.id,
  tenantId: assignment.tenantId,
  employeeId: assignment.employeeId,
  salaryStructureId: assignment.salaryStructureId,
  effectiveFrom: assignment.effectiveFrom.toISOString().slice(0, 10),
  effectiveTo: assignment.effectiveTo?.toISOString().slice(0, 10) ?? null,
  monthlyGross: toNumber(assignment.monthlyGross),
  monthlyCtc: assignment.monthlyCtc ? toNumber(assignment.monthlyCtc) : null,
  isActive: assignment.isActive,
  supersedesAssignmentId: assignment.supersedesAssignmentId,
  bandSnapshot: assignment.bandSnapshotJson as SalaryAssignmentBandSnapshot | null,
  createdAt: assignment.createdAt.toISOString(),
  updatedAt: assignment.updatedAt.toISOString(),
  salaryStructure:
    assignment.salaryStructure
      ? {
          ...assignment.salaryStructure,
          createdAt: assignment.salaryStructure.createdAt.toISOString(),
          updatedAt: assignment.salaryStructure.updatedAt.toISOString(),
          components:
            assignment.salaryStructure.components?.map((component) => ({
              id: component.id,
              amountOrPercent: toNumber(component.amountOrPercent),
              valueMode: component.valueMode,
              sortOrder: component.sortOrder,
              salaryComponent: component.salaryComponent
            })) ?? []
        }
      : null,
  recurringInputValues:
    assignment.recurringInputValues?.map((value) => ({
      id: value.id,
      salaryComponentId: value.salaryComponentId,
      amount: toNumber(value.amount),
      createdAt: value.createdAt.toISOString(),
      updatedAt: value.updatedAt.toISOString()
    })) ?? []
});

const resolveSalaryComponentInputBehavior = (input: {
  calculationMode?: 'fixed' | 'formula' | 'input_based';
  inputBehavior?: 'per_payroll' | 'employee_recurring' | null;
  existingCalculationMode?: 'fixed' | 'formula' | 'input_based';
  existingInputBehavior?: 'per_payroll' | 'employee_recurring' | null;
}) => {
  const calculationMode = input.calculationMode ?? input.existingCalculationMode;
  const resolvedInputBehavior =
    input.inputBehavior === undefined ? input.existingInputBehavior ?? null : input.inputBehavior;

  if (calculationMode === 'input_based') {
    if (resolvedInputBehavior == null) {
      throw new ValidationError('Input based salary components require an input behavior');
    }

    return resolvedInputBehavior;
  }

  if (input.inputBehavior != null) {
    throw new ValidationError('Only input based salary components can define input behavior');
  }

  return null;
};

const getStructureRecurringComponents = (structure: {
  components?: Array<{
    salaryComponent: {
      id: string;
      componentType: 'earning' | 'deduction';
      calculationMode: 'fixed' | 'formula' | 'input_based';
      inputBehavior: 'per_payroll' | 'employee_recurring' | null;
      isActive: boolean;
    };
  }>;
}) =>
  (structure.components ?? []).filter(
    (component) =>
      component.salaryComponent.isActive &&
      component.salaryComponent.calculationMode === 'input_based' &&
      component.salaryComponent.inputBehavior === 'employee_recurring'
  );

const formatPayrollInput = (input: {
  id: string;
  tenantId: string;
  payrollPeriodId: string;
  employeeId: string;
  employee?: {
    displayName: string;
    employeeCode: string | null;
  };
  inputType: string;
  amountOrValue: Prisma.Decimal;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: input.id,
  tenantId: input.tenantId,
  payrollPeriodId: input.payrollPeriodId,
  employeeId: input.employeeId,
  employeeName: input.employee?.displayName ?? null,
  employeeCode: input.employee?.employeeCode ?? null,
  inputType: input.inputType,
  amountOrValue: toNumber(input.amountOrValue),
  notes: input.notes,
  createdAt: input.createdAt.toISOString(),
  updatedAt: input.updatedAt.toISOString()
});

const parseFrozenAttendanceSummaryNotes = (notes: string | null) => {
  if (!notes) {
    return null;
  }

  try {
    const parsed = JSON.parse(notes) as {
      employeeId: string;
      employeeName: string;
      employeeCode: string | null;
      monthDays: number;
      workingDays: number;
      offDays?: number;
      payableDays: number;
      lopDays: number;
      calendarDays?: number;
      scheduledWorkingDays?: number;
      fullPeriodScheduledWorkingDays?: number;
      workingDayPayableDays?: number;
      workingDayLopDays?: number;
      calendarDayPayableDays?: number;
      calendarDayLopDays?: number;
      employmentWindowStart?: string;
      employmentWindowEnd?: string;
      employmentWindowCalendarDays?: number;
      preJoiningNonServiceDays?: number;
      salaryEligibleCalendarDays?: number;
      salaryEligibleWorkingDays?: number;
      weeklyOffDays?: number;
      joiningAdjustmentDays?: number;
      exitAdjustmentDays?: number;
      halfDayDays: number;
      halfDayCount?: number;
      lateMarkHalfDayLopDays?: number;
      paidLeaveDays: number;
      presentDays: number;
      absentDays: number;
      holidayDays: number;
      lateMarkCount?: number;
      notes: string;
    };

    return {
      ...parsed,
      halfDayDays: parsed.halfDayDays,
      halfDayCount: parsed.halfDayCount ?? Math.round(parsed.halfDayDays * 2),
      lateMarkHalfDayLopDays: parsed.lateMarkHalfDayLopDays ?? 0,
      lateMarkCount: parsed.lateMarkCount ?? 0
    };
  } catch {
    return null;
  }
};

const getPayrollOffDaysForEmployee = async (
  employee: PayrollScheduleResolutionSubject,
  periodStart: Date,
  periodEnd: Date
) => {
  const scheduleContextMap = await resolvePayrollMonthScheduleContextMap(
    employee,
    periodStart,
    periodEnd,
    periodStart,
    periodEnd
  ).catch(() => null);

  if (!scheduleContextMap) {
    return 0;
  }

  let offDays = 0;

  for (
    let cursor = periodStart;
    cursor <= periodEnd;
    cursor = addUtcDays(cursor, 1)
  ) {
    const businessDateKey = getPayrollBusinessDateKey(cursor);
    const scheduleContext = scheduleContextMap.get(businessDateKey);
    if (scheduleContext && !scheduleContext.scheduleDay.enabled) {
      offDays += 1;
    }
  }

  return offDays;
};

const normalizeCode = (value: string) =>
  value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '_');

const normalizeDateInput = (value: string, label: string) => {
  const normalized = value.trim().slice(0, 10);
  const date = new Date(`${normalized}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`${label} must be a valid date`);
  }

  return date;
};

const ensurePeriodMutable = (status: PayrollPeriodStatus) => {
  if (status === 'finalized') {
    throw new ConflictError('Finalized payroll period is locked');
  }
};

const ensureAttendanceSummaryRefreshable = (status: PayrollPeriodStatus) => {
  ensurePeriodMutable(status);

  if (status === 'input_frozen' || status === 'draft_calculated') {
    throw new ConflictError('Attendance summary can only be recalculated before payroll inputs are frozen');
  }
};

const getMonthDateRange = (year: number, month: number) => {
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 0));
  return { startDate, endDate };
};

const getSalaryRevisionDates = (effectiveEndMonth: string) => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(effectiveEndMonth);

  if (!match) {
    throw new ValidationError('Effective ending month must use YYYY-MM format');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (year < 2000 || year > 2100) {
    throw new ValidationError('Effective ending month must be between 2000 and 2100');
  }

  return {
    previousEffectiveTo: new Date(Date.UTC(year, month, 0)),
    newEffectiveFrom: new Date(Date.UTC(year, month, 1))
  };
};

const getPayrollPeriodForMonth = async (tenantId: string, periodYear: number, periodMonth: number) =>
  prisma.payrollPeriod.findFirst({
    where: {
      tenantId,
      periodYear,
      periodMonth
    }
  });

const createPayrollPeriodRecord = async (input: {
  tenantId: string;
  periodYear: number;
  periodMonth: number;
}) => {
  const { startDate, endDate } = getMonthDateRange(input.periodYear, input.periodMonth);
  const periodLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(startDate);

  return prisma.payrollPeriod.create({
    data: {
      tenantId: input.tenantId,
      periodLabel,
      periodYear: input.periodYear,
      periodMonth: input.periodMonth,
      startDate,
      endDate,
      status: 'open'
    }
  });
};

const getOrCreatePayrollPeriodForMonth = async (input: {
  tenantId: string;
  periodYear: number;
  periodMonth: number;
}) => {
  const existing = await getPayrollPeriodForMonth(input.tenantId, input.periodYear, input.periodMonth);
  if (existing) {
    return existing;
  }

  return createPayrollPeriodRecord(input);
};

const AUDIT_ENTITY_KEYS: Array<[string, string]> = [
  ['runId', 'payroll_run'],
  ['assignmentId', 'salary_assignment'],
  ['componentId', 'salary_component'],
  ['structureId', 'salary_structure'],
  ['inputId', 'payroll_input'],
  ['periodId', 'payroll_period']
];

/**
 * Records a payroll audit event: written to the log and saved in the audit table. `before` and
 * `after` in the payload are saved as the old and new values. Saving never fails the action.
 */
const logAuditEvent = async (
  message: string,
  payload: Record<string, unknown>,
  session?: TenantScopedSession,
  /** Inside a transaction: the entry is saved with the change, and a failure fails the change. */
  transaction?: Prisma.TransactionClient
) => {
  const { before, after, ...details } = payload;

  logger.info({
    service: 'payroll-management',
    auditEvent: true,
    message,
    ...details
  });

  const tenantId = (details.tenantId as string | undefined) ?? session?.tenantId;

  if (!session || !tenantId) {
    return;
  }

  const entity = AUDIT_ENTITY_KEYS.find(([key]) => typeof details[key] === 'string');

  const saveEntry = () =>
    writeAuditEvent(transaction ?? prisma, {
      tenantId,
      module: 'payroll',
      action: message
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, ''),
      entityType: entity?.[1] ?? 'payroll',
      entityId: entity ? (details[entity[0]] as string) : tenantId,
      summary: message.charAt(0).toUpperCase() + message.slice(1),
      actor: { userId: session.userId, membershipId: session.membershipId, role: session.role },
      beforeData: before,
      afterData: after,
      metadata: details
    });

  if (transaction) {
    // A failed insert would leave the transaction unusable anyway, so it is not swallowed here.
    await saveEntry();
    return;
  }

  try {
    await saveEntry();
  } catch (error) {
    logger.warn({
      service: 'payroll-management',
      event: 'audit-save-failed',
      tenantId,
      message: error instanceof Error ? error.message : String(error)
    });
  }
};

const getPayrollPeriodOrThrow = async (periodId: string, tenantId: string) => {
  const period = await prisma.payrollPeriod.findFirst({
    where: {
      id: periodId,
      tenantId
    }
  });

  if (!period) {
    throw new NotFoundError('Payroll period', periodId);
  }

  return period;
};

const getPayrollRunOrThrow = async (runId: string, tenantId: string) => {
  const run = await prisma.payrollRun.findFirst({
    where: {
      id: runId,
      tenantId
    }
  });

  if (!run) {
    throw new NotFoundError('Payroll run', runId);
  }

  return run;
};

const getDayOverlapCount = (rangeStart: Date, rangeEnd: Date, periodStart: Date, periodEnd: Date) => {
  const start = rangeStart > periodStart ? rangeStart : periodStart;
  const end = rangeEnd < periodEnd ? rangeEnd : periodEnd;

  if (end < start) {
    return 0;
  }

  const millisecondsPerDay = 1000 * 60 * 60 * 24;
  return Math.floor((end.getTime() - start.getTime()) / millisecondsPerDay) + 1;
};

const buildPayrollScheduleResolutionLayers = (
  employee: PayrollScheduleResolutionSubject,
  officeId: string | null
) => [
  { assigneeType: 'employee' as const, assigneeId: employee.id, label: 'Employee override' },
  { assigneeType: 'department' as const, assigneeId: employee.departmentId, label: 'Department assignment' },
  { assigneeType: 'office' as const, assigneeId: officeId, label: 'Office assignment' },
  { assigneeType: 'tenant' as const, assigneeId: null, label: 'Tenant default schedule' }
];

const resolvePayrollScheduleResolutionForDate = ({
  targetDate,
  layers,
  assignments,
  fallbackResolution
}: {
  targetDate: Date;
  layers: ReturnType<typeof buildPayrollScheduleResolutionLayers>;
  assignments: PayrollResolvedMonthScheduleAssignment[];
  fallbackResolution: PayrollResolvedMonthScheduleContext['resolution'] | null;
}) => {
  for (const layer of layers) {
    if (layer.assigneeType !== 'tenant' && !layer.assigneeId) {
      continue;
    }

    const assignment = assignments.find(
      (currentAssignment) =>
        currentAssignment.assigneeType === layer.assigneeType &&
        currentAssignment.assigneeId === layer.assigneeId &&
        currentAssignment.effectiveFrom <= targetDate &&
        (!currentAssignment.effectiveTo || currentAssignment.effectiveTo >= targetDate)
    );

    if (assignment) {
      return {
        source: layer.assigneeType,
        sourceLabel: layer.label,
        assignmentId: assignment.id,
        effectiveFrom: assignment.effectiveFrom.toISOString(),
        effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
        workSchedule: assignment.workSchedule
      } satisfies PayrollResolvedMonthScheduleContext['resolution'];
    }
  }

  return fallbackResolution;
};

const resolvePayrollMonthScheduleContextMap = async (
  employee: PayrollScheduleResolutionSubject,
  monthCursorStart: Date,
  monthCursorEnd: Date,
  monthQueryStart: Date,
  monthQueryEnd: Date
): Promise<Map<string, PayrollResolvedMonthScheduleContext> | null> => {
  const office = employee.office
    ? await prisma.office.findFirst({
        where: {
          tenantId: employee.tenantId,
          name: {
            equals: employee.office,
            mode: 'insensitive'
          }
        },
        select: {
          id: true
        }
      })
    : null;

  const [assignmentRows, defaultSchedule] = await Promise.all([
    prisma.workScheduleAssignment.findMany({
      where: {
        tenantId: employee.tenantId,
        AND: [
          {
            OR: [
              {
                assigneeType: 'employee',
                assigneeId: employee.id
              },
              ...(employee.departmentId
                ? [
                    {
                      assigneeType: 'department' as const,
                      assigneeId: employee.departmentId
                    }
                  ]
                : []),
              ...(office
                ? [
                    {
                      assigneeType: 'office' as const,
                      assigneeId: office.id
                    }
                  ]
                : []),
              {
                assigneeType: 'tenant',
                assigneeId: null
              }
            ]
          },
          {
            effectiveFrom: {
              lte: monthQueryEnd
            }
          },
          {
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: monthQueryStart } }]
          }
        ],
        workSchedule: {
          status: 'active'
        }
      },
      include: {
        workSchedule: {
          include: {
            days: {
              include: {
                occurrences: true,
                breaks: { orderBy: { sortOrder: 'asc' } }
              }
            }
          }
        }
      },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]
    }),
    prisma.workSchedule.findFirst({
      where: {
        tenantId: employee.tenantId,
        isDefault: true,
        status: 'active'
      },
      include: {
        days: {
          include: {
            occurrences: true,
            breaks: { orderBy: { sortOrder: 'asc' } }
          }
        }
      }
    })
  ]);

  const layers = buildPayrollScheduleResolutionLayers(employee, office?.id ?? null);
  const assignments = assignmentRows
    .filter((assignment) => assignment.assigneeType !== 'office' || assignment.assigneeId === office?.id)
    .map((assignment) => ({
      id: assignment.id,
      assigneeType: assignment.assigneeType,
      assigneeId: assignment.assigneeId,
      effectiveFrom: assignment.effectiveFrom,
      effectiveTo: assignment.effectiveTo,
      workSchedule: formatWorkSchedule(assignment.workSchedule)
    }));

  const fallbackResolution: PayrollResolvedMonthScheduleContext['resolution'] | null = defaultSchedule
    ? {
        source: 'tenant',
        sourceLabel: 'Tenant default schedule',
        assignmentId: null,
        effectiveFrom: defaultSchedule.effectiveFrom.toISOString(),
        effectiveTo: null,
        workSchedule: formatWorkSchedule(defaultSchedule)
      }
    : null;

  const scheduleContextByDateKey = new Map<string, PayrollResolvedMonthScheduleContext>();

  for (
    let cursor = monthCursorStart;
    cursor <= monthCursorEnd;
    cursor = addUtcDays(cursor, 1)
  ) {
    const businessDateKey = getPayrollBusinessDateKey(cursor);
    const resolution = resolvePayrollScheduleResolutionForDate({
      targetDate: cursor,
      layers,
      assignments,
      fallbackResolution
    });

    if (!resolution) {
      return null;
    }

    scheduleContextByDateKey.set(businessDateKey, {
      resolution,
      scheduleDay: getPayrollScheduleDaySnapshot(resolution, businessDateKey),
      holidayLookupKey: businessDateKey
    });
  }

  return scheduleContextByDateKey;
};

const calculateFrozenAttendanceSummary = (input: {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  monthDays: number;
  workingDays: number;
  fullPeriodScheduledWorkingDays?: number;
  offDays: number;
  employmentWindowStart?: string;
  employmentWindowEnd?: string;
  employmentWindowCalendarDays?: number;
  joiningAdjustmentDays?: number;
  exitAdjustmentDays?: number;
  presentDays: number;
  halfDayDays: number;
  paidLeaveDays: number;
  holidayDays: number;
  lateMarkCount: number;
  periodLabel: string;
  lateMarkHalfDayLopDays?: number;
  workingDayLopDays?: number;
  nonWorkingDayLopDays?: number;
  absentDays?: number;
}): FrozenAttendanceSummary => {
  const roundedPresentDays = Number(input.presentDays.toFixed(2));
  const roundedHalfDayDays = Number(input.halfDayDays.toFixed(2));
  const roundedHalfDayCount = Math.round(roundedHalfDayDays * 2);
  const roundedLateMarkHalfDayLopDays = Number((input.lateMarkHalfDayLopDays ?? 0).toFixed(2));
  const roundedPaidLeaveDays = Number(input.paidLeaveDays.toFixed(2));
  const roundedHolidayDays = Number(input.holidayDays.toFixed(2));
  const roundedJoiningAdjustmentDays = Number((input.joiningAdjustmentDays ?? 0).toFixed(2));
  const roundedExitAdjustmentDays = Number((input.exitAdjustmentDays ?? 0).toFixed(2));
  const employmentWindowCalendarDays = Math.max(
    0,
    input.employmentWindowCalendarDays ??
      input.monthDays - roundedJoiningAdjustmentDays - roundedExitAdjustmentDays
  );
  const workingDayPayableDays = Math.max(
    0,
    Number(
      Math.min(
        input.workingDays,
        roundedPresentDays +
          roundedHalfDayDays +
          roundedLateMarkHalfDayLopDays +
          roundedPaidLeaveDays
      ).toFixed(2)
    )
  );
  const workingDayLopDays = Math.max(0, Number((input.workingDayLopDays ?? input.workingDays - workingDayPayableDays).toFixed(2)));
  const nonWorkingDayLopDays = Math.max(0, Number((input.nonWorkingDayLopDays ?? 0).toFixed(2)));
  const totalLopDays = Number((workingDayLopDays + nonWorkingDayLopDays).toFixed(2));
  const scheduledWorkingDays = Math.max(0, Number((input.workingDays + roundedHolidayDays).toFixed(2)));
  const fullPeriodScheduledWorkingDays = Math.max(
    scheduledWorkingDays,
    Number((input.fullPeriodScheduledWorkingDays ?? scheduledWorkingDays).toFixed(2))
  );
  const calendarDayLopDays = Math.max(
    0,
    Number((totalLopDays + roundedExitAdjustmentDays).toFixed(2))
  );
  const calendarDayPayableDays = Math.max(
    0,
    Number((employmentWindowCalendarDays - totalLopDays).toFixed(2))
  );
  const salaryEligibleWorkingDays = Math.max(
    0,
    Number(Math.min(fullPeriodScheduledWorkingDays, workingDayPayableDays + roundedHolidayDays).toFixed(2))
  );
  const absentDays = input.absentDays ?? workingDayLopDays;
  const payableDays = workingDayPayableDays;

  return {
    employeeId: input.employeeId,
    employeeName: input.employeeName,
    employeeCode: input.employeeCode,
    monthDays: input.monthDays,
    calendarDays: input.monthDays,
    scheduledWorkingDays,
    fullPeriodScheduledWorkingDays,
    workingDays: input.workingDays,
    offDays: input.offDays,
    weeklyOffDays: input.offDays,
    holidayDays: roundedHolidayDays,
    payableDays,
    lopDays: totalLopDays,
    nonWorkingDayLopDays,
    workingDayPayableDays,
    workingDayLopDays,
    calendarDayPayableDays,
    calendarDayLopDays,
    employmentWindowStart: input.employmentWindowStart ?? '',
    employmentWindowEnd: input.employmentWindowEnd ?? '',
    employmentWindowCalendarDays,
    preJoiningNonServiceDays: roundedJoiningAdjustmentDays,
    salaryEligibleCalendarDays: calendarDayPayableDays,
    salaryEligibleWorkingDays,
    joiningAdjustmentDays: roundedJoiningAdjustmentDays,
    exitAdjustmentDays: roundedExitAdjustmentDays,
    halfDayDays: roundedHalfDayDays,
    halfDayCount: roundedHalfDayCount,
    lateMarkHalfDayLopDays: roundedLateMarkHalfDayLopDays,
    paidLeaveDays: roundedPaidLeaveDays,
    presentDays: roundedPresentDays,
    absentDays,
    lateMarkCount: input.lateMarkCount,
    notes: `Frozen from attendance, approved leave, holidays, and resolved work schedule off-days for ${input.periodLabel}. Regular half-day and short-day attendance are weighted at 0.5 for payroll and tracked separately from half-day late-mark LOP penalties. Attendance LOP is limited to the employment window; pre-joining non-service days are retained separately for joining proration.`
  };
};

const calculateLossOfPayDeductionBase = (
  lines: Array<{
    componentType: 'earning' | 'deduction';
    calculationMode: 'fixed' | 'formula' | 'input_based';
    creditedAmount: number;
    prorateForLossOfPay: boolean;
  }>
) =>
  Number(
    lines
      .filter(
        (line) =>
          line.componentType === 'earning' &&
          line.calculationMode !== 'input_based' &&
          line.prorateForLossOfPay
      )
      .reduce((total, line) => total + Math.max(0, line.creditedAmount), 0)
      .toFixed(2)
  );

type PayrollComponentProrationResult = {
  prorationMethod: SalaryProrationMethod;
  monthlyAmount: number;
  lopDays: number;
  divisor: number;
  lopDeduction: number;
  salaryEligibleDays: number;
  joiningProrationApplied: boolean;
  creditedAmount: number;
};

const calculatePayrollComponentProration = (input: {
  monthlyAmount: number;
  componentType: 'earning' | 'deduction';
  isProratable: boolean;
  prorationMethod: SalaryProrationMethod;
  attendanceSummary: FrozenAttendanceSummary;
}): PayrollComponentProrationResult => {
  const monthlyAmount = Number(input.monthlyAmount.toFixed(2));

  if (!input.isProratable || input.componentType !== 'earning') {
    return {
      prorationMethod: input.prorationMethod,
      monthlyAmount,
      lopDays: 0,
      divisor: 0,
      lopDeduction: 0,
      salaryEligibleDays: 0,
      joiningProrationApplied: false,
      creditedAmount: monthlyAmount
    };
  }

  const joiningProrationApplied =
    (input.attendanceSummary.preJoiningNonServiceDays ??
      input.attendanceSummary.joiningAdjustmentDays ??
      0) > 0;
  const lopDays =
    input.prorationMethod === 'working_days'
      ? input.attendanceSummary.workingDayLopDays
      : input.attendanceSummary.calendarDayLopDays;
  const divisor =
    input.prorationMethod === 'calendar_days'
      ? input.attendanceSummary.calendarDays
      : input.prorationMethod === 'working_days'
        ? input.attendanceSummary.fullPeriodScheduledWorkingDays ??
          input.attendanceSummary.scheduledWorkingDays
        : 30;
  const salaryEligibleDays =
    input.prorationMethod === 'working_days'
      ? input.attendanceSummary.salaryEligibleWorkingDays ??
        input.attendanceSummary.workingDayPayableDays + input.attendanceSummary.holidayDays
      : input.attendanceSummary.salaryEligibleCalendarDays ??
        input.attendanceSummary.calendarDayPayableDays;
  const creditedAmount = joiningProrationApplied
    ? Number(
        Math.min(
          Math.max(0, monthlyAmount),
          divisor > 0 ? Math.max(0, monthlyAmount * (salaryEligibleDays / divisor)) : 0
        ).toFixed(2)
      )
    : Number(
        Math.max(
          0,
          monthlyAmount - (divisor > 0 ? monthlyAmount * (lopDays / divisor) : 0)
        ).toFixed(2)
      );
  const lopDeduction = Number(Math.max(0, monthlyAmount - creditedAmount).toFixed(2));

  return {
    prorationMethod: input.prorationMethod,
    monthlyAmount,
    lopDays: Number(lopDays.toFixed(2)),
    divisor,
    lopDeduction,
    salaryEligibleDays: Number(salaryEligibleDays.toFixed(2)),
    joiningProrationApplied,
    creditedAmount
  };
};

type PayrollAttendanceDayRecord = {
  businessDateKey: string;
  timezone: string;
  isHoliday: boolean;
  sessions: Array<{
    loginAt: Date;
    logoutAt: Date | null;
    breaks: Array<{
      breakStartAt: Date;
      breakEndAt: Date | null;
    }>;
  }>;
};

const getPayrollAttendanceDayBreakdown = (
  day: PayrollAttendanceDayRecord,
  scheduleContext: {
    resolution: {
      workSchedule: ReturnType<typeof formatWorkSchedule>;
    };
    scheduleDay: ReturnType<typeof attendanceUtils.getScheduleDaySnapshot>;
  },
  referenceNow: Date
) => {
  const attendanceState = attendanceUtils.buildAttendanceState(
    day as unknown as Parameters<typeof attendanceUtils.buildAttendanceState>[0],
    referenceNow
  );
  const classification = attendanceUtils.classifyAttendanceDayResult({
    totalWorkedMinutes: attendanceState.totalWorkedMinutes,
    totalBreakMinutes: attendanceState.totalBreakMinutes,
    scheduleDay: scheduleContext.scheduleDay
  });

  if (classification.dayResult === 'full_day') {
    return {
      presentDays: 1,
      halfDayDays: 0,
      lateMarkHalfDayLopDays: 0,
      dayResult: classification.dayResult
    };
  }

  if (classification.dayResult === 'half_day' || classification.dayResult === 'short_day') {
    return {
      presentDays: 0,
      halfDayDays: 0.5,
      lateMarkHalfDayLopDays: 0,
      dayResult: classification.dayResult
    };
  }

  return {
    presentDays: 0,
    halfDayDays: 0,
    lateMarkHalfDayLopDays: 0,
    dayResult: classification.dayResult
  };
};

const getPayrollAttendanceDayValue = (
  day: PayrollAttendanceDayRecord,
  scheduleContext: {
    resolution: {
      workSchedule: ReturnType<typeof formatWorkSchedule>;
    };
    scheduleDay: ReturnType<typeof attendanceUtils.getScheduleDaySnapshot>;
  },
  referenceNow: Date
) => {
  const breakdown = getPayrollAttendanceDayBreakdown(day, scheduleContext, referenceNow);
  return breakdown.presentDays + breakdown.halfDayDays;
};

type PayrollReportRow = Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>['rows'][number];

const buildFrozenAttendanceSummaryFromReport = (
  row: PayrollReportRow,
  period: { startDate: Date; endDate: Date; periodLabel: string }
): FrozenAttendanceSummary => {
  const start = new Date(row.employmentWindowStart + 'T00:00:00.000Z');
  const end = new Date(row.employmentWindowEnd + 'T00:00:00.000Z');
  const summary = calculateFrozenAttendanceSummary({
    employeeId: row.employeeId, employeeName: row.displayName, employeeCode: row.employeeCode,
    monthDays: getDayOverlapCount(period.startDate, period.endDate, period.startDate, period.endDate),
    ...row.accounting,
    fullPeriodScheduledWorkingDays: row.fullPeriodScheduledWorkingDays,
    employmentWindowStart: start.toISOString(), employmentWindowEnd: end.toISOString(),
    employmentWindowCalendarDays: getDayOverlapCount(start, end, period.startDate, period.endDate),
    joiningAdjustmentDays: getDayOverlapCount(period.startDate, addUtcDays(start, -1), period.startDate, period.endDate),
    exitAdjustmentDays: getDayOverlapCount(addUtcDays(end, 1), period.endDate, period.startDate, period.endDate),
    lateMarkCount: row.summary.lateMarkCount, periodLabel: period.periodLabel
  });
  // The daily grid is not copied into payroll: it stays in the saved attendance report.
  return { ...summary, halfDayCount: row.accounting.halfDayCount };
};

const getEffectiveAssignment = async (
  tenantId: string,
  employeeId: string,
  effectiveDate: Date
) =>
  prisma.employeeSalaryAssignment.findFirst({
    where: {
      tenantId,
      employeeId,
      isActive: true,
      effectiveFrom: {
        lte: effectiveDate
      },
      OR: [
        {
          effectiveTo: null
        },
        {
          effectiveTo: {
            gte: effectiveDate
          }
        }
      ]
    },
    include: {
      salaryStructure: {
        include: {
          components: {
            include: {
              salaryComponent: true
            },
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      },
      recurringInputValues: {
        orderBy: {
          salaryComponentId: 'asc'
        }
      }
    },
    orderBy: {
      effectiveFrom: 'desc'
    }
  });

const buildPayslipFileBuffer = (input: {
  companyName: string;
  companyAddressLines: string[];
  employeeName: string;
  employeeCode: string | null;
  periodLabel: string;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  lines: Array<Record<string, unknown>>;
}) =>
  Buffer.from(
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        companyName: input.companyName,
        companyAddressLines: input.companyAddressLines,
        employeeName: input.employeeName,
        employeeCode: input.employeeCode,
        periodLabel: input.periodLabel,
        grossEarnings: input.grossEarnings,
        totalDeductions: input.totalDeductions,
        netPay: input.netPay,
        lines: input.lines
      },
      null,
      2
    ),
    'utf8'
  );

export const listSalaryComponents = async (tenantId: string, session: TenantScopedSession) => {
  ensureTenantScope(tenantId, session);

  const components = await prisma.salaryComponent.findMany({
    where: {
      tenantId
    },
    orderBy: [{ componentType: 'asc' }, { name: 'asc' }]
  });

  return components.map(formatSalaryComponent);
};

export const createSalaryComponent = async (
  input: z.input<typeof createSalaryComponentSchema>,
  session: TenantScopedSession
) => {
  const parsed = createSalaryComponentSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const name = parsed.name.trim();
  const code = normalizeCode(parsed.code);
  const existingComponent = await prisma.salaryComponent.findFirst({
    where: {
      tenantId: parsed.tenantId,
      OR: [{ code }, { name }]
    },
    select: {
      name: true,
      code: true
    }
  });

  if (existingComponent?.code === code) {
    throw new ConflictError('A payroll component with this code already exists');
  }

  if (existingComponent?.name === name) {
    throw new ConflictError('A payroll component with this name already exists');
  }

  const inputBehavior = resolveSalaryComponentInputBehavior({
    calculationMode: parsed.calculationMode,
    inputBehavior: parsed.inputBehavior
  });

  let component;

  try {
    component = await prisma.salaryComponent.create({
      data: {
        tenantId: parsed.tenantId,
        name,
        code,
        componentType: parsed.componentType,
        calculationMode: parsed.calculationMode,
        inputBehavior,
        isTaxable: parsed.isTaxable,
        isProratable: parsed.isProratable,
        isActive: parsed.isActive
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('A payroll component with this name or code already exists');
    }

    throw error;
  }

  await logAuditEvent('salary component created', {
    tenantId: parsed.tenantId,
    membershipId: session.membershipId,
    componentId: component.id,
    componentCode: component.code
  }, session);

  return formatSalaryComponent(component);
};

export const updateSalaryComponent = async (
  input: z.input<typeof updateSalaryComponentSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateSalaryComponentSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const existing = await prisma.salaryComponent.findFirst({
    where: {
      id: parsed.componentId,
      tenantId: parsed.tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError('Salary component', parsed.componentId);
  }

  const inputBehavior = resolveSalaryComponentInputBehavior({
    calculationMode: parsed.calculationMode ?? existing.calculationMode,
    inputBehavior: parsed.inputBehavior,
    existingCalculationMode: existing.calculationMode,
    existingInputBehavior: existing.inputBehavior
  });

  const component = await prisma.salaryComponent.update({
    where: {
      id: existing.id
    },
    data: {
      name: parsed.name?.trim(),
      code: parsed.code ? normalizeCode(parsed.code) : undefined,
      componentType: parsed.componentType,
      calculationMode: parsed.calculationMode,
      inputBehavior,
      isTaxable: parsed.isTaxable,
      isProratable: parsed.isProratable,
      isActive: parsed.isActive
    }
  });

  await logAuditEvent('salary component updated', {
    tenantId: parsed.tenantId,
    membershipId: session.membershipId,
    componentId: component.id,
    componentCode: component.code
  }, session);

  return formatSalaryComponent(component);
};

export const deleteSalaryComponent = async (
  componentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantScope(tenantId, session);

  const existing = await prisma.salaryComponent.findFirst({
    where: {
      id: componentId,
      tenantId
    },
    select: {
      id: true,
      name: true
    }
  });

  if (!existing) {
    throw new NotFoundError('Salary component', componentId);
  }

  const linkedStructureCount = await prisma.salaryStructureComponent.count({
    where: {
      salaryComponentId: existing.id
    }
  });

  const linkedRecurringValueCount = await prisma.employeeSalaryAssignmentRecurringValue.count({
    where: {
      salaryComponentId: existing.id
    }
  });

  if (linkedStructureCount > 0 || linkedRecurringValueCount > 0) {
    throw new ConflictError('Salary component is used in one or more salary structures or assignment recurring values');
  }

  await prisma.salaryComponent.delete({
    where: {
      id: existing.id
    }
  });

  await logAuditEvent('salary component deleted', {
    componentId: existing.id,
    componentName: existing.name,
    tenantId,
    actorMembershipId: session.membershipId
  }, session);
};

export const listSalaryStructures = async (tenantId: string, session: TenantScopedSession) => {
  ensureTenantScope(tenantId, session);

  const structures = await prisma.salaryStructure.findMany({
    where: {
      tenantId
    },
    include: {
      components: {
        include: {
          salaryComponent: true
        },
        orderBy: {
          sortOrder: 'asc'
        }
      }
    },
    orderBy: {
      name: 'asc'
    }
  });

  return structures.map(formatSalaryStructure);
};

export const createSalaryStructure = async (
  input: z.input<typeof createSalaryStructureSchema>,
  session: TenantScopedSession
) => {
  const parsed = createSalaryStructureSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const componentIds = parsed.components.map((component) => component.salaryComponentId);
  const availableComponents = await prisma.salaryComponent.findMany({
    where: {
      tenantId: parsed.tenantId,
      id: {
        in: componentIds
      }
    },
    select: {
      id: true
    }
  });

  if (availableComponents.length !== componentIds.length) {
    throw new ValidationError('One or more salary structure components are invalid');
  }

  const structure = await prisma.salaryStructure.create({
    data: {
      tenantId: parsed.tenantId,
      name: parsed.name.trim(),
      description: parsed.description?.trim() || null,
      prorationMethod: parsed.prorationMethod,
      isActive: parsed.isActive,
      components: {
        create: parsed.components.map((component) => ({
          salaryComponentId: component.salaryComponentId,
          amountOrPercent: decimal(component.amountOrPercent),
          valueMode: component.valueMode,
          sortOrder: component.sortOrder
        }))
      }
    },
    include: {
      components: {
        include: {
          salaryComponent: true
        },
        orderBy: {
          sortOrder: 'asc'
        }
      }
    }
  });

  await logAuditEvent(
    'salary structure created',
    {
      tenantId: parsed.tenantId,
      structureId: structure.id,
      structureName: structure.name,
      membershipId: session.membershipId,
      after: { name: structure.name, componentCount: structure.components.length }
    },
    session
  );

  return formatSalaryStructure(structure);
};

export const updateSalaryStructure = async (
  input: z.input<typeof updateSalaryStructureSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateSalaryStructureSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const existing = await prisma.salaryStructure.findFirst({
    where: {
      id: parsed.structureId,
      tenantId: parsed.tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError('Salary structure', parsed.structureId);
  }

  if (parsed.components) {
    const componentIds = parsed.components.map((component) => component.salaryComponentId);
    const availableComponents = await prisma.salaryComponent.findMany({
      where: {
        tenantId: parsed.tenantId,
        id: {
          in: componentIds
        }
      },
      select: {
        id: true
      }
    });

    if (availableComponents.length !== componentIds.length) {
      throw new ValidationError('One or more salary structure components are invalid');
    }
  }

  const structure = await prisma.$transaction(async (tx) => {
    await tx.salaryStructure.update({
      where: {
        id: existing.id
      },
      data: {
        name: parsed.name?.trim(),
        description: parsed.description === undefined ? undefined : parsed.description?.trim() || null,
        prorationMethod: parsed.prorationMethod,
        isActive: parsed.isActive
      }
    });

    if (parsed.components) {
      await tx.salaryStructureComponent.deleteMany({
        where: {
          salaryStructureId: existing.id
        }
      });

      if (parsed.components.length > 0) {
        await tx.salaryStructureComponent.createMany({
          data: parsed.components.map((component) => ({
            salaryStructureId: existing.id,
            salaryComponentId: component.salaryComponentId,
            amountOrPercent: decimal(component.amountOrPercent),
            valueMode: component.valueMode,
            sortOrder: component.sortOrder
          }))
        });
      }
    }

    return tx.salaryStructure.findUniqueOrThrow({
      where: {
        id: existing.id
      },
      include: {
        components: {
          include: {
            salaryComponent: true
          },
          orderBy: {
            sortOrder: 'asc'
          }
        }
      }
    });
  });

  await logAuditEvent(
    'salary structure updated',
    {
      tenantId: parsed.tenantId,
      structureId: structure.id,
      structureName: structure.name,
      membershipId: session.membershipId,
      before: { name: existing.name },
      after: { name: structure.name, componentCount: structure.components.length }
    },
    session
  );

  return formatSalaryStructure(structure);
};

export const deleteSalaryStructure = async (
  structureId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantScope(tenantId, session);

  const existing = await prisma.salaryStructure.findFirst({
    where: {
      id: structureId,
      tenantId
    },
    select: {
      id: true,
      name: true
    }
  });

  if (!existing) {
    throw new NotFoundError('Salary structure', structureId);
  }

  const linkedAssignmentCount = await prisma.employeeSalaryAssignment.count({
    where: {
      salaryStructureId: existing.id
    }
  });

  if (linkedAssignmentCount > 0) {
    throw new ConflictError('Salary structure is assigned to one or more employees');
  }

  await prisma.salaryStructure.delete({
    where: {
      id: existing.id
    }
  });

  await logAuditEvent('salary structure deleted', {
    structureId: existing.id,
    structureName: existing.name,
    tenantId,
    actorMembershipId: session.membershipId
  }, session);
};

export const listEmployeeSalaryAssignments = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantScope(tenantId, session);

  const employee: EmployeePayslipProfileRecord | null = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: employeePayslipProfileSelect
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  const [assignments, structures, employeeBands, legacyPayslips, generatedPayslips, tenantSettings] = await Promise.all([
    prisma.employeeSalaryAssignment.findMany({
      where: {
        tenantId,
        employeeId
      },
      include: {
        salaryStructure: {
          include: {
            components: {
              include: {
                salaryComponent: true
              },
              orderBy: {
                sortOrder: 'asc'
              }
            }
          }
        },
        recurringInputValues: {
          orderBy: {
            salaryComponentId: 'asc'
          }
        }
      },
      orderBy: {
        effectiveFrom: 'desc'
      }
    }),
    listSalaryStructures(tenantId, session),
    prisma.employeeBand.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      select: {
        id: true,
        code: true,
        name: true,
        gradeCode: true,
        gradeName: true,
        minSalary: true,
        maxSalary: true
      },
      orderBy: [{ code: 'asc' }, { name: 'asc' }]
    }),
    prisma.employeePayslip.findMany({
      where: {
        tenantId,
        employeeId
      },
      orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }]
    }),
    prisma.payslip.findMany({
      where: {
        tenantId,
        employeeId,
        publishedAt: {
          not: null
        }
      },
      include: {
        payrollPeriod: {
          select: {
            id: true,
            periodLabel: true,
            periodMonth: true,
            periodYear: true,
            startDate: true,
            endDate: true
          }
        },
        payrollRunEmployee: {
          select: {
            id: true,
            attendanceSummaryJson: true,
            calculationSummaryJson: true,
            earningsTotal: true,
            deductionsTotal: true,
            netPay: true,
            payrollRun: {
              select: {
                id: true,
                status: true,
                runType: true,
                createdAt: true
              }
            }
          }
        }
      },
      orderBy: [
        {
          payrollPeriod: {
            periodYear: 'desc'
          }
        },
        {
          payrollPeriod: {
            periodMonth: 'desc'
          }
        }
      ]
    }),
    prisma.tenantSettings.findUnique({
      where: {
        tenantId
      },
      select: {
        legalCompanyName: true,
        brandingName: true,
        logoUrl: true,
        officeAddressStreetName: true,
        officeAddressLandmark: true,
        officeAddressCity: true,
        officeAddressState: true,
        officeAddressPostalCode: true,
        officeAddressCountry: true,
        registeredAddress: true
      }
    })
  ]);

  return {
    employee: {
      id: employee.id,
      displayName: employee.displayName
    },
    payslipProfile: {
      companyName:
        tenantSettings?.legalCompanyName ?? tenantSettings?.brandingName ?? 'Company',
      companyLogoUrl: tenantSettings?.logoUrl ?? null,
      companyAddressLines: buildPayslipCompanySnapshot(tenantSettings).officeAddressLines,
      employeeName: employee.displayName,
      employeeCode: employee.employeeCode,
      gender: employee.personalDetails?.gender ?? null,
      joinDate: employee.joinDate?.toISOString() ?? null,
      designation: employee.jobTitleRecord?.title ?? employee.designation,
      department: employee.department?.name ?? null,
      location: employee.officeRecord?.name ?? employee.office,
      panNumber: employee.statutoryDetails?.panNumber ?? null,
      uanNumber: employee.statutoryDetails?.uanNumber ?? null,
      pfAccountNumber: employee.statutoryDetails?.epsAccountNumber ?? null,
      bankName: employee.bankDetails?.bankName ?? null,
      bankAccountNumber: employee.bankDetails?.bankAccountNumber ?? null
    },
    assignments: assignments.map(formatAssignment),
    salaryStructures: structures,
    employeeBands: employeeBands.map((band) => buildSalaryAssignmentBandSnapshot(band)),
    currentEmployeeBand: buildSalaryAssignmentBandSnapshot(employee.employeeBandRecord),
    legacyPayslips: legacyPayslips.map((payslip) => ({
      id: payslip.id,
      payMonth: payslip.payMonth,
      payYear: payslip.payYear,
      title: payslip.title,
      fileName: payslip.fileName,
      fileUrl: payslip.fileUrl,
      visibleToEmployee: payslip.visibleToEmployee,
      createdAt: payslip.createdAt.toISOString()
    })),
    generatedPayslips: generatedPayslips.map((payslip) => ({
      id: payslip.id,
      title: payslip.title,
      fileName: payslip.fileName,
      fileUrl: payslip.fileUrl,
      payMonth: payslip.payrollPeriod.periodMonth,
      payYear: payslip.payrollPeriod.periodYear,
      periodLabel: payslip.payrollPeriod.periodLabel,
      startDate: payslip.payrollPeriod.startDate.toISOString(),
      endDate: payslip.payrollPeriod.endDate.toISOString(),
      publishedAt: payslip.publishedAt?.toISOString() ?? null,
      createdAt: payslip.createdAt.toISOString(),
      updatedAt: payslip.updatedAt.toISOString(),
      grossEarnings: toNumber(payslip.grossEarnings),
      totalDeductions: toNumber(payslip.totalDeductions),
      netPay: toNumber(payslip.netPay),
      payrollRun: {
        id: payslip.payrollRunEmployee.payrollRun.id,
        status: payslip.payrollRunEmployee.payrollRun.status,
        runType: payslip.payrollRunEmployee.payrollRun.runType,
        createdAt: payslip.payrollRunEmployee.payrollRun.createdAt.toISOString()
      },
      attendanceSummaryJson: payslip.payrollRunEmployee.attendanceSummaryJson,
      calculationSummaryJson: payslip.payrollRunEmployee.calculationSummaryJson
    }))
  };
};

export const listPayrollAssignmentOverviews = async (
  tenantId: string,
  session: TenantScopedSession
): Promise<
  Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string | null;
    departmentName: string | null;
    officeName: string | null;
    salaryStructureId: string;
    salaryStructureName: string;
    salaryStructureDescription: string | null;
    salaryStructureIsActive: boolean;
    salaryStructureComponentCount: number;
    effectiveFrom: string;
    effectiveTo: string | null;
    monthlyGross: number;
    monthlyCtc: number | null;
    recurringValueCount: number;
    isActive: boolean;
    status: 'active' | 'upcoming' | 'historical';
    createdAt: string;
    updatedAt: string;
  }>
> => {
  ensureTenantScope(tenantId, session);

  const todayKey = new Date().toISOString().slice(0, 10);

  const assignments = await prisma.employeeSalaryAssignment.findMany({
    where: {
      tenantId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          employeeCode: true,
          department: {
            select: {
              name: true
            }
          },
          officeRecord: {
            select: {
              name: true
            }
          }
        }
      },
      salaryStructure: {
        select: {
          id: true,
          name: true,
          description: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              components: true
            }
          }
        }
      },
      recurringInputValues: {
        select: {
          id: true
        }
      }
    },
    orderBy: [
      {
        isActive: 'desc'
      },
      {
        effectiveFrom: 'desc'
      },
      {
        updatedAt: 'desc'
      }
    ]
  });

  return assignments.map((assignment) => {
    const effectiveFromKey = assignment.effectiveFrom.toISOString().slice(0, 10);
    const effectiveToKey = assignment.effectiveTo?.toISOString().slice(0, 10) ?? null;
    const status: 'active' | 'upcoming' | 'historical' =
      !assignment.isActive || (effectiveToKey !== null && effectiveToKey < todayKey)
        ? 'historical'
        : effectiveFromKey > todayKey
          ? 'upcoming'
          : 'active';

    return {
      id: assignment.id,
      employeeId: assignment.employee.id,
      employeeName: assignment.employee.displayName,
      employeeCode: assignment.employee.employeeCode,
      departmentName: assignment.employee.department?.name ?? null,
      officeName: assignment.employee.officeRecord?.name ?? null,
      salaryStructureId: assignment.salaryStructure.id,
      salaryStructureName: assignment.salaryStructure.name,
      salaryStructureDescription: assignment.salaryStructure.description,
      salaryStructureIsActive: assignment.salaryStructure.isActive,
      salaryStructureComponentCount: assignment.salaryStructure._count.components,
      effectiveFrom: effectiveFromKey,
      effectiveTo: effectiveToKey,
      monthlyGross: toNumber(assignment.monthlyGross),
      monthlyCtc: assignment.monthlyCtc ? toNumber(assignment.monthlyCtc) : null,
      recurringValueCount: assignment.recurringInputValues.length,
      isActive: assignment.isActive,
      status,
      createdAt: assignment.createdAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString()
    };
  });
};

export const assignEmployeeSalaryStructure = async (
  input: z.input<typeof assignEmployeeSalaryStructureSchema>,
  session: TenantScopedSession
) => {
  const parsed = assignEmployeeSalaryStructureSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const effectiveFrom = normalizeDateInput(parsed.effectiveFrom, 'Effective from');
  const effectiveTo = parsed.effectiveTo ? normalizeDateInput(parsed.effectiveTo, 'Effective to') : null;

  if (effectiveTo && effectiveTo < effectiveFrom) {
    throw new ValidationError('Effective to must be on or after effective from');
  }

  const [employee, structure] = await Promise.all([
    prisma.employee.findFirst({
      where: {
        id: parsed.employeeId,
        tenantId: parsed.tenantId
      },
      select: {
        id: true,
        employeeBandRecord: {
          select: {
            id: true,
            code: true,
            name: true,
            gradeCode: true,
            gradeName: true,
            minSalary: true,
            maxSalary: true
          }
        }
      }
    }),
    prisma.salaryStructure.findFirst({
      where: {
        id: parsed.salaryStructureId,
        tenantId: parsed.tenantId
      },
      include: {
        components: {
          include: {
            salaryComponent: true
          },
          orderBy: {
            sortOrder: 'asc'
          }
        }
      }
    })
  ]);

  if (!employee) {
    throw new NotFoundError('Employee', parsed.employeeId);
  }

  if (!structure) {
    throw new NotFoundError('Salary structure', parsed.salaryStructureId);
  }

  const recurringValuesInput = parsed.recurringInputValues;
  const recurringComponents = getStructureRecurringComponents(structure);
  const recurringInputValuesById = new Map<string, (typeof recurringValuesInput)[number]>();

  recurringValuesInput.forEach((value) => {
    if (recurringInputValuesById.has(value.salaryComponentId)) {
      throw new ValidationError('Duplicate recurring salary component values were provided');
    }

    recurringInputValuesById.set(value.salaryComponentId, value);
  });

  for (const value of recurringValuesInput) {
    const component = structure.components.find((item) => item.salaryComponent.id === value.salaryComponentId);

    if (!component) {
      throw new ValidationError('One or more recurring salary components are not present in the selected structure');
    }

    if (component.salaryComponent.calculationMode !== 'input_based' || component.salaryComponent.inputBehavior !== 'employee_recurring') {
      throw new ValidationError('Recurring salary values can only be saved for employee recurring input components');
    }
  }

  const recurringInputValues = recurringComponents.map((component) => {
    const inputValue = recurringInputValuesById.get(component.salaryComponent.id);
    const amount = inputValue ? decimal(Math.abs(inputValue.amount)) : zero();
    const signedAmount = component.salaryComponent.componentType === 'deduction' ? amount.neg() : amount;

    return {
      salaryComponentId: component.salaryComponent.id,
      amount: signedAmount
    };
  });

  const assignment = await prisma.$transaction(async (tx) => {
    await lockEmployeeSalaryAssignments(tx, parsed.tenantId, parsed.employeeId);

    const overlapping = await tx.employeeSalaryAssignment.findFirst({
      where: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        isActive: true,
        effectiveFrom: {
          lte: effectiveTo ?? new Date('2100-12-31T00:00:00.000Z')
        },
        OR: [
          {
            effectiveTo: null
          },
          {
            effectiveTo: {
              gte: effectiveFrom
            }
          }
        ]
      },
      select: {
        id: true
      }
    });

    if (overlapping) {
      throw new ConflictError('Employee already has an overlapping salary assignment');
    }

    const created = await tx.employeeSalaryAssignment.create({
      data: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        salaryStructureId: parsed.salaryStructureId,
        effectiveFrom,
        effectiveTo,
        monthlyGross: decimal(parsed.monthlyGross),
        monthlyCtc: parsed.monthlyCtc == null ? null : decimal(parsed.monthlyCtc),
        isActive: parsed.isActive,
        bandSnapshotJson: toNullableJsonInput(
          buildSalaryAssignmentBandSnapshot(employee.employeeBandRecord)
        )
      },
      include: {
        salaryStructure: {
          include: {
            components: {
              include: {
                salaryComponent: true
              },
              orderBy: {
                sortOrder: 'asc'
              }
            }
          }
        }
      }
    });

    if (recurringInputValues.length > 0) {
      await tx.employeeSalaryAssignmentRecurringValue.createMany({
        data: recurringInputValues.map((value) => ({
          employeeSalaryAssignmentId: created.id,
          salaryComponentId: value.salaryComponentId,
          amount: value.amount
        }))
      });
    }

    return tx.employeeSalaryAssignment.findUniqueOrThrow({
      where: {
        id: created.id
      },
      include: {
        salaryStructure: {
          include: {
            components: {
              include: {
                salaryComponent: true
              },
              orderBy: {
                sortOrder: 'asc'
              }
            }
          }
        },
        recurringInputValues: {
          orderBy: {
            salaryComponentId: 'asc'
          }
        }
      }
    });
  });

  await logAuditEvent('salary assignment created', {
    tenantId: parsed.tenantId,
    employeeId: parsed.employeeId,
    assignmentId: assignment.id,
    membershipId: session.membershipId
  }, session);

  return formatAssignment(assignment);
};

export const reviseEmployeeSalaryAssignment = async (
  input: z.input<typeof reviseEmployeeSalaryAssignmentSchema>,
  session: TenantScopedSession
) => {
  const parsed = reviseEmployeeSalaryAssignmentSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);
  const { previousEffectiveTo, newEffectiveFrom } = getSalaryRevisionDates(parsed.effectiveEndMonth);

  const revisedAssignment = await prisma.$transaction(
    async (tx) => {
      const target = await tx.employeeSalaryAssignment.findFirst({
        where: {
          id: parsed.assignmentId,
          tenantId: parsed.tenantId
        },
        select: {
          employeeId: true
        }
      });

      if (!target) {
        throw new NotFoundError('Salary assignment', parsed.assignmentId);
      }

      await lockEmployeeSalaryAssignments(tx, parsed.tenantId, target.employeeId);

      const existing = await tx.employeeSalaryAssignment.findFirst({
        where: {
          id: parsed.assignmentId,
          tenantId: parsed.tenantId
        },
        include: {
          recurringInputValues: true,
          successorAssignment: {
            select: {
              id: true
            }
          }
        }
      });

      if (!existing) {
        throw new NotFoundError('Salary assignment', parsed.assignmentId);
      }

      if (!existing.isActive || existing.effectiveTo !== null) {
        throw new ConflictError('Only the current open-ended salary assignment can be revised');
      }

      if (existing.successorAssignment) {
        throw new ConflictError('This salary assignment has already been revised');
      }

      if (previousEffectiveTo < existing.effectiveFrom) {
        throw new ValidationError('Effective ending month cannot be before the current assignment starts');
      }

      const [structure, selectedBand, overlappingAssignment] = await Promise.all([
        tx.salaryStructure.findFirst({
          where: {
            id: parsed.salaryStructureId,
            tenantId: parsed.tenantId
          },
          include: {
            components: {
              include: {
                salaryComponent: true
              },
              orderBy: {
                sortOrder: 'asc'
              }
            }
          }
        }),
        parsed.employeeBandId
          ? tx.employeeBand.findFirst({
              where: {
                id: parsed.employeeBandId,
                tenantId: parsed.tenantId,
                status: 'active'
              },
              select: {
                id: true,
                code: true,
                name: true,
                gradeCode: true,
                gradeName: true,
                minSalary: true,
                maxSalary: true
              }
            })
          : Promise.resolve(null),
        tx.employeeSalaryAssignment.findFirst({
          where: {
            tenantId: parsed.tenantId,
            employeeId: existing.employeeId,
            id: {
              not: existing.id
            },
            isActive: true,
            OR: [
              {
                effectiveTo: null
              },
              {
                effectiveTo: {
                  gte: newEffectiveFrom
                }
              }
            ]
          },
          select: {
            id: true
          }
        })
      ]);

      if (!structure) {
        throw new NotFoundError('Salary structure', parsed.salaryStructureId);
      }

      if (parsed.employeeBandId && !selectedBand) {
        throw new NotFoundError('Employee band', parsed.employeeBandId);
      }

      if (overlappingAssignment) {
        throw new ConflictError('Employee already has a salary assignment in or after the selected revision month');
      }

      const recurringComponents = getStructureRecurringComponents(structure);
      const recurringInputValuesById = new Map<string, (typeof parsed.recurringInputValues)[number]>();

      parsed.recurringInputValues.forEach((value) => {
        if (recurringInputValuesById.has(value.salaryComponentId)) {
          throw new ValidationError('Duplicate recurring salary component values were provided');
        }

        recurringInputValuesById.set(value.salaryComponentId, value);
      });

      for (const value of parsed.recurringInputValues) {
        const component = structure.components.find(
          (item) => item.salaryComponent.id === value.salaryComponentId
        );

        if (!component) {
          throw new ValidationError('One or more recurring salary components are not present in the selected structure');
        }

        if (
          component.salaryComponent.calculationMode !== 'input_based' ||
          component.salaryComponent.inputBehavior !== 'employee_recurring'
        ) {
          throw new ValidationError('Recurring salary values can only be saved for employee recurring input components');
        }
      }

      const recurringInputValues = recurringComponents.map((component) => {
        const inputValue = recurringInputValuesById.get(component.salaryComponent.id);
        const amount = inputValue ? decimal(Math.abs(inputValue.amount)) : zero();

        return {
          salaryComponentId: component.salaryComponent.id,
          amount:
            component.salaryComponent.componentType === 'deduction'
              ? amount.neg()
              : amount
        };
      });

      await tx.employeeSalaryAssignment.update({
        where: {
          id: existing.id
        },
        data: {
          effectiveTo: previousEffectiveTo
        }
      });

      const created = await tx.employeeSalaryAssignment.create({
        data: {
          tenantId: parsed.tenantId,
          employeeId: existing.employeeId,
          salaryStructureId: parsed.salaryStructureId,
          effectiveFrom: newEffectiveFrom,
          effectiveTo: null,
          monthlyGross: decimal(parsed.monthlyGross),
          monthlyCtc: parsed.monthlyCtc == null ? null : decimal(parsed.monthlyCtc),
          isActive: true,
          supersedesAssignmentId: existing.id,
          bandSnapshotJson: toNullableJsonInput(
            selectedBand
              ? buildSalaryAssignmentBandSnapshot(selectedBand)
              : existing.bandSnapshotJson
          )
        }
      });

      if (recurringInputValues.length > 0) {
        await tx.employeeSalaryAssignmentRecurringValue.createMany({
          data: recurringInputValues.map((value) => ({
            employeeSalaryAssignmentId: created.id,
            salaryComponentId: value.salaryComponentId,
            amount: value.amount
          }))
        });
      }

      return tx.employeeSalaryAssignment.findUniqueOrThrow({
        where: {
          id: created.id
        },
        include: {
          salaryStructure: {
            include: {
              components: {
                include: {
                  salaryComponent: true
                },
                orderBy: {
                  sortOrder: 'asc'
                }
              }
            }
          },
          recurringInputValues: {
            orderBy: {
              salaryComponentId: 'asc'
            }
          }
        }
      });
    }
  );

  await logAuditEvent('salary assignment revised', {
    tenantId: parsed.tenantId,
    employeeId: revisedAssignment.employeeId,
    assignmentId: revisedAssignment.id,
    supersedesAssignmentId: revisedAssignment.supersedesAssignmentId,
    membershipId: session.membershipId
  }, session);

  return formatAssignment(revisedAssignment);
};

const updateEmployeeSalaryStructureSchema = assignEmployeeSalaryStructureSchema
  .omit({
    employeeId: true
  })
  .extend({
    assignmentId: z.string().min(1)
  });

export const updateEmployeeSalaryAssignment = async (
  input: z.input<typeof updateEmployeeSalaryStructureSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateEmployeeSalaryStructureSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const effectiveFrom = normalizeDateInput(parsed.effectiveFrom, 'Effective from');
  const effectiveTo = parsed.effectiveTo ? normalizeDateInput(parsed.effectiveTo, 'Effective to') : null;

  if (effectiveTo && effectiveTo < effectiveFrom) {
    throw new ValidationError('Effective to must be on or after effective from');
  }

  const existing = await prisma.employeeSalaryAssignment.findFirst({
    where: {
      id: parsed.assignmentId,
      tenantId: parsed.tenantId
    },
    include: {
      salaryStructure: {
        include: {
          components: {
            include: {
              salaryComponent: true
            },
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      },
      successorAssignment: {
        select: {
          id: true
        }
      }
    }
  });

  if (!existing) {
    throw new NotFoundError('Salary assignment', parsed.assignmentId);
  }

  if (existing.effectiveTo !== null || existing.successorAssignment) {
    throw new ConflictError('Historical salary assignments cannot be edited');
  }

  const [employee, structure, overlapping] = await Promise.all([
    prisma.employee.findFirst({
      where: {
        id: existing.employeeId,
        tenantId: parsed.tenantId
      },
      select: {
        id: true
      }
    }),
    prisma.salaryStructure.findFirst({
      where: {
        id: parsed.salaryStructureId,
        tenantId: parsed.tenantId
      },
      include: {
        components: {
          include: {
            salaryComponent: true
          },
          orderBy: {
            sortOrder: 'asc'
          }
        }
      }
    }),
    prisma.employeeSalaryAssignment.findFirst({
      where: {
        tenantId: parsed.tenantId,
        employeeId: existing.employeeId,
        id: {
          not: existing.id
        },
        isActive: true,
        effectiveFrom: {
          lte: effectiveTo ?? new Date('2100-12-31T00:00:00.000Z')
        },
        OR: [
          {
            effectiveTo: null
          },
          {
            effectiveTo: {
              gte: effectiveFrom
            }
          }
        ]
      }
    })
  ]);

  if (!employee) {
    throw new NotFoundError('Employee', existing.employeeId);
  }

  if (!structure) {
    throw new NotFoundError('Salary structure', parsed.salaryStructureId);
  }

  if (overlapping) {
    throw new ConflictError('Employee already has an overlapping salary assignment');
  }

  const recurringValuesInput = parsed.recurringInputValues;
  const recurringComponents = getStructureRecurringComponents(structure);
  const recurringInputValuesById = new Map<string, (typeof recurringValuesInput)[number]>();

  recurringValuesInput.forEach((value) => {
    if (recurringInputValuesById.has(value.salaryComponentId)) {
      throw new ValidationError('Duplicate recurring salary component values were provided');
    }

    recurringInputValuesById.set(value.salaryComponentId, value);
  });

  for (const value of recurringValuesInput) {
    const component = structure.components.find((item) => item.salaryComponent.id === value.salaryComponentId);

    if (!component) {
      throw new ValidationError('One or more recurring salary components are not present in the selected structure');
    }

    if (
      component.salaryComponent.calculationMode !== 'input_based' ||
      component.salaryComponent.inputBehavior !== 'employee_recurring'
    ) {
      throw new ValidationError('Recurring salary values can only be saved for employee recurring input components');
    }
  }

  const recurringInputValues = recurringComponents.map((component) => {
    const inputValue = recurringInputValuesById.get(component.salaryComponent.id);
    const amount = inputValue ? decimal(Math.abs(inputValue.amount)) : zero();
    const signedAmount = component.salaryComponent.componentType === 'deduction' ? amount.neg() : amount;

    return {
      salaryComponentId: component.salaryComponent.id,
      amount: signedAmount
    };
  });

  const assignment = await prisma.$transaction(async (tx) => {
    await lockEmployeeSalaryAssignments(tx, parsed.tenantId, existing.employeeId);

    const current = await tx.employeeSalaryAssignment.findFirst({
      where: {
        id: existing.id,
        tenantId: parsed.tenantId
      },
      include: {
        successorAssignment: {
          select: {
            id: true
          }
        }
      }
    });

    if (!current) {
      throw new NotFoundError('Salary assignment', existing.id);
    }

    if (current.effectiveTo !== null || current.successorAssignment) {
      throw new ConflictError('Historical salary assignments cannot be edited');
    }

    const currentOverlap = await tx.employeeSalaryAssignment.findFirst({
      where: {
        tenantId: parsed.tenantId,
        employeeId: existing.employeeId,
        id: {
          not: existing.id
        },
        isActive: true,
        effectiveFrom: {
          lte: effectiveTo ?? new Date('2100-12-31T00:00:00.000Z')
        },
        OR: [
          {
            effectiveTo: null
          },
          {
            effectiveTo: {
              gte: effectiveFrom
            }
          }
        ]
      },
      select: {
        id: true
      }
    });

    if (currentOverlap) {
      throw new ConflictError('Employee already has an overlapping salary assignment');
    }

    await tx.employeeSalaryAssignment.update({
      where: {
        id: existing.id
      },
      data: {
        salaryStructureId: parsed.salaryStructureId,
        effectiveFrom,
        effectiveTo,
        monthlyGross: decimal(parsed.monthlyGross),
        monthlyCtc: parsed.monthlyCtc == null ? null : decimal(parsed.monthlyCtc),
        isActive: parsed.isActive
      }
    });

    await tx.employeeSalaryAssignmentRecurringValue.deleteMany({
      where: {
        employeeSalaryAssignmentId: existing.id
      }
    });

    if (recurringInputValues.length > 0) {
      await tx.employeeSalaryAssignmentRecurringValue.createMany({
        data: recurringInputValues.map((value) => ({
          employeeSalaryAssignmentId: existing.id,
          salaryComponentId: value.salaryComponentId,
          amount: value.amount
        }))
      });
    }

    return tx.employeeSalaryAssignment.findUniqueOrThrow({
      where: {
        id: existing.id
      },
      include: {
        salaryStructure: {
          include: {
            components: {
              include: {
                salaryComponent: true
              },
              orderBy: {
                sortOrder: 'asc'
              }
            }
          }
        },
        recurringInputValues: {
          orderBy: {
            salaryComponentId: 'asc'
          }
        }
      }
    });
  });

  await logAuditEvent('salary assignment updated', {
    tenantId: parsed.tenantId,
    employeeId: existing.employeeId,
    assignmentId: assignment.id,
    membershipId: session.membershipId
  }, session);

  return formatAssignment(assignment);
};

export const deleteEmployeeSalaryAssignment = async (
  assignmentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantScope(tenantId, session);

  const assignment = await prisma.employeeSalaryAssignment.findFirst({
    where: {
      id: assignmentId,
      tenantId
    },
    include: {
      salaryStructure: {
        select: {
          id: true,
          name: true
        }
      },
      successorAssignment: {
        select: {
          id: true
        }
      }
    }
  });

  if (!assignment) {
    throw new NotFoundError('Salary assignment', assignmentId);
  }

  if (
    assignment.effectiveTo !== null ||
    assignment.supersedesAssignmentId !== null ||
    assignment.successorAssignment
  ) {
    throw new ConflictError('Salary revision history cannot be deleted');
  }

  await prisma.employeeSalaryAssignment.delete({
    where: {
      id: assignment.id
    }
  });

  await logAuditEvent('salary assignment deleted', {
    tenantId,
    employeeId: assignment.employeeId,
    assignmentId: assignment.id,
    salaryStructureId: assignment.salaryStructureId,
    salaryStructureName: assignment.salaryStructure.name,
    actorMembershipId: session.membershipId
  }, session);
};

export const listPayrollPeriods = async (tenantId: string, session: TenantScopedSession) => {
  ensureTenantScope(tenantId, session);

  const periods = await prisma.payrollPeriod.findMany({
    where: {
      tenantId
    },
    include: {
      _count: {
        select: {
          runs: true,
          payslips: true,
          inputs: true
        }
      }
    },
    orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }]
  });

  return periods.map(formatPayrollPeriod);
};

export const getPayrollPeriodDetail = async (periodId: string, session: TenantScopedSession) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);

  const [runs, inputs, payslips, activeAssignments] = await Promise.all([
    prisma.payrollRun.findMany({
      where: {
        payrollPeriodId: period.id
      },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    }),
    prisma.payrollInput.findMany({
      where: {
        payrollPeriodId: period.id
      },
      include: {
        employee: {
          select: {
            displayName: true,
            employeeCode: true,
            departmentId: true,
            office: true
          }
        }
      },
      orderBy: [{ inputType: 'asc' }, { createdAt: 'desc' }]
    }),
    prisma.payslip.count({
      where: {
        payrollPeriodId: period.id
      }
    }),
    prisma.employeeSalaryAssignment.findMany({
      where: {
        tenantId: period.tenantId,
        isActive: true,
        effectiveFrom: {
          lte: period.endDate
        },
        OR: [
          {
            effectiveTo: null
          },
          {
            effectiveTo: {
              gte: period.endDate
            }
          }
        ]
      },
      include: {
        salaryStructure: {
          include: {
            components: {
              include: {
                salaryComponent: true
              },
              orderBy: {
                sortOrder: 'asc'
              }
            }
          }
        },
        recurringInputValues: {
          include: {
            salaryComponent: true
          },
          orderBy: {
            salaryComponentId: 'asc'
          }
        }
      },
      orderBy: [
        {
          employeeId: 'asc'
        },
        {
          effectiveFrom: 'desc'
        }
      ]
    })
  ]);

  const variableComponentsByEmployee = activeAssignments.reduce<
    Record<
      string,
      Array<{
        componentId: string;
        code: string;
        name: string;
        componentType: 'earning' | 'deduction';
        inputBehavior: 'per_payroll' | 'employee_recurring' | null;
        valueMode: 'amount' | 'percent';
        configuredValue: number;
        savedAmount: number | null;
      }>
    >
  >((acc, assignment) => {
    if (Object.hasOwn(acc, assignment.employeeId)) {
      return acc;
    }

    const recurringInputTotals = new Map(
      assignment.recurringInputValues.map((value) => [value.salaryComponentId, toNumber(value.amount)])
    );

    acc[assignment.employeeId] = assignment.salaryStructure.components
      .filter(
        (component) =>
          component.salaryComponent.isActive &&
          component.salaryComponent.calculationMode === 'input_based'
      )
      .map((component) => {
        const inputBehavior = component.salaryComponent.inputBehavior;
        const savedAmount =
          inputBehavior === 'employee_recurring'
            ? recurringInputTotals.get(component.salaryComponent.id) ?? null
            : component.valueMode === 'percent'
              ? assignment.monthlyGross.toNumber() * (component.amountOrPercent.toNumber() / 100)
              : component.amountOrPercent.toNumber();

        return {
          componentId: component.salaryComponent.id,
          code: component.salaryComponent.code,
          name: component.salaryComponent.name,
          componentType: component.salaryComponent.componentType,
          inputBehavior,
          valueMode: component.valueMode,
          configuredValue: component.amountOrPercent.toNumber(),
          savedAmount: savedAmount == null || !Number.isFinite(savedAmount) ? null : Number(savedAmount.toFixed(2))
        };
        });

    return acc;
  }, {});

  const attendanceSummaryInputs = inputs.filter((input) => input.inputType === 'attendance_summary');
  const attendanceSummaryOffDaysEntries = await Promise.all(
    attendanceSummaryInputs.map(async (input) => {
      const summary = parseFrozenAttendanceSummaryNotes(input.notes);
      if (summary && summary.offDays !== undefined) {
        return [input.employeeId, summary.offDays] as const;
      }

      return [
        input.employeeId,
        await getPayrollOffDaysForEmployee(
          {
            id: input.employeeId,
            tenantId: period.tenantId,
            departmentId: input.employee.departmentId,
            office: input.employee.office
          },
          period.startDate,
          period.endDate
        )
      ] as const;
    })
  );
  const attendanceSummaryOffDaysByEmployee = new Map(attendanceSummaryOffDaysEntries);
  const monthDays = getDayOverlapCount(period.startDate, period.endDate, period.startDate, period.endDate);

  return {
    period: formatPayrollPeriod(period),
    runs: runs.map((run) => ({
      id: run.id,
      status: run.status,
      runType: run.runType,
      createdAt: run.createdAt.toISOString(),
      updatedAt: run.updatedAt.toISOString(),
      employeeCount: run._count.employees
    })),
    inputs: inputs.map((input) => {
      const formatted = formatPayrollInput(input);
      if (input.inputType !== 'attendance_summary') {
        return formatted;
      }

      const summary = parseFrozenAttendanceSummaryNotes(input.notes);
      const offDays = summary?.offDays ?? attendanceSummaryOffDaysByEmployee.get(input.employeeId) ?? null;

      return {
        ...formatted,
        monthDays,
        offDays,
        attendanceSummary: summary
          ? {
              ...summary,
              monthDays,
              offDays: summary.offDays ?? offDays ?? 0,
              halfDayDays: summary.halfDayDays,
              lateMarkCount: summary.lateMarkCount
            }
          : null
      };
    }),
    payslipCount: payslips,
    variableComponentsByEmployee
  };
};

export const deletePayrollPeriod = async (periodId: string, session: TenantScopedSession) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);
  ensurePeriodMutable(period.status);

  await prisma.$transaction(async (tx) => {
    await reopenAttendanceReportPeriod(tx, {
      tenantId: period.tenantId,
      periodYear: period.periodYear,
      periodMonth: period.periodMonth,
      membershipId: session.membershipId
    });
    await tx.payrollPeriod.delete({ where: { id: period.id } });
    await logAuditEvent('payroll period deleted', {
      tenantId: period.tenantId,
      periodId: period.id,
      membershipId: session.membershipId
    }, session, tx);
  });

  return {
    id: period.id
  };
};

export const restorePayrollCheckpoint = async (periodId: string, session: TenantScopedSession) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);
  ensurePeriodMutable(period.status);

  if (period.status === 'open') {
    throw new ConflictError('Payroll period is already at the attendance checkpoint');
  }

  const [payslipCount, runCount, inputCount] = await Promise.all([
    prisma.payslip.count({
      where: {
        payrollPeriodId: period.id
      }
    }),
    prisma.payrollRun.count({
      where: {
        payrollPeriodId: period.id
      }
    }),
    prisma.payrollInput.count({
      where: {
        payrollPeriodId: period.id
      }
    })
  ]);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.payslip.deleteMany({
      where: {
        payrollPeriodId: period.id
      }
    });

    await tx.payrollRun.deleteMany({
      where: {
        payrollPeriodId: period.id
      }
    });

    await tx.payrollInput.deleteMany({
      where: {
        payrollPeriodId: period.id
      }
    });

    // Payroll is back before attendance approval, so the saved report is unlocked as well.
    await reopenAttendanceReportPeriod(tx, {
      tenantId: period.tenantId,
      periodYear: period.periodYear,
      periodMonth: period.periodMonth,
      membershipId: session.membershipId
    });

    const restoredPeriod = await tx.payrollPeriod.update({
      where: {
        id: period.id
      },
      data: {
        status: 'open',
        attendanceFrozenAt: null,
        variableInputFrozenAt: null,
        finalizedAt: null
      }
    });

    await logAuditEvent('payroll checkpoint restored', {
      tenantId: session.tenantId,
      periodId,
      membershipId: session.membershipId,
      payslipCount,
      runCount,
      inputCount
    }, session, tx);

    return restoredPeriod;
  });

  return formatPayrollPeriod(updated);
};

export const createPayrollPeriod = async (
  input: z.input<typeof createPayrollPeriodSchema>,
  session: TenantScopedSession
) => {
  const parsed = createPayrollPeriodSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);
  const period = await createPayrollPeriodRecord({
    tenantId: parsed.tenantId,
    periodYear: parsed.periodYear,
    periodMonth: parsed.periodMonth
  });

  await logAuditEvent('payroll period created', {
    tenantId: parsed.tenantId,
    periodId: period.id,
    membershipId: session.membershipId
  }, session);

  return formatPayrollPeriod(period);
};

export const finalizePayrollAttendanceForMonth = async (
  input: {
    periodYear: number;
    periodMonth: number;
  },
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);

  if (
    !Number.isInteger(input.periodYear) ||
    !Number.isInteger(input.periodMonth) ||
    input.periodYear < 2000 ||
    input.periodYear > 2100 ||
    input.periodMonth < 1 ||
    input.periodMonth > 12
  ) {
    throw new ValidationError('Payroll month must be between 2000-01 and 2100-12');
  }

  const period = await getOrCreatePayrollPeriodForMonth({
    tenantId: session.tenantId,
    periodYear: input.periodYear,
    periodMonth: input.periodMonth
  });

  if (period.status !== 'open') {
    throw new ConflictError('Attendance is already finalized for this payroll month');
  }

  const summaries = await preparePayrollAttendanceSummary(period.id, session);
  const updatedPeriod = await getPayrollPeriodOrThrow(period.id, session.tenantId);

  await logAuditEvent('attendance approved for payroll from attendance report', {
    tenantId: session.tenantId,
    periodId: period.id,
    membershipId: session.membershipId,
    employeeCount: summaries.length
  }, session);

  return {
    period: formatPayrollPeriod(updatedPeriod),
    summaries
  };
};

const ensurePayrollAttendanceSessionsClosed = (rows: Array<{
  displayName: string;
  cells: Array<{ dateKey: string; logoutTimeLabel: string }>;
}>) => {
  const unclosed = rows.flatMap(row => row.cells
    .filter(cell => cell.logoutTimeLabel === 'Active')
    .map(cell => `${row.displayName} (${cell.dateKey})`));
  if (unclosed.length === 0) return;

  const details = unclosed.slice(0, 5).join(', ');
  const additional = unclosed.length > 5 ? `, and ${unclosed.length - 5} more` : '';
  throw new ConflictError(
    `Attendance checkout is missing for ${unclosed.length} session${unclosed.length === 1 ? '' : 's'}: ${details}${additional}. Correct these attendance records before freezing or refreshing attendance.`
  );
};

export const preparePayrollAttendanceSummary = async (
  periodId: string,
  session: TenantScopedSession,
  requireClosedAttendance = false,
  /** Freezing: the saved report is brought up to date and then locked. */
  lockReport = false
) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);
  ensurePeriodMutable(period.status);

  const monthKey = `${String(period.periodYear).padStart(4, '0')}-${String(period.periodMonth).padStart(2, '0')}`;
  // Attendance comes from the saved attendance report (with HR adjustments applied), not from a
  // fresh live calculation. The report is brought up to date first while the payroll month is open.
  const reportRows = (await getSavedAttendanceReportRowsForPayroll(session, {
    month: monthKey,
    refresh: period.status === 'open',
    lock: lockReport
  })) as unknown as PayrollReportRow[];
  const summaries = reportRows.map(row => buildFrozenAttendanceSummaryFromReport(row, period));
  if (requireClosedAttendance || period.status !== 'open') {
    ensurePayrollAttendanceSessionsClosed(reportRows);
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payroll_periods WHERE id = ${period.id} FOR UPDATE`;
    const currentPeriod = await tx.payrollPeriod.findUnique({ where: { id: period.id } });
    if (!currentPeriod || currentPeriod.status !== period.status) {
      throw new ConflictError('Payroll period changed while attendance was being prepared. Try again.');
    }
    await tx.payrollInput.deleteMany({
      where: {
        payrollPeriodId: period.id,
        inputType: 'attendance_summary'
      }
    });

    if (summaries.length > 0) {
      await tx.payrollInput.createMany({
        data: summaries.map((summary) => ({
          tenantId: session.tenantId,
          payrollPeriodId: period.id,
          employeeId: summary.employeeId,
          inputType: 'attendance_summary',
          amountOrValue: decimal(summary.payableDays),
          notes: JSON.stringify(summary)
        }))
      });
    }
  });

  await logAuditEvent('payroll attendance summary prepared', {
    tenantId: session.tenantId,
    periodId,
    membershipId: session.membershipId,
    employeeCount: summaries.length
  }, session);

  return summaries;
};

export const freezePayrollAttendance = async (periodId: string, session: TenantScopedSession) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);
  ensureAttendanceSummaryRefreshable(period.status);

  let summaries: Awaited<ReturnType<typeof preparePayrollAttendanceSummary>>;

  try {
    // Brings the saved report up to date, locks it, and stores payroll's totals from it.
    summaries = await preparePayrollAttendanceSummary(periodId, session, true, true);

    await prisma.payrollPeriod.update({
      where: {
        id: period.id
      },
      data: {
        status: 'attendance_frozen',
        attendanceFrozenAt: new Date()
      }
    });
  } catch (error) {
    // The freeze did not complete, so the report must not stay locked.
    if (period.status === 'open') {
      await reopenAttendanceReportPeriod(prisma, {
        tenantId: period.tenantId,
        periodYear: period.periodYear,
        periodMonth: period.periodMonth,
        membershipId: session.membershipId
      });
    }

    throw error;
  }

  await logAuditEvent('payroll attendance frozen', {
    tenantId: session.tenantId,
    periodId,
    membershipId: session.membershipId,
    employeeCount: summaries.length
  }, session);

  return summaries;
};

export const recalculatePayrollAttendance = async (periodId: string, session: TenantScopedSession) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);
  ensureAttendanceSummaryRefreshable(period.status);

  const summaries = await preparePayrollAttendanceSummary(periodId, session);

  const updatedPeriod =
    period.status === 'attendance_frozen'
      ? await prisma.payrollPeriod.update({
          where: {
            id: period.id
          },
          data: {
            attendanceFrozenAt: new Date()
          }
        })
      : await getPayrollPeriodOrThrow(period.id, session.tenantId);

  await logAuditEvent('payroll attendance recalculated', {
    tenantId: session.tenantId,
    periodId,
    membershipId: session.membershipId,
    employeeCount: summaries.length
  }, session);

  return {
    period: formatPayrollPeriod(updatedPeriod),
    summaries
  };
};

export const freezePayrollInputs = async (periodId: string, session: TenantScopedSession) => {
  const period = await getPayrollPeriodOrThrow(periodId, session.tenantId);
  ensureTenantScope(period.tenantId, session);
  ensurePeriodMutable(period.status);

  if (!period.attendanceFrozenAt) {
    throw new ConflictError('Attendance must be frozen before payroll inputs are frozen');
  }

  const updated = await prisma.payrollPeriod.update({
    where: {
      id: period.id
    },
    data: {
      status: 'input_frozen',
      variableInputFrozenAt: new Date()
    }
  });

  await logAuditEvent('payroll inputs frozen', {
    tenantId: session.tenantId,
    periodId,
    membershipId: session.membershipId
  }, session);

  return formatPayrollPeriod(updated);
};

export const capturePayrollInput = async (
  input: z.input<typeof createPayrollInputSchema>,
  session: TenantScopedSession
) => {
  const parsed = createPayrollInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const period = await getPayrollPeriodOrThrow(parsed.payrollPeriodId, parsed.tenantId);
  ensurePeriodMutable(period.status);

  const employee = await prisma.employee.findFirst({
    where: {
      id: parsed.employeeId,
      tenantId: parsed.tenantId
    },
    select: {
      id: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', parsed.employeeId);
  }

  const inputType = normalizeCode(parsed.inputType).toLowerCase();
  assertInputTypeNotReserved(inputType);
  const existingPayrollInput = await prisma.payrollInput.findFirst({
    where: {
      tenantId: parsed.tenantId,
      payrollPeriodId: parsed.payrollPeriodId,
      employeeId: parsed.employeeId,
      inputType
    }
  });

  const payrollInput = existingPayrollInput
    ? await prisma.payrollInput.update({
        where: {
          id: existingPayrollInput.id
        },
        data: {
          amountOrValue: decimal(parsed.amountOrValue),
          notes: parsed.notes?.trim() || null
        }
      })
    : await prisma.payrollInput.create({
        data: {
          tenantId: parsed.tenantId,
          payrollPeriodId: parsed.payrollPeriodId,
          employeeId: parsed.employeeId,
          inputType,
          amountOrValue: decimal(parsed.amountOrValue),
          notes: parsed.notes?.trim() || null
        }
      });

  await logAuditEvent(
    existingPayrollInput ? 'payroll input updated' : 'payroll input added',
    {
      tenantId: parsed.tenantId,
      periodId: parsed.payrollPeriodId,
      inputId: payrollInput.id,
      employeeId: parsed.employeeId,
      inputType,
      membershipId: session.membershipId,
      before: existingPayrollInput
        ? { amountOrValue: Number(existingPayrollInput.amountOrValue), notes: existingPayrollInput.notes }
        : null,
      after: { amountOrValue: parsed.amountOrValue, notes: parsed.notes?.trim() || null }
    },
    session
  );

  return formatPayrollInput(payrollInput);
};

export const deletePayrollInput = async (
  input: z.input<typeof deletePayrollInputSchema>,
  session: TenantScopedSession
) => {
  const parsed = deletePayrollInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, session);

  const period = await getPayrollPeriodOrThrow(parsed.payrollPeriodId, parsed.tenantId);
  ensurePeriodMutable(period.status);

  const inputType = normalizeCode(parsed.inputType).toLowerCase();
  assertInputTypeNotReserved(inputType);
  const existingPayrollInput = await prisma.payrollInput.findFirst({
    where: {
      tenantId: parsed.tenantId,
      payrollPeriodId: parsed.payrollPeriodId,
      employeeId: parsed.employeeId,
      inputType
    }
  });

  if (!existingPayrollInput) {
    throw new NotFoundError('Payroll input');
  }

  await prisma.payrollInput.delete({
    where: {
      id: existingPayrollInput.id
    }
  });

  await logAuditEvent(
    'payroll input deleted',
    {
      tenantId: parsed.tenantId,
      periodId: parsed.payrollPeriodId,
      inputId: existingPayrollInput.id,
      employeeId: parsed.employeeId,
      inputType,
      membershipId: session.membershipId,
      before: { amountOrValue: Number(existingPayrollInput.amountOrValue), notes: existingPayrollInput.notes }
    },
    session
  );

  return { deleted: true };
};

/**
 * Calculates payroll for a month. The whole calculation is one transaction that first locks the month,
 * so a repeated or double-submitted request waits, then replaces the earlier draft run instead of
 * adding another or deleting it half-built. Inputs and summaries are read after the lock, so a change
 * made just before it is included.
 */
export const runPayrollCalculation = (periodId: string, session: TenantScopedSession) =>
  prisma.$transaction((tx) => runPayrollCalculationLocked(tx, periodId, session), {
    maxWait: 15_000,
    timeout: 120_000
  });

const runPayrollCalculationLocked = async (
  tx: Prisma.TransactionClient,
  periodId: string,
  session: TenantScopedSession
) => {
  await tx.$queryRaw`SELECT id FROM payroll_periods WHERE id = ${periodId} AND tenant_id = ${session.tenantId} FOR UPDATE`;

  const period = await tx.payrollPeriod.findFirst({ where: { id: periodId, tenantId: session.tenantId } });

  if (!period) {
    throw new NotFoundError('Payroll period', periodId);
  }

  ensureTenantScope(period.tenantId, session);
  ensurePeriodMutable(period.status);

  if (period.status !== 'input_frozen' && period.status !== 'draft_calculated') {
    throw new ConflictError('Payroll can only be calculated while inputs are frozen and no run is reviewed yet.');
  }

  if (!period.attendanceFrozenAt || !period.variableInputFrozenAt) {
    throw new ConflictError('Attendance and inputs must be frozen before payroll calculation');
  }

  const [frozenSummaries, variableInputs] = await Promise.all([
    tx.payrollInput.findMany({
      where: {
        payrollPeriodId: period.id,
        inputType: 'attendance_summary'
      }
    }),
    tx.payrollInput.findMany({
      where: {
        payrollPeriodId: period.id,
        inputType: {
          not: 'attendance_summary'
        }
      }
    })
  ]);

  if (frozenSummaries.length === 0) {
    throw new ConflictError('Attendance must be frozen before payroll calculation');
  }

  const summariesByEmployee = new Map(
    frozenSummaries.map((input) => [
      input.employeeId,
      JSON.parse(input.notes ?? '{}') as FrozenAttendanceSummary
    ])
  );

  const employeeIds = Array.from(summariesByEmployee.keys());
  const employees = await tx.employee.findMany({
    where: {
      tenantId: session.tenantId,
      id: {
        in: employeeIds
      }
    },
    select: {
      id: true,
      displayName: true,
      employeeCode: true
    }
  });

  const runsCompany = await tx.tenantSettings.findUnique({
    where: {
      tenantId: session.tenantId
    },
    select: {
      legalCompanyName: true,
      brandingName: true,
      logoUrl: true,
      officeAddressStreetName: true,
      officeAddressLandmark: true,
      officeAddressCity: true,
      officeAddressState: true,
      officeAddressPostalCode: true,
      officeAddressCountry: true,
      registeredAddress: true
    }
  });
  const runCompanySnapshot = buildPayslipCompanySnapshot(runsCompany);

  // A repeat calculation replaces the earlier draft run; a reviewed run already blocked it above.
  await tx.payrollRun.deleteMany({ where: { payrollPeriodId: period.id, status: 'draft' } });

  const run = await tx.payrollRun.create({
    data: {
      tenantId: session.tenantId,
      payrollPeriodId: period.id,
      status: 'draft',
      createdByMembershipId: session.membershipId
    }
  });

  const runEmployees = await Promise.all(
    employees.map(async (employee) => {
      const summary = summariesByEmployee.get(employee.id);

      if (!summary) {
        return tx.payrollRunEmployee.create({
          data: {
            payrollRunId: run.id,
            employeeId: employee.id,
            attendanceSummaryJson: {},
            calculationSummaryJson: {
              reason: 'Missing frozen attendance summary'
            },
            earningsTotal: zero(),
            deductionsTotal: zero(),
            netPay: zero(),
            status: 'missing_assignment'
          }
        });
      }

      const assignment = await getEffectiveAssignment(session.tenantId, employee.id, period.endDate);

      if (!assignment) {
        return tx.payrollRunEmployee.create({
          data: {
            payrollRunId: run.id,
            employeeId: employee.id,
            attendanceSummaryJson: summary,
            calculationSummaryJson: {
              reason: 'Missing salary assignment'
            },
            earningsTotal: zero(),
            deductionsTotal: zero(),
            netPay: zero(),
            status: 'missing_assignment'
          }
        });
      }

      const employeeVariableInputs = variableInputs.filter((input) => input.employeeId === employee.id);
      const inputTotals = employeeVariableInputs.reduce<Record<string, number>>((acc, input) => {
        const key = normalizeCode(input.inputType);
        acc[key] = (acc[key] ?? 0) + toNumber(input.amountOrValue);
        return acc;
      }, {});
      const recurringInputTotals = new Map(
        assignment.recurringInputValues.map((value) => [value.salaryComponentId, toNumber(value.amount)])
      );

      const lines: Array<{
        componentId: string | null;
        componentName: string;
        componentCode: string;
        componentType: 'earning' | 'deduction';
        calculationMode: 'fixed' | 'formula' | 'input_based';
        prorationMethod: SalaryProrationMethod;
        plannedAmount: number;
        monthlyAmount: number;
        lopDays: number;
        divisor: number;
        lopDeduction: number;
        salaryEligibleDays: number;
        joiningProrationApplied: boolean;
        creditedAmount: number;
        amount: number;
        prorateForLossOfPay: boolean;
      }> = assignment.salaryStructure.components.map((structureComponent) => {
        const component = structureComponent.salaryComponent;
        const structureProrationMethod = assignment.salaryStructure.prorationMethod;
        const plannedAmount =
          structureComponent.valueMode === 'percent'
            ? assignment.monthlyGross.toNumber() * (structureComponent.amountOrPercent.toNumber() / 100)
            : structureComponent.amountOrPercent.toNumber();
        let monthlyAmount = plannedAmount;

        if (component.calculationMode === 'input_based' && component.inputBehavior === 'employee_recurring') {
          monthlyAmount = recurringInputTotals.get(component.id) ?? 0;
        } else if (component.calculationMode === 'input_based' && component.inputBehavior === 'per_payroll') {
          monthlyAmount = inputTotals[normalizeCode(component.code)] ?? 0;
        }

        const roundedPlannedAmount = Number(plannedAmount.toFixed(2));
        const proratedAmount = calculatePayrollComponentProration({
          monthlyAmount,
          componentType: component.componentType,
          isProratable: component.isProratable,
          prorationMethod: structureProrationMethod,
          attendanceSummary: summary
        });

        return {
          componentId: component.id,
          componentName: component.name,
          componentCode: component.code,
          componentType: component.componentType,
          calculationMode: component.calculationMode,
          prorateForLossOfPay: component.isProratable,
          prorationMethod: structureProrationMethod,
          monthlyAmount: proratedAmount.monthlyAmount,
          lopDays: proratedAmount.lopDays,
          divisor: proratedAmount.divisor,
          lopDeduction: proratedAmount.lopDeduction,
          salaryEligibleDays: proratedAmount.salaryEligibleDays,
          joiningProrationApplied: proratedAmount.joiningProrationApplied,
          plannedAmount: roundedPlannedAmount,
          creditedAmount: proratedAmount.creditedAmount,
          amount: proratedAmount.creditedAmount
        };
      });

      Object.entries(inputTotals).forEach(([key, value]) => {
        const alreadyCovered = lines.some((line) => normalizeCode(line.componentCode) === key);

        if (alreadyCovered) {
          return;
        }

        lines.push({
          componentId: null,
          componentName: key.toLowerCase().replace(/_/g, ' '),
          componentCode: key,
          componentType: value < 0 ? 'deduction' : 'earning',
          calculationMode: 'input_based',
          prorationMethod: assignment.salaryStructure.prorationMethod,
          monthlyAmount: Number(value.toFixed(2)),
          lopDays: 0,
          divisor: 0,
          lopDeduction: 0,
          salaryEligibleDays: 0,
          joiningProrationApplied: false,
          prorateForLossOfPay: false,
          plannedAmount: 0,
          creditedAmount: Number(value.toFixed(2)),
          amount: Number(value.toFixed(2))
        });
      });

      const earningsTotal = Number(
        lines
          .filter((line) => line.componentType === 'earning')
          .reduce((total, line) => total + Math.max(0, line.creditedAmount), 0)
          .toFixed(2)
      );
      const deductionsTotal = Number(
        lines
          .filter((line) => line.componentType === 'deduction')
          .reduce((total, line) => total + Math.abs(line.creditedAmount), 0)
          .toFixed(2)
      );
      const netPay = Number((earningsTotal - deductionsTotal).toFixed(2));

      return tx.payrollRunEmployee.create({
        data: {
          payrollRunId: run.id,
          employeeId: employee.id,
          attendanceSummaryJson: summary,
          calculationSummaryJson: {
            company: runCompanySnapshot,
            assignment: {
              id: assignment.id,
              salaryStructureId: assignment.salaryStructureId,
              salaryStructureName: assignment.salaryStructure.name,
              monthlyGross: assignment.monthlyGross.toNumber(),
              monthlyCtc: assignment.monthlyCtc?.toNumber() ?? null
            },
            lines
          },
          earningsTotal: decimal(earningsTotal),
          deductionsTotal: decimal(deductionsTotal),
          netPay: decimal(netPay),
          status: 'calculated'
        }
      });
    })
  );

  await tx.payrollPeriod.update({
    where: {
      id: period.id
    },
    data: {
      status: 'draft_calculated'
    }
  });

  await logAuditEvent('payroll run calculated', {
    tenantId: session.tenantId,
    periodId,
    runId: run.id,
    membershipId: session.membershipId,
    employeeCount: runEmployees.length
  }, session, tx);

  return {
    id: run.id,
    status: run.status,
    runType: run.runType,
    companyName: runsCompany?.brandingName || runsCompany?.legalCompanyName || 'Tenant payroll',
    createdAt: run.createdAt.toISOString()
  };
};

export const getPayrollRunDetail = async (runId: string, session: TenantScopedSession) => {
  const run = await getPayrollRunOrThrow(runId, session.tenantId);
  ensureTenantScope(run.tenantId, session);
  const period = await getPayrollPeriodOrThrow(run.payrollPeriodId, run.tenantId);
  const monthDays = getDayOverlapCount(period.startDate, period.endDate, period.startDate, period.endDate);

  const [runEmployees, tenantSettings] = await Promise.all([
    prisma.payrollRunEmployee.findMany({
      where: {
        payrollRunId: run.id
      },
      include: {
        employee: {
          select: {
            ...employeePayslipProfileSelect,
            departmentId: true
          }
        }
      },
      orderBy: {
        employee: {
          displayName: 'asc'
        }
      }
    }),
    prisma.tenantSettings.findUnique({
      where: {
        tenantId: run.tenantId
      },
      select: {
        legalCompanyName: true,
        brandingName: true,
        logoUrl: true,
        officeAddressStreetName: true,
        officeAddressLandmark: true,
        officeAddressCity: true,
        officeAddressState: true,
        officeAddressPostalCode: true,
        officeAddressCountry: true,
        registeredAddress: true
      }
    })
  ]);

  const currentCompanySnapshot = buildPayslipCompanySnapshot(tenantSettings);

  const employees = await Promise.all(
    runEmployees.map(async (item) => {
      const parsedAttendanceSummary = parseFrozenAttendanceSummaryNotes(
        item.attendanceSummaryJson as string | null
      );
      const offDays =
        parsedAttendanceSummary?.offDays ??
        (await getPayrollOffDaysForEmployee(
          {
            id: item.employeeId,
            tenantId: run.tenantId,
            departmentId: item.employee.departmentId ?? null,
            office: item.employee.office ?? null
          },
          period.startDate,
          period.endDate
        ).catch(() => null));
      const calculationCompany = (
        item.calculationSummaryJson as { company?: PayslipCompanySnapshot } | null
      )?.company;
      const payslipCompany = calculationCompany ?? currentCompanySnapshot;

      return {
        id: item.id,
        employeeId: item.employeeId,
        employeeName: item.employee.displayName,
        employeeCode: item.employee.employeeCode,
        payslipProfile: {
          companyName: payslipCompany.name,
          companyLogoUrl: payslipCompany.logoUrl,
          companyAddressLines: payslipCompany.officeAddressLines,
          employeeName: item.employee.displayName,
          employeeCode: item.employee.employeeCode,
          gender: item.employee.personalDetails?.gender ?? null,
          joinDate: item.employee.joinDate?.toISOString() ?? null,
          designation: item.employee.jobTitleRecord?.title ?? item.employee.designation,
          department: item.employee.department?.name ?? null,
          location: item.employee.officeRecord?.name ?? item.employee.office,
          panNumber: item.employee.statutoryDetails?.panNumber ?? null,
          uanNumber: item.employee.statutoryDetails?.uanNumber ?? null,
          pfAccountNumber: item.employee.statutoryDetails?.epsAccountNumber ?? null,
          bankName: item.employee.bankDetails?.bankName ?? null,
          bankAccountNumber: item.employee.bankDetails?.bankAccountNumber ?? null
        },
        status: item.status,
        attendanceSummary: parsedAttendanceSummary
          ? {
              ...parsedAttendanceSummary,
              monthDays,
              offDays: parsedAttendanceSummary.offDays ?? offDays ?? 0,
              halfDayDays: parsedAttendanceSummary.halfDayDays,
              lateMarkCount: parsedAttendanceSummary.lateMarkCount
            }
          : (item.attendanceSummaryJson as Partial<FrozenAttendanceSummary>),
        calculationSummary: item.calculationSummaryJson as {
          reason?: string;
          assignment?: {
            id: string;
            salaryStructureId: string;
            salaryStructureName: string;
            monthlyGross: number;
            monthlyCtc: number | null;
          };
          lines?: Array<{
            componentId: string | null;
            componentName: string;
            componentCode: string;
            componentType: 'earning' | 'deduction';
            calculationMode: 'fixed' | 'formula' | 'input_based';
            prorateForLossOfPay?: boolean;
            plannedAmount: number;
            monthlyAmount?: number;
            prorationMethod?: SalaryProrationMethod;
            lopDays?: number;
            divisor?: number;
            lopDeduction?: number;
            salaryEligibleDays?: number;
            joiningProrationApplied?: boolean;
            creditedAmount: number;
            amount: number;
          }>;
        },
        earningsTotal: toNumber(item.earningsTotal),
        deductionsTotal: toNumber(item.deductionsTotal),
        netPay: toNumber(item.netPay)
      };
    })
  );

  return {
    id: run.id,
    status: run.status,
    runType: run.runType,
    payrollPeriodId: run.payrollPeriodId,
    payrollPeriodLabel: period.periodLabel,
    payrollPeriodMonth: period.periodMonth,
    payrollPeriodYear: period.periodYear,
    payrollPeriodStartDate: period.startDate.toISOString(),
    payrollPeriodEndDate: period.endDate.toISOString(),
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    employees
  };
};

export const reviewPayrollRun = async (runId: string, session: TenantScopedSession) => {
  const run = await getPayrollRunOrThrow(runId, session.tenantId);
  ensureTenantScope(run.tenantId, session);

  if (run.status !== 'draft') {
    throw new ConflictError('Only draft payroll runs can be reviewed');
  }

  const latestRun = await prisma.payrollRun.findFirst({
    where: { payrollPeriodId: run.payrollPeriodId },
    orderBy: { createdAt: 'desc' },
    select: { id: true }
  });

  if (latestRun && latestRun.id !== run.id) {
    throw new ConflictError('Only the latest payroll run of the month can be reviewed');
  }

  const [updatedRun] = await prisma.$transaction([
    prisma.payrollRun.update({
      where: {
        id: run.id
      },
      data: {
        status: 'reviewed',
        reviewedByMembershipId: session.membershipId
      }
    }),
    prisma.payrollPeriod.update({
      where: {
        id: run.payrollPeriodId
      },
      data: {
        status: 'approved'
      }
    })
  ]);

  await logAuditEvent('payroll run reviewed', {
    tenantId: session.tenantId,
    runId,
    membershipId: session.membershipId
  }, session);

  return {
    id: updatedRun.id,
    status: updatedRun.status
  };
};

export const finalizePayrollRun = async (runId: string, session: TenantScopedSession) => {
  const run = await getPayrollRunOrThrow(runId, session.tenantId);
  ensureTenantScope(run.tenantId, session);

  if (run.status !== 'reviewed') {
    throw new ConflictError('Only reviewed payroll runs can be finalized');
  }

  const [period, runEmployees, tenantSettings] = await Promise.all([
    getPayrollPeriodOrThrow(run.payrollPeriodId, session.tenantId),
    prisma.payrollRunEmployee.findMany({
      where: {
        payrollRunId: run.id
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            employeeCode: true
          }
        }
      }
    }),
    prisma.tenantSettings.findUnique({
      where: {
        tenantId: session.tenantId
      },
      select: {
        legalCompanyName: true,
        brandingName: true,
        logoUrl: true,
        officeAddressStreetName: true,
        officeAddressLandmark: true,
        officeAddressCity: true,
        officeAddressState: true,
        officeAddressPostalCode: true,
        officeAddressCountry: true,
        registeredAddress: true
      }
    })
  ]);

  const bucket = getFirebaseAdminStorage().bucket();
  const currentCompanySnapshot = buildPayslipCompanySnapshot(tenantSettings);

  const finalizedPayslipArtifacts = await Promise.all(
    runEmployees
      .filter((runEmployee) => runEmployee.status !== 'missing_assignment')
      .map(async (runEmployee) => {
        const calculationSummary = (runEmployee.calculationSummaryJson ?? {}) as {
          company?: PayslipCompanySnapshot;
          lines?: Array<Record<string, unknown>>;
        };
        const payslipCompany = calculationSummary.company ?? currentCompanySnapshot;
        const frozenCalculationSummary = {
          ...calculationSummary,
          company: payslipCompany
        };
        const fileName = `payslip-${String(period.periodYear)}-${String(period.periodMonth).padStart(2, '0')}-${runEmployee.employee.employeeCode ?? runEmployee.employeeId}.json`;
        const storagePath = `tenants/${session.tenantId}/payroll/${String(period.periodYear)}-${String(period.periodMonth).padStart(2, '0')}/${runEmployee.employeeId}/${fileName}`;
        const buffer = buildPayslipFileBuffer({
          companyName: payslipCompany.name,
          companyAddressLines: payslipCompany.officeAddressLines,
          employeeName: runEmployee.employee.displayName,
          employeeCode: runEmployee.employee.employeeCode ?? null,
          periodLabel: period.periodLabel,
          grossEarnings: toNumber(runEmployee.earningsTotal),
          totalDeductions: toNumber(runEmployee.deductionsTotal),
          netPay: toNumber(runEmployee.netPay),
          lines: calculationSummary.lines ?? []
        });
        const storageFile = bucket.file(storagePath);

        await storageFile.save(buffer, {
          resumable: false,
          metadata: {
            contentType: 'application/json'
          }
        });

        const [fileUrl] = await storageFile.getSignedUrl({
          action: 'read',
          expires: '03-01-2500'
        });

        return {
          runEmployeeId: runEmployee.id,
          employeeId: runEmployee.employeeId,
          fileName,
          fileUrl,
          grossEarnings: runEmployee.earningsTotal,
          totalDeductions: runEmployee.deductionsTotal,
          netPay: runEmployee.netPay,
          calculationSummaryJson: frozenCalculationSummary
        };
      })
  );

  await prisma.$transaction(
    async (tx) => {
      for (const artifact of finalizedPayslipArtifacts) {
        await tx.payslip.upsert({
          where: {
            employeeId_payrollPeriodId: {
              employeeId: artifact.employeeId,
              payrollPeriodId: period.id
            }
          },
          update: {
            title: `${period.periodLabel} payslip`,
            fileName: artifact.fileName,
            fileUrl: artifact.fileUrl,
            grossEarnings: artifact.grossEarnings,
            totalDeductions: artifact.totalDeductions,
            netPay: artifact.netPay,
            payrollRunEmployeeId: artifact.runEmployeeId,
            publishedAt: new Date()
          },
          create: {
            tenantId: session.tenantId,
            payrollPeriodId: period.id,
            employeeId: artifact.employeeId,
            payrollRunEmployeeId: artifact.runEmployeeId,
            title: `${period.periodLabel} payslip`,
            fileName: artifact.fileName,
            fileUrl: artifact.fileUrl,
            grossEarnings: artifact.grossEarnings,
            totalDeductions: artifact.totalDeductions,
            netPay: artifact.netPay,
            publishedAt: new Date()
          }
        });

        await tx.payrollRunEmployee.update({
          where: {
            id: artifact.runEmployeeId
          },
          data: {
            status: 'finalized',
            calculationSummaryJson: artifact.calculationSummaryJson as unknown as Prisma.InputJsonValue
          }
        });
      }

    const finalizedRun = await tx.payrollRun.updateMany({
      where: {
        id: run.id,
        status: 'reviewed'
      },
      data: {
        status: 'finalized',
        finalizedByMembershipId: session.membershipId
      }
    });

    if (finalizedRun.count !== 1) {
      throw new ConflictError('Payroll run is already being finalized or has already been finalized');
    }

    await tx.payrollPeriod.update({
      where: {
        id: period.id
      },
      data: {
        status: 'finalized',
        finalizedAt: new Date()
      }
    });
    },
    {
      timeout: 20000
    }
  );

  await Promise.all(
    finalizedPayslipArtifacts.map((artifact) =>
      notifyEvent({
        tenantId: session.tenantId,
        eventType: 'payroll.payslip_published',
        actorMembershipId: session.membershipId,
        recipientEmployeeIds: [artifact.employeeId],
        entityType: 'payslip',
        entityId: artifact.employeeId,
        title: 'Payslip available',
        message: `${period.periodLabel} payslip is now available to view.`,
        actionUrl: '/ess/profile?tab=payslips',
        metadata: {
          payrollPeriodId: period.id,
          employeeId: artifact.employeeId
        }
      })
    )
  );

  await logAuditEvent('payroll run finalized', {
    tenantId: session.tenantId,
    runId,
    periodId: period.id,
    membershipId: session.membershipId
  }, session);

  return {
    id: run.id,
    status: 'finalized' satisfies PayrollRunStatus
  };
};

export const listPayrollPayslipsForEmployee = async (
  employeeId: string,
  tenantId: string
) =>
  prisma.payslip.findMany({
    where: {
      tenantId,
      employeeId,
      publishedAt: {
        not: null
      }
    },
    orderBy: [
      {
        payrollPeriod: {
          periodYear: 'desc'
        }
      },
      {
        payrollPeriod: {
          periodMonth: 'desc'
        }
      }
    ],
    include: {
      payrollPeriod: {
        select: {
          periodMonth: true,
          periodYear: true
        }
      }
    }
  });

export const payrollManagementUtils = {
  normalizeCode,
  getMonthDateRange,
  getSalaryRevisionDates,
  getDayOverlapCount,
  calculateFrozenAttendanceSummary,
  buildFrozenAttendanceSummaryFromReport,
  ensurePayrollAttendanceSessionsClosed,
  calculateLossOfPayDeductionBase,
  calculatePayrollComponentProration,
  getPayrollScheduleDaySnapshot,
  getPayrollAttendanceDayValue
};
