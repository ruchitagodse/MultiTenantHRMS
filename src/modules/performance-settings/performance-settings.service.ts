import {
  Prisma,
  PerformanceReviewColumnDataType,
  PerformanceReviewColumnFilledBy,
  PerformanceReviewColumnType,
  PerformanceReviewComputedScope,
  PerformanceReviewFinalScoreAggregation,
  PerformanceReviewOwner,
  PerformanceReviewRoleCompletionStatus,
  PerformanceReviewTemplateCadence,
  PerformanceReviewTemplateStatus,
  PerformanceReviewWorkflowRole,
  PerformanceReviewWorkflowStatus,
  Weekday
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  performanceSettingsRepository,
  type AssignableEmployeeRecord,
  type EmployeePerformanceReviewDetailRecord,
  type EmployeePerformanceReviewRecord,
  type EmployeeSelfPerformanceReviewRecord,
  type DuePerformanceReviewTemplateRecord,
  type PerformanceReviewColumnRecord,
  type PerformanceReviewDefinitionRecord,
  type PerformancePeriodSettingsRecord,
  type PerformanceReviewScoreBandRecord,
  type PerformanceReviewTemplateAssignmentRecord,
  type PerformanceReviewTemplatePreparationRecord,
  type PerformanceReviewTemplateRecord
} from '@/modules/performance-settings/performance-settings.repository';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import {
  formatDateKeyInTimeZone
} from '@/shared/config/timezone-date-time';
import { DEFAULT_TIMEZONE, normalizeTimezone } from '@/shared/config/timezones';
import { logger } from '@/shared/logging/logger';
import { prisma } from '@/shared/db/prisma';

type PerformanceSettingsContext = TenantScopedSession | PlatformAdminSession;

const SUPPORTED_COMPUTED_OPERATIONS = ['sum', 'average', 'min', 'max', 'multiply'] as const;
const SUPPORTED_DOWN_ROWS_OPERATIONS = ['sum', 'average', 'min', 'max'] as const;
const PERFORMANCE_REVIEW_TEMPLATE_CADENCE_VALUES = [
  'weekly',
  'monthly',
  'quarterly',
  'half_yearly',
  'yearly'
] as const;
const PERFORMANCE_REVIEW_TEMPLATE_OWNER_PATH_VALUES = ['hr', 'manager'] as const;
const PERFORMANCE_REVIEW_TEMPLATE_TRANSITION_VALUES = ['closed'] as const;
const PERFORMANCE_REVIEW_WEEKDAY_VALUES = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
] as const;
const PERFORMANCE_REVIEW_PREPARE_DEFAULT_ROW_COUNT = 10 as const;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PERFORMANCE_REVIEW_LIFECYCLE_ACTOR_USER_ID = 'internal_scheduler';
const PERFORMANCE_REVIEW_LIFECYCLE_BATCH_LIMIT = 100;

const performanceReviewDefinitionSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Performance review name must be at least 2 characters')
    .max(120, 'Performance review name must be 120 characters or fewer'),
  ownedBy: z.nativeEnum(PerformanceReviewOwner),
  finalScoreEnabled: z.boolean().optional(),
  finalScoreValueColumnId: z.string().min(1).optional().nullable(),
  finalScoreWeightColumnId: z.string().min(1).optional().nullable(),
  finalScoreMethod: z.nativeEnum(PerformanceReviewFinalScoreAggregation).optional().nullable()
});

const updatePerformanceReviewDefinitionSchema = performanceReviewDefinitionSchema
  .partial()
  .extend({
    performanceReviewDefinitionId: z.string().min(1),
    tenantId: z.string().min(1)
  });

const performanceReviewTemplateOwnerPathSchema = z.enum(
  PERFORMANCE_REVIEW_TEMPLATE_OWNER_PATH_VALUES
);
const performanceReviewTemplateCadenceSchema = z.enum(
  PERFORMANCE_REVIEW_TEMPLATE_CADENCE_VALUES
);
const performanceReviewTemplateDateSchema = z
  .string()
  .regex(ISO_DATE_PATTERN, 'Use YYYY-MM-DD date format');
const performanceReviewTemplateTransitionSchema = z.enum(
  PERFORMANCE_REVIEW_TEMPLATE_TRANSITION_VALUES
);
const performanceReviewWeekdaySchema = z.enum(PERFORMANCE_REVIEW_WEEKDAY_VALUES);
const performanceReviewPeriodSettingsSchema = z.object({
  tenantId: z.string().min(1),
  weekStartsOn: performanceReviewWeekdaySchema.default(Weekday.monday),
  fiscalYearStartMonth: z.number().int().min(1).max(12).default(4)
});
const performanceReviewCloneForwardSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1)
});

const performanceReviewTemplateFields = {
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewDefinitionId: z.string().min(1),
  templateName: z
    .string()
    .trim()
    .min(2, 'Template name must be at least 2 characters')
    .max(120, 'Template name must be 120 characters or fewer'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer')
    .optional()
    .nullable(),
  cycleName: z
    .string()
    .trim()
    .min(2, 'Cycle name must be at least 2 characters')
    .max(120, 'Cycle name must be 120 characters or fewer'),
  cadence: performanceReviewTemplateCadenceSchema,
  periodStart: performanceReviewTemplateDateSchema,
  periodEnd: performanceReviewTemplateDateSchema
} satisfies Record<string, z.ZodTypeAny>;

const performanceReviewTemplateBaseSchema = z.object(performanceReviewTemplateFields);

const performanceReviewTemplateSchema = performanceReviewTemplateBaseSchema.superRefine((input, ctx) => {
    if (new Date(input.periodEnd) < new Date(input.periodStart)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Period end must be on or after period start',
        path: ['periodEnd']
      });
    }
  });

const updatePerformanceReviewTemplateSchema = performanceReviewTemplateBaseSchema.extend({
  performanceReviewTemplateId: z.string().min(1)
}).superRefine((input, ctx) => {
  if (new Date(input.periodEnd) < new Date(input.periodStart)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Period end must be on or after period start',
      path: ['periodEnd']
    });
  }
});

const updatePerformanceReviewTemplateStatusSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  status: performanceReviewTemplateTransitionSchema
});

const performanceReviewTemplatePrepareCellSchema = z.object({
  performanceReviewColumnId: z.string().min(1),
  value: z.string().max(500).nullable().optional()
});

const performanceReviewTemplatePrepareRowSchema = z.object({
  rowOrder: z.number().int().min(1).max(PERFORMANCE_REVIEW_PREPARE_DEFAULT_ROW_COUNT),
  cells: z.array(performanceReviewTemplatePrepareCellSchema)
});

const performanceReviewTemplatePrepareSaveSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  rows: z
    .array(performanceReviewTemplatePrepareRowSchema)
    .length(PERFORMANCE_REVIEW_PREPARE_DEFAULT_ROW_COUNT)
});

const performanceReviewTemplateAssignmentsFiltersSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  search: z.string().trim().max(120).optional()
});

const createPerformanceReviewTemplateAssignmentsSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  assignMode: z.enum(['selected', 'all']).default('selected'),
  employeeIds: z.array(z.string().min(1)).default([]),
  search: z.string().trim().max(120).optional()
});

const deletePerformanceReviewTemplateAssignmentSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  employeeId: z.string().min(1)
});

const performanceReviewRecordFiltersSchema = z
  .object({
    tenantId: z.string().min(1),
    ownerPath: performanceReviewTemplateOwnerPathSchema,
    performanceReviewTemplateId: z.string().min(1),
    employeeName: z.string().trim().max(120).optional(),
    createdFrom: performanceReviewTemplateDateSchema.optional(),
    createdTo: performanceReviewTemplateDateSchema.optional()
  })
  .superRefine((input, ctx) => {
    if (input.createdFrom && input.createdTo) {
      if (new Date(input.createdTo) < new Date(input.createdFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Filter end date must be on or after filter start date',
          path: ['createdTo']
        });
      }
    }
  });

const performanceReviewRecordDetailSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1)
});

const employeeSelfPerformanceReviewFiltersSchema = z
  .object({
    tenantId: z.string().min(1),
    seriesId: z.string().trim().min(1).max(120).optional(),
    performanceReviewName: z.string().trim().max(120).optional(),
    templateName: z.string().trim().max(120).optional(),
    cycleName: z.string().trim().max(120).optional(),
    periodStartFrom: performanceReviewTemplateDateSchema.optional(),
    periodEndTo: performanceReviewTemplateDateSchema.optional()
  })
  .superRefine((input, ctx) => {
    if (input.periodStartFrom && input.periodEndTo) {
      if (new Date(input.periodEndTo) < new Date(input.periodStartFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Filter end date must be on or after filter start date',
          path: ['periodEndTo']
        });
      }
    }
  });

const managerTeamDashboardFiltersSchema = z
  .object({
    tenantId: z.string().min(1),
    reportEmployeeId: z.string().trim().min(1).max(120).optional(),
    seriesId: z.string().trim().min(1).max(120).optional(),
    performanceReviewName: z.string().trim().max(120).optional(),
    periodStartFrom: performanceReviewTemplateDateSchema.optional(),
    periodEndTo: performanceReviewTemplateDateSchema.optional()
  })
  .superRefine((input, ctx) => {
    if (input.periodStartFrom && input.periodEndTo) {
      if (new Date(input.periodEndTo) < new Date(input.periodStartFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Filter end date must be on or after filter start date',
          path: ['periodEndTo']
        });
      }
    }
  });

const hrPerformanceDashboardFiltersSchema = z.object({
  tenantId: z.string().min(1),
  seriesId: z.string().trim().min(1).max(120).optional(),
  performanceReviewName: z.string().trim().max(120).optional()
});

const hrEmployeePerformanceFiltersSchema = z
  .object({
    tenantId: z.string().min(1),
    employeeName: z.string().trim().max(120).optional(),
    employeeCode: z.string().trim().max(120).optional(),
    departmentId: z.string().trim().min(1).max(120).optional(),
    managerEmployeeId: z.string().trim().min(1).max(120).optional(),
    performanceReviewName: z.string().trim().max(120).optional(),
    cycleName: z.string().trim().max(120).optional(),
    periodStartFrom: performanceReviewTemplateDateSchema.optional(),
    periodEndTo: performanceReviewTemplateDateSchema.optional(),
    status: z
      .enum([
        'awaiting_employee',
        'awaiting_manager',
        'awaiting_hr',
        'finalized',
        'unscored'
      ])
      .optional(),
    ownedBy: z.enum(['all', 'hr', 'manager']).optional()
  })
  .superRefine((input, ctx) => {
    if (input.periodStartFrom && input.periodEndTo) {
      if (new Date(input.periodEndTo) < new Date(input.periodStartFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Filter end date must be on or after filter start date',
          path: ['periodEndTo']
        });
      }
    }
  });

const hrEmployeePerformanceDetailSchema = z
  .object({
    tenantId: z.string().min(1),
    employeeId: z.string().min(1),
    performanceReviewName: z.string().trim().max(120).optional(),
    cycleName: z.string().trim().max(120).optional(),
    periodStartFrom: performanceReviewTemplateDateSchema.optional(),
    periodEndTo: performanceReviewTemplateDateSchema.optional(),
    status: z
      .enum([
        'awaiting_employee',
        'awaiting_manager',
        'awaiting_hr',
        'finalized',
        'unscored'
      ])
      .optional(),
    ownedBy: z.enum(['all', 'hr', 'manager']).optional()
  })
  .superRefine((input, ctx) => {
    if (input.periodStartFrom && input.periodEndTo) {
      if (new Date(input.periodEndTo) < new Date(input.periodStartFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Filter end date must be on or after filter start date',
          path: ['periodEndTo']
        });
      }
    }
  });

const employeeSelfPerformanceReviewDetailSchema = z.object({
  tenantId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1)
});

const employeeSelfPerformanceReviewSaveCellSchema = z.object({
  rowOrder: z.number().int().min(1).max(PERFORMANCE_REVIEW_PREPARE_DEFAULT_ROW_COUNT),
  performanceReviewColumnId: z.string().min(1),
  value: z.string().max(500).nullable().optional()
});

const employeeSelfPerformanceReviewSaveSchema = z.object({
  tenantId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1),
  versionToken: z.string().min(1),
  cells: z.array(employeeSelfPerformanceReviewSaveCellSchema)
});

const ownerPerformanceReviewSaveSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1),
  versionToken: z.string().min(1),
  cells: z.array(employeeSelfPerformanceReviewSaveCellSchema)
});

const employeeSelfPerformanceReviewSubmitSchema = z.object({
  tenantId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1),
  versionToken: z.string().min(1)
});

const ownerPerformanceReviewSubmitSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1),
  versionToken: z.string().min(1)
});

const performanceReviewWorkflowRoleSchema = z.enum(['employee', 'manager', 'hr']);

const employeeSelfPerformanceReviewSendBackSchema = z.object({
  tenantId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1),
  targetRole: performanceReviewWorkflowRoleSchema,
  versionToken: z.string().min(1)
});

const ownerPerformanceReviewSendBackSchema = z.object({
  tenantId: z.string().min(1),
  ownerPath: performanceReviewTemplateOwnerPathSchema,
  performanceReviewTemplateId: z.string().min(1),
  employeePerformanceReviewId: z.string().min(1),
  targetRole: performanceReviewWorkflowRoleSchema,
  versionToken: z.string().min(1)
});

const performanceReviewScoreBandSchema = z.object({
  id: z.string().min(1).optional(),
  label: z.string().trim().min(1).max(80),
  lowerBound: z.number().finite(),
  upperBound: z.number().finite(),
  displayOrder: z.number().int().min(1).max(999),
  color: z.string().trim().max(32).optional().nullable()
});

const performanceReviewScoreBandsSchema = z.object({
  tenantId: z.string().min(1),
  bands: z.array(performanceReviewScoreBandSchema).min(1)
});

const performanceReviewTemplateFiltersSchema = z
  .object({
    tenantId: z.string().min(1),
    ownerPath: performanceReviewTemplateOwnerPathSchema,
    visibilityScope: z.enum(['owner', 'all']).optional(),
    performanceReviewDefinitionId: z.string().trim().optional(),
    templateName: z.string().trim().optional(),
    cycleName: z.string().trim().optional(),
    cadence: performanceReviewTemplateCadenceSchema.optional(),
    periodStartFrom: performanceReviewTemplateDateSchema.optional(),
    periodEndTo: performanceReviewTemplateDateSchema.optional()
  })
  .superRefine((input, ctx) => {
    if (input.periodStartFrom && input.periodEndTo) {
      if (new Date(input.periodEndTo) < new Date(input.periodStartFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Filter end date must be on or after filter start date',
          path: ['periodEndTo']
        });
      }
    }
  });

const performanceReviewColumnSchema = z.object({
  tenantId: z.string().min(1),
  performanceReviewDefinitionId: z.string().min(1),
  columnName: z
    .string()
    .trim()
    .min(1, 'Column name is required')
    .max(120, 'Column name must be 120 characters or fewer'),
  dataType: z.nativeEnum(PerformanceReviewColumnDataType),
  filledBy: z.nativeEnum(PerformanceReviewColumnFilledBy),
  type: z.nativeEnum(PerformanceReviewColumnType),
  displayOrder: z.number().int().min(1).max(999),
  ratingMin: z.number().int().optional().nullable(),
  ratingMax: z.number().int().optional().nullable(),
  computedOperation: z.string().trim().max(80).optional().nullable(),
  computedSourceColumnIds: z.array(z.string().min(1)).optional().nullable(),
  computedScope: z
    .union([
      z.literal(PerformanceReviewComputedScope.per_row),
      z.literal(PerformanceReviewComputedScope.down_rows),
      z.null()
    ])
    .optional()
});

const updatePerformanceReviewColumnSchema = performanceReviewColumnSchema.partial().extend({
  performanceReviewColumnId: z.string().min(1),
  tenantId: z.string().min(1)
});

const isScorableDataType = (dataType: PerformanceReviewColumnDataType) =>
  dataType === PerformanceReviewColumnDataType.rating ||
  dataType === PerformanceReviewColumnDataType.number ||
  dataType === PerformanceReviewColumnDataType.computed;

const isNumericComputedSourceDataType = (dataType: PerformanceReviewColumnDataType) =>
  dataType === PerformanceReviewColumnDataType.rating ||
  dataType === PerformanceReviewColumnDataType.number ||
  dataType === PerformanceReviewColumnDataType.computed;

const ensureTenantScope = (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Performance review settings');
  }
};

const ensureTenantAdmin = (ctx: PerformanceSettingsContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for performance review settings');
  }
};

const ensureManagerEssActor = (ctx: PerformanceSettingsContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'employee') {
    throw new ForbiddenError(
      'Manager ESS session required for manager-owned performance review templates'
    );
  }
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'performance-settings',
    auditEvent: true,
    message,
    ...payload
  });
};

const formatPerformanceReviewDefinition = (
  definition: PerformanceReviewDefinitionRecord
) => ({
  id: definition.id,
  tenantId: definition.tenantId,
  name: definition.name,
  ownedBy: definition.ownedBy,
  finalScoreConfig: definition.finalScoreEnabled
    ? {
        enabled: true,
        method: definition.finalScoreAggregation,
        valueColumnId: definition.finalScoreColumnId,
        weightColumnId: definition.finalScoreWeightColumnId,
        valueColumn: definition.finalScoreColumn
          ? {
              id: definition.finalScoreColumn.id,
              columnName: definition.finalScoreColumn.columnName,
              dataType: definition.finalScoreColumn.dataType,
              filledBy: definition.finalScoreColumn.filledBy,
              type: definition.finalScoreColumn.columnType
            }
          : null
      }
    : {
        enabled: false,
        method: null,
        valueColumnId: null,
        weightColumnId: null,
        valueColumn: null
      },
  createdAt: definition.createdAt.toISOString(),
  updatedAt: definition.updatedAt.toISOString()
});

const formatPerformanceReviewScoreBand = (band: PerformanceReviewScoreBandRecord) => ({
  id: band.id,
  tenantId: band.tenantId,
  label: band.label,
  lowerBound: Number(band.lowerBound.toString()),
  upperBound: Number(band.upperBound.toString()),
  displayOrder: band.displayOrder,
  color: band.color,
  createdAt: band.createdAt.toISOString(),
  updatedAt: band.updatedAt.toISOString()
});

const formatPerformanceReviewColumn = (column: PerformanceReviewColumnRecord) => ({
  id: column.id,
  tenantId: column.tenantId,
  performanceReviewDefinitionId: column.performanceReviewDefinitionId,
  columnName: column.columnName,
  dataType: column.dataType,
  filledBy: column.filledBy,
  type: column.columnType,
  displayOrder: column.displayOrder,
  isScorable: isScorableDataType(column.dataType),
  ratingScale:
    column.dataType === PerformanceReviewColumnDataType.rating
      ? {
          min: column.ratingMin ?? 1,
          max: column.ratingMax ?? 5
        }
      : null,
  computedConfig:
    column.dataType === PerformanceReviewColumnDataType.computed
      ? {
          operation: column.computedOperation ?? '',
          sourceColumnIds: column.computedSources.map((source) => source.sourceColumnId),
          sourceColumns: column.computedSources.map((source) => ({
            id: source.sourceColumn.id,
            columnName: source.sourceColumn.columnName
          })),
          scope: column.computedScope
        }
      : null,
  createdAt: column.createdAt.toISOString(),
  updatedAt: column.updatedAt.toISOString()
});

const formatPerformanceReviewTemplate = (template: PerformanceReviewTemplateRecord) => ({
  id: template.id,
  tenantId: template.tenantId,
  performanceReviewDefinitionId: template.performanceReviewDefinitionId,
  seriesId: template.seriesId ?? template.id,
  parentTemplateId: template.parentTemplateId ?? null,
  autoRenew: template.autoRenew ?? true,
  isSeriesHead: (template.parentTemplateId ?? null) === null,
  performanceReviewName: template.performanceReviewDefinition.name,
  performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
  templateName: template.templateName,
  description: template.description,
  cycleName: template.cycleName,
  cadence: template.cadence,
  periodStart: template.periodStart.toISOString().slice(0, 10),
  periodEnd: template.periodEnd.toISOString().slice(0, 10),
  status: template.status,
  assignmentCount: template.assignmentCount ?? template.assignments?.length ?? 0,
  hasAssignedEmployees: (template.assignmentCount ?? template.assignments?.length ?? 0) > 0,
  performanceReviewCount:
    template.performanceReviewCount ?? template._count?.employeePerformanceReviews ?? 0,
  actions: ['Prepare', 'Assign', 'View Performance Review'] as const,
  createdAt: template.createdAt.toISOString(),
  updatedAt: template.updatedAt.toISOString()
});

const formatPerformancePeriodSettings = (
  settings: PerformancePeriodSettingsRecord
) => ({
  tenantId: settings.tenantId,
  weekStartsOn: settings.weekStartsOn,
  fiscalYearStartMonth: settings.fiscalYearStartMonth
});

const DEFAULT_PERFORMANCE_REVIEW_SCORE_BANDS = [
  { label: 'Poor', lowerBound: '1.00', upperBound: '1.99', displayOrder: 1, color: '#ef4444' },
  { label: 'Fair', lowerBound: '2.00', upperBound: '2.99', displayOrder: 2, color: '#f97316' },
  { label: 'Good', lowerBound: '3.00', upperBound: '3.99', displayOrder: 3, color: '#eab308' },
  {
    label: 'Very Good',
    lowerBound: '4.00',
    upperBound: '4.49',
    displayOrder: 4,
    color: '#22c55e'
  },
  {
    label: 'Excellent',
    lowerBound: '4.50',
    upperBound: '5.00',
    displayOrder: 5,
    color: '#0ea5e9'
  }
] as const;

const toPerformanceReviewTimezone = (timeZone: string) =>
  normalizeTimezone(timeZone) || DEFAULT_TIMEZONE;

const formatStoredDateKey = (value: Date) => value.toISOString().slice(0, 10);

const parseStoredDateKey = (value: string) => new Date(`${value}T00:00:00.000Z`);

const addDaysToDateKey = (value: string, days: number) => {
  const date = parseStoredDateKey(value);
  date.setUTCDate(date.getUTCDate() + days);
  return formatStoredDateKey(date);
};

const getMonthEndDateKey = (year: number, month: number) =>
  formatStoredDateKey(new Date(Date.UTC(year, month, 0)));

const getDateKeyParts = (value: string) => {
  if (!ISO_DATE_PATTERN.test(value)) {
    throw new ValidationError('Date value must be YYYY-MM-DD');
  }

  return {
    year: Number(value.slice(0, 4)),
    month: Number(value.slice(5, 7)),
    day: Number(value.slice(8, 10))
  };
};

const getWeekdayOffsetFromMonday = (weekday: Weekday) => {
  const index = PERFORMANCE_REVIEW_WEEKDAY_VALUES.indexOf(weekday);

  return index === -1 ? 0 : index;
};

const getWeekStartDateKey = (anchorDateKey: string, weekStartsOn: Weekday) => {
  const normalizedAnchor = parseStoredDateKey(anchorDateKey);
  const currentWeekdayIndex = (normalizedAnchor.getUTCDay() + 6) % 7;
  const targetWeekdayIndex = getWeekdayOffsetFromMonday(weekStartsOn);
  const diff = (currentWeekdayIndex - targetWeekdayIndex + 7) % 7;

  return addDaysToDateKey(anchorDateKey, -diff);
};

const getFiscalYearStartKey = (anchorDateKey: string, fiscalYearStartMonth: number) => {
  const normalizedAnchor = getDateKeyParts(anchorDateKey);
  const month = normalizedAnchor.month;
  const year =
    month >= fiscalYearStartMonth
      ? normalizedAnchor.year
      : normalizedAnchor.year - 1;

  return `${String(year).padStart(4, '0')}-${String(fiscalYearStartMonth).padStart(2, '0')}-01`;
};

const derivePeriodBounds = (input: {
  anchorDate: Date;
  cadence: PerformanceReviewTemplateCadence;
  settings: PerformancePeriodSettingsRecord;
}) => {
  const timeZone = toPerformanceReviewTimezone(input.settings.defaultTimezone);
  const anchorDateKey = formatDateKeyInTimeZone(input.anchorDate, timeZone);

  switch (input.cadence) {
    case PerformanceReviewTemplateCadence.weekly: {
      const periodStartKey = getWeekStartDateKey(anchorDateKey, input.settings.weekStartsOn);
      return {
        periodStart: parseStoredDateKey(periodStartKey),
        periodEnd: parseStoredDateKey(addDaysToDateKey(periodStartKey, 6))
      };
    }
    case PerformanceReviewTemplateCadence.monthly: {
      const { year, month } = getDateKeyParts(anchorDateKey);
      const periodStartKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;

      return {
        periodStart: parseStoredDateKey(periodStartKey),
        periodEnd: parseStoredDateKey(getMonthEndDateKey(year, month))
      };
    }
    case PerformanceReviewTemplateCadence.quarterly:
    case PerformanceReviewTemplateCadence.half_yearly:
    case PerformanceReviewTemplateCadence.yearly: {
      const fiscalYearStartKey = getFiscalYearStartKey(
        anchorDateKey,
        input.settings.fiscalYearStartMonth
      );
      const fiscalYearStart = getDateKeyParts(fiscalYearStartKey);
      const anchorParts = getDateKeyParts(anchorDateKey);
      const blockSizeMonths =
        input.cadence === PerformanceReviewTemplateCadence.quarterly
          ? 3
          : input.cadence === PerformanceReviewTemplateCadence.half_yearly
            ? 6
            : 12;
      const monthsFromFiscalStart =
        (anchorParts.year - fiscalYearStart.year) * 12 +
        (anchorParts.month - fiscalYearStart.month);
      const blockIndex = Math.floor(monthsFromFiscalStart / blockSizeMonths);
      const periodStart = new Date(
        Date.UTC(fiscalYearStart.year, fiscalYearStart.month - 1 + blockIndex * blockSizeMonths, 1)
      );
      const nextPeriodStart = new Date(
        Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + blockSizeMonths, 1)
      );

      return {
        periodStart,
        periodEnd: parseStoredDateKey(addDaysToDateKey(formatStoredDateKey(nextPeriodStart), -1))
      };
    }
    default:
      return {
        periodStart: parseStoredDateKey(anchorDateKey),
        periodEnd: parseStoredDateKey(anchorDateKey)
      };
  }
};

const formatFiscalYearLabel = (periodStart: Date, fiscalYearStartMonth: number) => {
  const { year, month: startMonth } = getDateKeyParts(formatStoredDateKey(periodStart));
  const endYear =
    fiscalYearStartMonth === 1
      ? year
      : startMonth >= fiscalYearStartMonth
        ? year + 1
        : year;

  return `FY${String(endYear)}`;
};

const deriveCycleNameForPeriod = (input: {
  cadence: PerformanceReviewTemplateCadence;
  periodStart: Date;
  periodEnd: Date;
  settings: PerformancePeriodSettingsRecord;
}) => {
  const periodStartKey = formatStoredDateKey(input.periodStart);
  const periodEndKey = formatStoredDateKey(input.periodEnd);

  switch (input.cadence) {
    case PerformanceReviewTemplateCadence.weekly:
      return `Week of ${periodStartKey}`;
    case PerformanceReviewTemplateCadence.monthly:
      return parseStoredDateKey(`${periodStartKey.slice(0, 7)}-01`).toLocaleString('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      });
    case PerformanceReviewTemplateCadence.quarterly: {
      const periodStartParts = getDateKeyParts(periodStartKey);
      const fiscalYearStart = getDateKeyParts(
        getFiscalYearStartKey(
          periodStartKey,
          input.settings.fiscalYearStartMonth
        )
      );
      const monthsFromFiscalStart =
        (periodStartParts.year - fiscalYearStart.year) * 12 +
        (periodStartParts.month - fiscalYearStart.month);
      const quarterNumber = Math.floor(monthsFromFiscalStart / 3) + 1;

      return `Q${String(quarterNumber)} ${formatFiscalYearLabel(input.periodStart, input.settings.fiscalYearStartMonth)}`;
    }
    case PerformanceReviewTemplateCadence.half_yearly: {
      const periodStartParts = getDateKeyParts(periodStartKey);
      const fiscalYearStart = getDateKeyParts(
        getFiscalYearStartKey(
          periodStartKey,
          input.settings.fiscalYearStartMonth
        )
      );
      const monthsFromFiscalStart =
        (periodStartParts.year - fiscalYearStart.year) * 12 +
        (periodStartParts.month - fiscalYearStart.month);
      const halfNumber = Math.floor(monthsFromFiscalStart / 6) + 1;

      return `H${String(halfNumber)} ${formatFiscalYearLabel(input.periodStart, input.settings.fiscalYearStartMonth)}`;
    }
    case PerformanceReviewTemplateCadence.yearly:
      return formatFiscalYearLabel(input.periodStart, input.settings.fiscalYearStartMonth);
    default:
      return `${periodStartKey} to ${periodEndKey}`;
  }
};

const deriveStrictNextPeriodBounds = (input: {
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cadence: PerformanceReviewTemplateCadence;
  settings: PerformancePeriodSettingsRecord;
}) => {
  const currentPeriodStartKey = formatStoredDateKey(input.currentPeriodStart);
  const currentPeriodEndKey = formatStoredDateKey(input.currentPeriodEnd);
  let nextPeriod = derivePeriodBounds({
    anchorDate: parseStoredDateKey(addDaysToDateKey(currentPeriodEndKey, 1)),
    cadence: input.cadence,
    settings: input.settings
  });
  let guard = 0;

  while (
    (formatStoredDateKey(nextPeriod.periodStart) <= currentPeriodStartKey ||
      formatStoredDateKey(nextPeriod.periodEnd) <= currentPeriodEndKey) &&
    guard < 12
  ) {
    nextPeriod = derivePeriodBounds({
      anchorDate: parseStoredDateKey(
        addDaysToDateKey(formatStoredDateKey(nextPeriod.periodEnd), 1)
      ),
      cadence: input.cadence,
      settings: input.settings
    });
    guard += 1;
  }

  return nextPeriod;
};

const isPerformanceReviewTemplateDueForLifecycle = (input: {
  status: PerformanceReviewTemplateStatus;
  periodEnd: Date;
  now: Date;
  timeZone: string;
}) =>
  input.status === PerformanceReviewTemplateStatus.active &&
  formatStoredDateKey(input.periodEnd) <
    formatDateKeyInTimeZone(input.now, toPerformanceReviewTimezone(input.timeZone));
const clonePerformanceReviewTemplateSuccessor = async (input: {
  tenantId: string;
  existingTemplate: Pick<
    DuePerformanceReviewTemplateRecord,
    | 'id'
    | 'tenantId'
    | 'performanceReviewDefinitionId'
    | 'seriesId'
    | 'autoRenew'
    | 'createdByMembershipId'
    | 'templateName'
    | 'description'
    | 'cycleName'
    | 'cadence'
    | 'periodStart'
    | 'periodEnd'
  >;
}) => {
  const [periodSettings, preparedTemplate] = await Promise.all([
    performanceSettingsRepository.getPerformancePeriodSettings(input.tenantId),
    resolvePerformanceReviewTemplatePreparation(input.existingTemplate.id, input.tenantId)
  ]);
  const nextPeriod = deriveStrictNextPeriodBounds({
    currentPeriodStart: input.existingTemplate.periodStart,
    currentPeriodEnd: input.existingTemplate.periodEnd,
    cadence: input.existingTemplate.cadence,
    settings: periodSettings
  });
  const successorCycleName = deriveCycleNameForPeriod({
    cadence: input.existingTemplate.cadence,
    periodStart: nextPeriod.periodStart,
    periodEnd: nextPeriod.periodEnd,
    settings: periodSettings
  });
  const nextStatus = formatPerformanceReviewTemplatePreparation(preparedTemplate).completion.isComplete
    ? PerformanceReviewTemplateStatus.active
    : PerformanceReviewTemplateStatus.draft;

  const successorTemplate = await performanceSettingsRepository.clonePerformanceReviewTemplateForward({
    tenantId: input.tenantId,
    sourceTemplateId: input.existingTemplate.id,
    createdByMembershipId: input.existingTemplate.createdByMembershipId ?? '',
    performanceReviewDefinitionId: input.existingTemplate.performanceReviewDefinitionId,
    seriesId: input.existingTemplate.seriesId ?? input.existingTemplate.id,
    parentTemplateId: input.existingTemplate.id,
    templateName: input.existingTemplate.templateName,
    description: input.existingTemplate.description,
    cycleName: successorCycleName,
    cadence: input.existingTemplate.cadence,
    periodStart: nextPeriod.periodStart,
    periodEnd: nextPeriod.periodEnd,
    status: nextStatus,
    autoRenew: input.existingTemplate.autoRenew ?? true
  });

  if (!successorTemplate) {
    throw new NotFoundError('Performance review template', input.existingTemplate.id);
  }

  return {
    template: successorTemplate,
    nextPeriod,
    periodSettings
  };
};

const resolvePerformanceReviewLifecycleAction = (autoRenew: boolean | null | undefined) =>
  autoRenew === false ? ('closed_only' as const) : ('rolled_forward' as const);

const formatAssignableEmployee = (employee: AssignableEmployeeRecord) => ({
  id: employee.id,
  tenantId: employee.tenantId,
  displayName: employee.displayName,
  employeeCode: employee.employeeCode,
  email: employee.email,
  designation: employee.designation,
  employmentStatus: employee.employmentStatus,
  managerEmployeeId: employee.managerEmployeeId ?? null
});

const formatPerformanceReviewTemplateAssignment = (
  assignment: PerformanceReviewTemplateAssignmentRecord
) => ({
  id: assignment.id,
  tenantId: assignment.tenantId,
  performanceReviewTemplateId: assignment.performanceReviewTemplateId,
  employeeId: assignment.employeeId,
  employee: formatAssignableEmployee({
    id: assignment.employee.id,
    tenantId: assignment.tenantId,
    displayName: assignment.employee.displayName,
    employeeCode: assignment.employee.employeeCode,
    email: assignment.employee.email,
    designation: assignment.employee.designation,
    employmentStatus: assignment.employee.employmentStatus
  }),
  createdAt: assignment.createdAt.toISOString(),
  updatedAt: assignment.updatedAt.toISOString()
});

const hasPersistedEmployeePerformanceReviewValue = (
  cell:
    | {
        valueText: string | null;
        valueNumber: Prisma.Decimal | null;
        valueDate: Date | null;
        attachmentId: string | null;
      }
    | undefined
) =>
  cell !== undefined &&
  ((cell.valueText !== null && cell.valueText.trim().length > 0) ||
    cell.valueNumber !== null ||
    cell.valueDate !== null ||
    cell.attachmentId !== null);

const ensureDefaultPerformanceReviewScoreBands = async (tenantId: string) => {
  const existingBands = await performanceSettingsRepository.listPerformanceReviewScoreBands(tenantId);

  if (existingBands.length > 0) {
    return existingBands;
  }

  return performanceSettingsRepository.replacePerformanceReviewScoreBands({
    tenantId,
    bands: DEFAULT_PERFORMANCE_REVIEW_SCORE_BANDS.map((band) => ({
      label: band.label,
      lowerBound: new Prisma.Decimal(band.lowerBound),
      upperBound: new Prisma.Decimal(band.upperBound),
      displayOrder: band.displayOrder,
      color: band.color
    }))
  });
};

const findPerformanceReviewScoreBandForValue = (input: {
  bands: PerformanceReviewScoreBandRecord[];
  score: Prisma.Decimal;
}) => {
  const scoreValue = Number(input.score.toString());
  const matchingBands = input.bands.filter((band) => {
    const lowerBound = Number(band.lowerBound.toString());
    const upperBound = Number(band.upperBound.toString());

    return scoreValue >= lowerBound && scoreValue <= upperBound;
  });

  if (matchingBands.length !== 1) {
    throw new ValidationError('Final score must map to exactly one score band');
  }

  return matchingBands[0];
};

const deriveEmployeePerformanceReviewFinalScore = async (input: {
  review: EmployeePerformanceReviewDetailRecord;
  overrideCells?: PersistedEmployeeReviewCellValue[];
}) => {
  const definition = input.review.performanceReviewTemplate.performanceReviewDefinition;

  if (
    !definition.finalScoreEnabled ||
    !definition.finalScoreColumnId ||
    !definition.finalScoreAggregation
  ) {
    return {
      finalScore: null,
      finalScoreBandId: null,
      finalScoreComputedAt: null
    };
  }

  const { usedRowOrders, resolveValue } = createEmployeeReviewNumericValueResolver(
    input.review,
    input.overrideCells
  );
  const finalScore =
    definition.finalScoreAggregation === PerformanceReviewFinalScoreAggregation.weighted_average
      ? computeWeightedPerformanceReviewFinalScore({
          review: input.review,
          usedRowOrders,
          valueColumnId: definition.finalScoreColumnId,
          weightColumnId: definition.finalScoreWeightColumnId,
          resolveValue
        })
      : computeSimplePerformanceReviewFinalScore({
          review: input.review,
          method: definition.finalScoreAggregation,
          valueColumnId: definition.finalScoreColumnId,
          usedRowOrders,
          resolveValue
        });

  if (finalScore === null) {
    return {
      finalScore: null,
      finalScoreBandId: null,
      finalScoreComputedAt: new Date()
    };
  }

  const bands = await ensureDefaultPerformanceReviewScoreBands(input.review.tenantId);
  const finalScoreBand = findPerformanceReviewScoreBandForValue({
    bands,
    score: finalScore
  });

  return {
    finalScore,
    finalScoreBandId: finalScoreBand.id,
    finalScoreComputedAt: new Date()
  };
};

const computeSimplePerformanceReviewFinalScore = (input: {
  review: EmployeePerformanceReviewDetailRecord;
  method: PerformanceReviewFinalScoreAggregation;
  valueColumnId: string;
  usedRowOrders: number[];
  resolveValue: (rowOrder: number, columnId: string, path: Set<string>) => Prisma.Decimal | null;
}) => {
  const scoredValues = resolveFinalScoreSourceValues({
    review: input.review,
    sourceColumnId: input.valueColumnId,
    usedRowOrders: input.usedRowOrders,
    resolveValue: input.resolveValue
  });

  if (scoredValues.length === 0) {
    return null;
  }

  return computePerformanceReviewOperationValue(input.method, scoredValues);
};

const computeWeightedPerformanceReviewFinalScore = (input: {
  review: EmployeePerformanceReviewDetailRecord;
  usedRowOrders: number[];
  valueColumnId: string;
  weightColumnId: string | null;
  resolveValue: (rowOrder: number, columnId: string, path: Set<string>) => Prisma.Decimal | null;
}) => {
  if (!input.weightColumnId) {
    return null;
  }

  const valueColumn = input.review.performanceReviewTemplate.performanceReviewDefinition.columns.find(
    (column) => column.id === input.valueColumnId
  );
  const weightColumn = input.review.performanceReviewTemplate.performanceReviewDefinition.columns.find(
    (column) => column.id === input.weightColumnId
  );

  if (
    !valueColumn ||
    !weightColumn ||
    valueColumn.computedScope === PerformanceReviewComputedScope.down_rows ||
    weightColumn.computedScope === PerformanceReviewComputedScope.down_rows
  ) {
    return null;
  }

  let numerator = 0;
  let denominator = 0;

  for (const rowOrder of input.usedRowOrders) {
    const value = input.resolveValue(rowOrder, input.valueColumnId, new Set());
    const weight = input.resolveValue(rowOrder, input.weightColumnId, new Set());

    if (!value || !weight) {
      continue;
    }

    const numericValue = Number(value.toString());
    const numericWeight = Number(weight.toString());

    if (!Number.isFinite(numericValue) || !Number.isFinite(numericWeight)) {
      continue;
    }

    numerator += numericValue * numericWeight;
    denominator += numericWeight;
  }

  if (denominator === 0) {
    return null;
  }

  return new Prisma.Decimal((numerator / denominator).toFixed(2));
};

const resolveFinalScoreSourceValues = (input: {
  review: EmployeePerformanceReviewDetailRecord;
  sourceColumnId: string;
  usedRowOrders: number[];
  resolveValue: (rowOrder: number, columnId: string, path: Set<string>) => Prisma.Decimal | null;
}) => {
  const sourceColumn = input.review.performanceReviewTemplate.performanceReviewDefinition.columns.find(
    (column) => column.id === input.sourceColumnId
  );

  if (!sourceColumn) {
    return [] as Prisma.Decimal[];
  }

  if (
    sourceColumn.columnType === PerformanceReviewColumnType.computed &&
    sourceColumn.dataType === PerformanceReviewColumnDataType.computed &&
    sourceColumn.computedScope === PerformanceReviewComputedScope.down_rows
  ) {
    if (input.usedRowOrders.length === 0) {
      return [] as Prisma.Decimal[];
    }
    const anchorRowOrder = input.usedRowOrders[0];

    const aggregateValue = input.resolveValue(
      anchorRowOrder,
      input.sourceColumnId,
      new Set()
    );

    return aggregateValue ? [aggregateValue] : [];
  }

  return input.usedRowOrders
    .map((rowOrder) => input.resolveValue(rowOrder, input.sourceColumnId, new Set()))
    .filter((value): value is Prisma.Decimal => value !== null);
};

const derivePerformanceReviewCompletionFlags = (
  review: Pick<
    EmployeePerformanceReviewRecord,
    'employeeCompletion' | 'managerCompletion' | 'hrCompletion'
  >
) => ({
  filledByEmployee: review.employeeCompletion,
  filledByManager: review.managerCompletion,
  filledByHr: review.hrCompletion
});

const parseVersionToken = (value: string) => {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Version token is invalid');
  }

  return parsed;
};

const buildEmployeeReviewCellMap = (
  review: Pick<EmployeePerformanceReviewDetailRecord, 'rows'>,
  overrideCells?: Array<{
    employeePerformanceReviewRowId: string;
    performanceReviewDefinitionColumnId: string;
    valueText: string | null;
    valueNumber: Prisma.Decimal | null;
    valueDate: Date | null;
    attachmentId: string | null;
  }>
) => {
  const persistedCellByKey = new Map(
    review.rows.flatMap((row) =>
      row.cells.map((cell) => [
        `${row.id}:${cell.performanceReviewDefinitionColumnId}`,
        {
          employeePerformanceReviewRowId: row.id,
          performanceReviewDefinitionColumnId: cell.performanceReviewDefinitionColumnId,
          valueText: cell.valueText,
          valueNumber: cell.valueNumber,
          valueDate: cell.valueDate,
          attachmentId: cell.attachmentId
        }
      ] as const)
    )
  );

  for (const cell of overrideCells ?? []) {
    persistedCellByKey.set(
      `${cell.employeePerformanceReviewRowId}:${cell.performanceReviewDefinitionColumnId}`,
      cell
    );
  }

  return persistedCellByKey;
};

const deriveStoredPerformanceReviewCompletion = (input: {
  review: Pick<
    EmployeePerformanceReviewDetailRecord,
    'rows' | 'performanceReviewTemplate' | 'performanceReviewDefinition'
  >;
  overrideCells?: Array<{
    employeePerformanceReviewRowId: string;
    performanceReviewDefinitionColumnId: string;
    valueText: string | null;
    valueNumber: Prisma.Decimal | null;
    valueDate: Date | null;
    attachmentId: string | null;
  }>;
}) => {
  const templatePreparation = formatPerformanceReviewTemplatePreparation(
    input.review.performanceReviewTemplate
  );
  const usedTemplateRows = templatePreparation.rows.filter((row) => row.isUsed);
  const reviewRowByOrder = new Map(
    input.review.rows.map((row) => [row.rowOrder, row] as const)
  );
  const persistedCellByKey = buildEmployeeReviewCellMap(input.review, input.overrideCells);
  const columns = input.review.performanceReviewDefinition.columns;

  const resolveRoleCompletion = (
    role: PerformanceReviewWorkflowRole
  ): PerformanceReviewRoleCompletionStatus => {
    const roleColumns = columns.filter(
      (column) =>
        column.columnType === PerformanceReviewColumnType.variable && column.filledBy === role
    );

    if (roleColumns.length === 0) {
      return PerformanceReviewRoleCompletionStatus.na;
    }

    if (usedTemplateRows.length === 0) {
      return PerformanceReviewRoleCompletionStatus.pending;
    }

    const isComplete = usedTemplateRows.every((templateRow) => {
      const reviewRow = reviewRowByOrder.get(templateRow.rowOrder);

      if (!reviewRow) {
        return false;
      }

      return roleColumns.every((column) =>
        hasPersistedEmployeePerformanceReviewValue(
          persistedCellByKey.get(`${reviewRow.id}:${column.id}`)
        )
      );
    });

    return isComplete
      ? PerformanceReviewRoleCompletionStatus.complete
      : PerformanceReviewRoleCompletionStatus.pending;
  };

  return {
    employeeCompletion: resolveRoleCompletion(PerformanceReviewWorkflowRole.employee),
    managerCompletion: resolveRoleCompletion(PerformanceReviewWorkflowRole.manager),
    hrCompletion: resolveRoleCompletion(PerformanceReviewWorkflowRole.hr)
  };
};

const getWorkflowCompletionForRole = (
  review: Pick<
    EmployeePerformanceReviewDetailRecord,
    'employeeCompletion' | 'managerCompletion' | 'hrCompletion'
  >,
  role: PerformanceReviewWorkflowRole
) => {
  switch (role) {
    case PerformanceReviewWorkflowRole.employee:
      return review.employeeCompletion;
    case PerformanceReviewWorkflowRole.manager:
      return review.managerCompletion;
    case PerformanceReviewWorkflowRole.hr:
      return review.hrCompletion;
    default:
      return PerformanceReviewRoleCompletionStatus.na;
  }
};

const getCurrentWorkflowStage = (
  review: Pick<EmployeePerformanceReviewDetailRecord, 'stages' | 'currentStageRole'>
) =>
  review.stages.find((stage) => stage.role === review.currentStageRole) ?? null;

const getPreviousParticipatingWorkflowStage = (
  review: Pick<EmployeePerformanceReviewDetailRecord, 'stages' | 'currentStageRole'>
) => {
  const currentStage = getCurrentWorkflowStage(review);

  if (!currentStage) {
    return null;
  }

  return (
    review.stages
      .filter((stage) => stage.sequence < currentStage.sequence)
      .sort((left, right) => right.sequence - left.sequence)[0] ?? null
  );
};

const formatEmployeePerformanceReviewSummary = (
  review: EmployeePerformanceReviewRecord
) => {
  const completion = derivePerformanceReviewCompletionFlags(review);

  return {
    id: review.id,
    tenantId: review.tenantId,
    performanceReviewTemplateId: review.performanceReviewTemplateId,
    performanceReviewDefinitionId: review.performanceReviewDefinitionId,
    employeeId: review.employeeId,
    employee: {
      id: review.employee.id,
      displayName: review.employee.displayName,
      employeeCode: review.employee.employeeCode,
      email: review.employee.email,
      designation: review.employee.designation
    },
    filledByEmployee: completion.filledByEmployee,
    filledByManager: completion.filledByManager,
    filledByHr: completion.filledByHr,
    workflowStatus: review.workflowStatus,
    currentStageRole: review.currentStageRole,
    finalScore: review.finalScore ? Number(review.finalScore.toString()) : null,
    finalScoreBand: review.finalScoreBand
      ? {
          id: review.finalScoreBand.id,
          label: review.finalScoreBand.label,
          color: review.finalScoreBand.color
        }
      : null,
    finalScoreComputedAt: review.finalScoreComputedAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString()
  };
};

const formatEmployeeSelfPerformanceReviewSummary = (
  review: EmployeeSelfPerformanceReviewRecord
) => {
  const completion = derivePerformanceReviewCompletionFlags(review);

  return {
    id: review.id,
    tenantId: review.tenantId,
    performanceReviewTemplateId: review.performanceReviewTemplateId,
    performanceReviewDefinitionId: review.performanceReviewDefinitionId,
    seriesId: review.performanceReviewTemplate.seriesId ?? review.performanceReviewTemplate.id,
    performanceReviewName: review.performanceReviewTemplate.performanceReviewDefinition.name,
    performanceReviewOwnedBy: review.performanceReviewTemplate.performanceReviewDefinition.ownedBy,
    templateName: review.performanceReviewTemplate.templateName,
    cycleName: review.performanceReviewTemplate.cycleName,
    periodStart: review.performanceReviewTemplate.periodStart.toISOString().slice(0, 10),
    periodEnd: review.performanceReviewTemplate.periodEnd.toISOString().slice(0, 10),
    templateStatus: review.performanceReviewTemplate.status,
    filledByEmployee: completion.filledByEmployee,
    filledByManager: completion.filledByManager,
    filledByHr: completion.filledByHr,
    workflowStatus: review.workflowStatus,
    currentStageRole: review.currentStageRole,
    finalScore: review.finalScore ? Number(review.finalScore.toString()) : null,
    finalScoreBand: review.finalScoreBand
      ? {
          id: review.finalScoreBand.id,
          label: review.finalScoreBand.label,
          color: review.finalScoreBand.color
        }
      : null,
    finalScoreComputedAt: review.finalScoreComputedAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString()
  };
};

const buildEssPerformanceReviewDashboardSummary = (
  reviews: ReturnType<typeof formatEmployeeSelfPerformanceReviewSummary>[]
) => {
  const scoredReviews = reviews.filter((review) => review.finalScore !== null);
  const averageScore = scoredReviews.length
    ? Number(
        (
          scoredReviews.reduce((sum, review) => sum + (review.finalScore ?? 0), 0) /
          scoredReviews.length
        ).toFixed(2)
      )
    : null;

  return {
    assignedReviews: reviews.length,
    employeeCompleted: reviews.filter((review) => review.filledByEmployee === 'complete').length,
    employeePending: reviews.filter((review) => review.filledByEmployee === 'pending').length,
    averageScore
  };
};

const buildEssPerformanceReviewTrendSeries = (
  reviews: ReturnType<typeof formatEmployeeSelfPerformanceReviewSummary>[]
) => {
  const grouped = new Map<
    string,
    {
      seriesId: string;
      seriesLabel: string;
      performanceReviewName: string;
      points: Array<{
        employeePerformanceReviewId: string;
        cycleName: string;
        periodStart: string;
        periodEnd: string;
        finalScore: number | null;
        finalScoreBandLabel: string | null;
        templateStatus: 'draft' | 'ready' | 'active' | 'closed';
      }>;
    }
  >();

  for (const review of reviews) {
    const seriesId = review.seriesId;
    const existing = grouped.get(seriesId);

    if (!existing) {
      grouped.set(seriesId, {
        seriesId,
        seriesLabel: `${review.performanceReviewName} · ${review.templateName}`,
        performanceReviewName: review.performanceReviewName,
        points: [
          {
            employeePerformanceReviewId: review.id,
            cycleName: review.cycleName,
            periodStart: review.periodStart,
            periodEnd: review.periodEnd,
            finalScore: review.finalScore,
            finalScoreBandLabel: review.finalScoreBand?.label ?? null,
            templateStatus: review.templateStatus
          }
        ]
      });
      continue;
    }

    existing.points.push({
      employeePerformanceReviewId: review.id,
      cycleName: review.cycleName,
      periodStart: review.periodStart,
      periodEnd: review.periodEnd,
      finalScore: review.finalScore,
      finalScoreBandLabel: review.finalScoreBand?.label ?? null,
      templateStatus: review.templateStatus
    });
  }

  return Array.from(grouped.values())
    .map((series) => ({
      ...series,
      points: [...series.points].sort((left, right) =>
        left.periodStart.localeCompare(right.periodStart)
      )
    }))
    .sort((left, right) => left.seriesLabel.localeCompare(right.seriesLabel));
};

const buildEssPerformanceReviewSeriesOptions = (
  reviews: ReturnType<typeof formatEmployeeSelfPerformanceReviewSummary>[]
) =>
  Array.from(
    new Map(
      reviews.map((review) => [
        review.seriesId,
        {
          value: review.seriesId,
          label: `${review.performanceReviewName} · ${review.templateName}`
        }
      ])
    ).values()
  ).sort((left, right) => left.label.localeCompare(right.label));

type ManagerTeamTrendPoint = {
  cycleName: string;
  periodStart: string;
  periodEnd: string;
  averageScore: number | null;
  scoredCount: number;
  reportCount: number;
};

type ManagerTeamReviewSummary = ReturnType<typeof formatEmployeeSelfPerformanceReviewSummary>;

export type ManagerTeamPerformanceDashboardPayload = {
  actorManager: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
    directReportsCount: number;
  };
  summary: {
    directReports: number;
    awaitingMe: number;
    teamCompletionPct: number;
    teamAverageScore: number | null;
  };
  waitingOnMe: Array<{
    employeePerformanceReviewId: string;
    performanceReviewTemplateId: string;
    employee: { id: string; displayName: string; employeeCode: string | null };
    performanceReviewName: string;
    cycleName: string;
    periodStart: string;
    periodEnd: string;
  }>;
  reports: Array<{
    employee: {
      id: string;
      displayName: string;
      employeeCode: string | null;
      designation: string | null;
    };
    latestReview: ManagerTeamReviewSummary | null;
  }>;
  trendSeries: Array<{
    seriesId: string;
    seriesLabel: string;
    performanceReviewName: string;
    points: ManagerTeamTrendPoint[];
  }>;
  seriesOptions: Array<{ value: string; label: string }>;
};

export type ManagerDirectReportPerformanceReviewsPayload = {
  actorManager: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
  };
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
  };
  summary: {
    assignedReviews: number;
    awaitingManager: number;
    finalized: number;
    averageScore: number | null;
  };
  performanceReviews: Array<ManagerTeamReviewSummary>;
};

type HrEmployeePerformanceFilterStatus =
  | 'awaiting_employee'
  | 'awaiting_manager'
  | 'awaiting_hr'
  | 'finalized'
  | 'unscored';

type HrEmployeePerformanceSummary = ManagerTeamReviewSummary & {
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
    managerEmployeeId: string | null;
    lineManagerName: string | null;
    department: {
      id: string;
      name: string;
      code: string | null;
    } | null;
  };
};

type HrEmployeeTopPerformerCard = {
  employeeId: string;
  employeeName: string;
  departmentName: string | null;
  finalScore: number;
  performanceReviewName: string;
  cycleName: string;
  tieCount: number;
} | null;

export type HrEmployeePerformanceListPayload = {
  summary: {
    topPerformerThisYear: HrEmployeeTopPerformerCard;
    topPerformerThisQuarter: HrEmployeeTopPerformerCard;
    topPerformerLastMonth: HrEmployeeTopPerformerCard;
    topPerformerThisMonth: HrEmployeeTopPerformerCard;
  };
  filterOptions: {
    departments: Array<{ value: string; label: string }>;
    managers: Array<{ value: string; label: string }>;
    performanceReviews: Array<{ value: string; label: string }>;
  };
  employees: Array<{
    employee: {
      id: string;
      displayName: string;
      employeeCode: string | null;
      departmentName: string | null;
      reportingManagerName: string | null;
    };
    latestReview: HrEmployeePerformanceSummary | null;
  }>;
};

export type HrEmployeePerformanceDetailPayload = {
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
    departmentName: string | null;
    reportingManagerName: string | null;
  };
  summary: {
    assignedReviews: number;
    awaitingEmployee: number;
    awaitingManager: number;
    awaitingHr: number;
    finalized: number;
    averageScore: number | null;
  };
  performanceReviews: Array<ManagerTeamReviewSummary>;
};

const getPerformanceReviewFilterStatus = (
  review: Pick<ManagerTeamReviewSummary, 'workflowStatus' | 'currentStageRole' | 'finalScore'>
): HrEmployeePerformanceFilterStatus => {
  if (review.currentStageRole === PerformanceReviewWorkflowRole.employee) {
    return 'awaiting_employee';
  }

  if (review.currentStageRole === PerformanceReviewWorkflowRole.manager) {
    return 'awaiting_manager';
  }

  if (review.currentStageRole === PerformanceReviewWorkflowRole.hr) {
    return 'awaiting_hr';
  }

  if (review.finalScore === null) {
    return 'unscored';
  }

  return 'finalized';
};

const formatHrEmployeePerformanceSummary = (
  review: EmployeeSelfPerformanceReviewRecord
): HrEmployeePerformanceSummary => ({
  ...formatEmployeeSelfPerformanceReviewSummary(review),
  employee: {
    id: review.employee.id,
    displayName: review.employee.displayName,
    employeeCode: review.employee.employeeCode,
    email: review.employee.email,
    designation: review.employee.designation,
    managerEmployeeId: review.employee.managerEmployeeId ?? null,
    lineManagerName: review.employee.lineManagerName ?? null,
    department: review.employee.department
      ? {
          id: review.employee.department.id,
          name: review.employee.department.name,
          code: review.employee.department.code
        }
      : null
  }
});

const filterHrEmployeePerformanceSummaries = (
  reviews: HrEmployeePerformanceSummary[],
  filters: {
    employeeName?: string;
    employeeCode?: string;
    departmentId?: string;
    managerEmployeeId?: string;
    performanceReviewName?: string;
    cycleName?: string;
    periodStartFrom?: string;
    periodEndTo?: string;
    status?: HrEmployeePerformanceFilterStatus;
    ownedBy?: 'all' | 'hr' | 'manager';
  }
) => {
  const employeeName = filters.employeeName?.trim().toLowerCase() ?? '';
  const employeeCode = filters.employeeCode?.trim().toLowerCase() ?? '';
  const performanceReviewName = filters.performanceReviewName?.trim().toLowerCase() ?? '';
  const cycleName = filters.cycleName?.trim().toLowerCase() ?? '';

  return reviews.filter((review) => {
    if (employeeName && !review.employee.displayName.toLowerCase().includes(employeeName)) {
      return false;
    }

    if (
      employeeCode &&
      !(review.employee.employeeCode ?? '').toLowerCase().includes(employeeCode)
    ) {
      return false;
    }

    if (filters.departmentId && review.employee.department?.id !== filters.departmentId) {
      return false;
    }

    if (
      filters.managerEmployeeId &&
      review.employee.managerEmployeeId !== filters.managerEmployeeId
    ) {
      return false;
    }

    if (
      performanceReviewName &&
      !review.performanceReviewName.toLowerCase().includes(performanceReviewName)
    ) {
      return false;
    }

    if (cycleName && !review.cycleName.toLowerCase().includes(cycleName)) {
      return false;
    }

    if (filters.periodStartFrom && review.periodEnd < filters.periodStartFrom) {
      return false;
    }

    if (filters.periodEndTo && review.periodStart > filters.periodEndTo) {
      return false;
    }

    if (filters.status) {
      if (filters.status === 'unscored') {
        if (review.finalScore !== null) {
          return false;
        }
      } else if (getPerformanceReviewFilterStatus(review) !== filters.status) {
        return false;
      }
    }

    if (
      filters.ownedBy &&
      filters.ownedBy !== 'all' &&
      review.performanceReviewOwnedBy !== filters.ownedBy
    ) {
      return false;
    }

    return true;
  });
};

const buildHrEmployeePerformanceRows = (reviews: HrEmployeePerformanceSummary[]) => {
  const rowsByEmployee = new Map<
    string,
    HrEmployeePerformanceListPayload['employees'][number]
  >();

  for (const review of reviews) {
    if (!rowsByEmployee.has(review.employee.id)) {
      rowsByEmployee.set(review.employee.id, {
        employee: {
          id: review.employee.id,
          displayName: review.employee.displayName,
          employeeCode: review.employee.employeeCode,
          departmentName: review.employee.department?.name ?? null,
          reportingManagerName: review.employee.lineManagerName ?? null
        },
        latestReview: review
      });
    }
  }

  return Array.from(rowsByEmployee.values()).sort((left, right) =>
    left.employee.displayName.localeCompare(right.employee.displayName)
  );
};

const buildHrEmployeePerformanceFilterOptions = (reviews: HrEmployeePerformanceSummary[]) => ({
  departments: Array.from(
    new Map(
      reviews.flatMap((review) => {
        const department = review.employee.department;

        if (!department) {
          return [];
        }

        return [
          [
            department.id,
            {
              value: department.id,
              label: department.name
            }
          ]
        ];
      })
    ).values()
  ).sort((left, right) => left.label.localeCompare(right.label)),
  managers: Array.from(
    new Map(
      reviews.flatMap((review) => {
        const { managerEmployeeId, lineManagerName } = review.employee;

        if (!managerEmployeeId || !lineManagerName) {
          return [];
        }

        return [
          [
            managerEmployeeId,
            {
              value: managerEmployeeId,
              label: lineManagerName
            }
          ]
        ];
      })
    ).values()
  ).sort((left, right) => left.label.localeCompare(right.label)),

  performanceReviews: Array.from(
    new Map(
      reviews.map((review) => [
        review.performanceReviewName,
        {
          value: review.performanceReviewName,
          label: review.performanceReviewName
        }
      ])
    ).values()
  ).sort((left, right) => left.label.localeCompare(right.label))
});

const getCalendarQuarter = (month: number) => Math.floor((month - 1) / 3) + 1;

const buildHrEmployeeTopPerformerCard = (
  reviews: HrEmployeePerformanceSummary[],
  predicate: (periodEndParts: ReturnType<typeof getDateKeyParts>) => boolean
): HrEmployeeTopPerformerCard => {
  const candidates = reviews.filter(
    (review) =>
      review.workflowStatus === PerformanceReviewWorkflowStatus.finalized &&
      review.finalScore !== null &&
      predicate(getDateKeyParts(review.periodEnd))
  );

  if (!candidates.length) {
    return null;
  }

  const maxScore = Math.max(...candidates.map((review) => review.finalScore ?? 0));
  const tied = candidates.filter((review) => (review.finalScore ?? 0) === maxScore);
  const winner = [...tied].sort((left, right) =>
    left.employee.displayName.localeCompare(right.employee.displayName)
  )[0];

  return {
    employeeId: winner.employee.id,
    employeeName: winner.employee.displayName,
    departmentName: winner.employee.department?.name ?? null,
    finalScore: winner.finalScore ?? 0,
    performanceReviewName: winner.performanceReviewName,
    cycleName: winner.cycleName,
    tieCount: tied.length
  };
};

const buildHrEmployeeTopPerformerSummary = (
  reviews: HrEmployeePerformanceSummary[],
  anchorDateKey: string
) => {
  const { year, month } = getDateKeyParts(anchorDateKey);
  const currentQuarter = getCalendarQuarter(month);
  const previousMonth = month === 1 ? 12 : month - 1;
  const previousMonthYear = month === 1 ? year - 1 : year;

  return {
    topPerformerThisYear: buildHrEmployeeTopPerformerCard(
      reviews,
      (periodEndParts) => periodEndParts.year === year
    ),
    topPerformerThisQuarter: buildHrEmployeeTopPerformerCard(
      reviews,
      (periodEndParts) =>
        periodEndParts.year === year &&
        getCalendarQuarter(periodEndParts.month) === currentQuarter
    ),
    topPerformerLastMonth: buildHrEmployeeTopPerformerCard(
      reviews,
      (periodEndParts) =>
        periodEndParts.year === previousMonthYear &&
        periodEndParts.month === previousMonth
    ),
    topPerformerThisMonth: buildHrEmployeeTopPerformerCard(
      reviews,
      (periodEndParts) => periodEndParts.year === year && periodEndParts.month === month
    )
  };
};

const buildManagerTeamTrendSeries = (reviews: ManagerTeamReviewSummary[]) => {
  const grouped = new Map<
    string,
    {
      seriesId: string;
      seriesLabel: string;
      performanceReviewName: string;
      periods: Map<
        string,
        { cycleName: string; periodStart: string; periodEnd: string; scores: number[]; reportCount: number }
      >;
    }
  >();

  for (const review of reviews) {
    let series = grouped.get(review.seriesId);
    if (!series) {
      series = {
        seriesId: review.seriesId,
        seriesLabel: `${review.performanceReviewName} · ${review.templateName}`,
        performanceReviewName: review.performanceReviewName,
        periods: new Map()
      };
      grouped.set(review.seriesId, series);
    }

    const periodKey = `${review.periodStart}__${review.cycleName}`;
    let period = series.periods.get(periodKey);
    if (!period) {
      period = {
        cycleName: review.cycleName,
        periodStart: review.periodStart,
        periodEnd: review.periodEnd,
        scores: [],
        reportCount: 0
      };
      series.periods.set(periodKey, period);
    }

    period.reportCount += 1;
    if (review.finalScore !== null) {
      period.scores.push(review.finalScore);
    }
  }

  return Array.from(grouped.values())
    .map((series) => ({
      seriesId: series.seriesId,
      seriesLabel: series.seriesLabel,
      performanceReviewName: series.performanceReviewName,
      points: Array.from(series.periods.values())
        .sort((left, right) => left.periodStart.localeCompare(right.periodStart))
        .map((period) => ({
          cycleName: period.cycleName,
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
          averageScore: period.scores.length
            ? Number(
                (period.scores.reduce((sum, value) => sum + value, 0) / period.scores.length).toFixed(2)
              )
            : null,
          scoredCount: period.scores.length,
          reportCount: period.reportCount
        }))
    }))
    .sort((left, right) => left.seriesLabel.localeCompare(right.seriesLabel));
};

const formatEmployeePerformanceReviewCellValue = (
  column: {
    dataType: PerformanceReviewColumnDataType;
  },
  cell:
    | {
        valueText: string | null;
        valueNumber: Prisma.Decimal | null;
        valueDate: Date | null;
        attachmentId: string | null;
      }
    | undefined
) => {
  if (!cell) {
    return '';
  }

  switch (column.dataType) {
    case PerformanceReviewColumnDataType.number:
    case PerformanceReviewColumnDataType.rating:
    case PerformanceReviewColumnDataType.computed:
      return cell.valueNumber ? cell.valueNumber.toString() : '';
    case PerformanceReviewColumnDataType.date:
      return cell.valueDate ? cell.valueDate.toISOString().slice(0, 10) : '';
    case PerformanceReviewColumnDataType.text:
    default:
      return cell.valueText ?? '';
    case PerformanceReviewColumnDataType.attachment:
      return cell.attachmentId ?? '';
  }
};

const isEditableEmployeeReviewColumnForActor = (
  input: {
    column: PerformanceReviewColumnRecord;
    actor: PerformanceReviewWorkflowRole;
    workflowStatus: PerformanceReviewWorkflowStatus;
    currentStageRole: PerformanceReviewWorkflowRole | null;
  }
) =>
  input.workflowStatus !== PerformanceReviewWorkflowStatus.finalized &&
  input.currentStageRole === input.actor &&
  input.column.columnType === PerformanceReviewColumnType.variable &&
  input.column.filledBy === input.actor;

const assertActorCanEditCurrentWorkflowStage = (input: {
  review: Pick<EmployeePerformanceReviewDetailRecord, 'workflowStatus' | 'currentStageRole'>;
  actor: PerformanceReviewWorkflowRole;
}) => {
  if (input.review.workflowStatus === PerformanceReviewWorkflowStatus.finalized) {
    throw new ValidationError('This Performance Review is finalized and read only');
  }

  if (input.review.currentStageRole !== input.actor) {
    throw new ForbiddenError(
      `This Performance Review is currently waiting for ${input.review.currentStageRole ?? 'no'} input`
    );
  }
};

const normalizeEmployeeReviewCellValue = async (input: {
  tenantId: string;
  column: PerformanceReviewColumnRecord;
  rawValue: string | null | undefined;
  actor: PerformanceReviewWorkflowRole;
  review: Pick<EmployeePerformanceReviewDetailRecord, 'workflowStatus' | 'currentStageRole'>;
}) => {
  const trimmedValue = input.rawValue?.trim() ?? '';
  const isEditable = isEditableEmployeeReviewColumnForActor({
    column: input.column,
    actor: input.actor,
    workflowStatus: input.review.workflowStatus,
    currentStageRole: input.review.currentStageRole
  });

  if (!isEditable) {
    throw new ValidationError(
      `${input.column.columnName} cannot be edited by ${input.actor} in this Performance Review`
    );
  }

  if (trimmedValue.length === 0) {
    return {
        valueText: null,
        valueNumber: null as Prisma.Decimal | null,
        valueDate: null as Date | null,
        attachmentId: null
    };
  }

  switch (input.column.dataType) {
    case PerformanceReviewColumnDataType.rating: {
      const valueNumber = Number(trimmedValue);

      if (!Number.isFinite(valueNumber) || !Number.isInteger(valueNumber)) {
        throw new ValidationError(`${input.column.columnName} must be a whole number between 1 and 5`);
      }

      const ratingMin = input.column.ratingMin ?? 1;
      const ratingMax = input.column.ratingMax ?? 5;

      if (valueNumber < ratingMin || valueNumber > ratingMax) {
        throw new ValidationError(
          `${input.column.columnName} must be between ${String(ratingMin)} and ${String(ratingMax)}`
        );
      }

      return {
        valueText: null,
        valueNumber: new Prisma.Decimal(valueNumber),
        valueDate: null,
        attachmentId: null
      };
    }
    case PerformanceReviewColumnDataType.number: {
      const valueNumber = Number(trimmedValue);

      if (!Number.isFinite(valueNumber)) {
        throw new ValidationError(`${input.column.columnName} must be numeric`);
      }

      return {
        valueText: null,
        valueNumber: new Prisma.Decimal(trimmedValue),
        valueDate: null,
        attachmentId: null
      };
    }
    case PerformanceReviewColumnDataType.date:
      return {
        valueText: null,
        valueNumber: null,
        valueDate: parseDateOnlyValue(trimmedValue),
        attachmentId: null
      };
    case PerformanceReviewColumnDataType.computed:
      throw new ValidationError(`${input.column.columnName} is system-controlled and cannot be edited manually`);
    case PerformanceReviewColumnDataType.text:
    default:
      return {
        valueText: trimmedValue,
        valueNumber: null,
        valueDate: null,
        attachmentId: null
      };
    case PerformanceReviewColumnDataType.attachment:
      await assertPerformanceAttachment(input.tenantId, trimmedValue);
      return {
        valueText: null,
        valueNumber: null,
        valueDate: null,
        attachmentId: trimmedValue
      };
  }
};

type PersistedEmployeeReviewCellValue = {
  employeePerformanceReviewRowId: string;
  performanceReviewDefinitionColumnId: string;
  valueText: string | null;
  valueNumber: Prisma.Decimal | null;
  valueDate: Date | null;
  attachmentId: string | null;
};

const getPersistedCellMapKey = (rowOrder: number, columnId: string) => `${String(rowOrder)}:${columnId}`;

const readNumericCellValue = (
  dataType: PerformanceReviewColumnDataType,
  cell:
    | {
        valueText: string | null;
        valueNumber: Prisma.Decimal | null;
        valueDate: Date | null;
        attachmentId: string | null;
      }
    | undefined
) => {
  if (!cell) {
    return null;
  }

  switch (dataType) {
    case PerformanceReviewColumnDataType.number:
    case PerformanceReviewColumnDataType.rating:
    case PerformanceReviewColumnDataType.computed:
      return cell.valueNumber;
    default:
      return null;
  }
};

const computePerformanceReviewOperationValue = (
  operation: string,
  values: Prisma.Decimal[]
) => {
  const numericValues = values.map((value) => Number(value.toString()));

  if (!numericValues.length || numericValues.some((value) => !Number.isFinite(value))) {
    return null;
  }

  switch (operation) {
    case 'sum':
      return new Prisma.Decimal(numericValues.reduce((sum, value) => sum + value, 0).toFixed(2));
    case 'average':
      return new Prisma.Decimal(
        (numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length).toFixed(2)
      );
    case 'min':
      return new Prisma.Decimal(Math.min(...numericValues).toFixed(2));
    case 'max':
      return new Prisma.Decimal(Math.max(...numericValues).toFixed(2));
    case 'multiply':
      return new Prisma.Decimal(
        numericValues.reduce((product, value) => product * value, 1).toFixed(2)
      );
    default:
      return null;
  }
};

const hasPersistedTemplateCellValue = (cell: {
  valueText: string | null;
  valueNumber: Prisma.Decimal | null;
  valueDate: Date | null;
  attachmentId: string | null;
}) =>
  (cell.valueText !== null && cell.valueText.trim().length > 0) ||
  cell.valueNumber !== null ||
  cell.valueDate !== null ||
  cell.attachmentId !== null;

const getUsedTemplateRowOrders = (template: PerformanceReviewTemplatePreparationRecord) => {
  const editableColumnIds = new Set(
    template.performanceReviewDefinition.columns
      .filter(isEditablePrepareColumn)
      .map((column) => column.id)
  );

  return template.rows
    .filter((row) =>
      row.cells.some(
        (cell) =>
          editableColumnIds.has(cell.performanceReviewDefinitionColumnId) &&
          hasPersistedTemplateCellValue(cell)
      )
    )
    .map((row) => row.rowOrder);
};

const createEmployeeReviewNumericValueResolver = (
  review: EmployeePerformanceReviewDetailRecord,
  overrides?: PersistedEmployeeReviewCellValue[]
) => {
  const columnsById = new Map(
    review.performanceReviewTemplate.performanceReviewDefinition.columns.map((column) => [
      column.id,
      column
    ] as const)
  );
  const templateRowsByOrder = new Map(
    review.performanceReviewTemplate.rows.map((row) => [row.rowOrder, row] as const)
  );
  const employeeRowsByOrder = new Map(review.rows.map((row) => [row.rowOrder, row] as const));
  const overrideByRowAndColumn = new Map(
    (overrides ?? []).map((cell) => {
      const employeeRow = review.rows.find((row) => row.id === cell.employeePerformanceReviewRowId);
      return [
        getPersistedCellMapKey(employeeRow?.rowOrder ?? 0, cell.performanceReviewDefinitionColumnId),
        cell
      ] as const;
    })
  );
  const usedRowOrders = getUsedTemplateRowOrders(review.performanceReviewTemplate);
  const memo = new Map<string, Prisma.Decimal | null>();

  const resolveValue = (
    rowOrder: number,
    columnId: string,
    path: Set<string>
  ): Prisma.Decimal | null => {
    const memoKey = getPersistedCellMapKey(rowOrder, columnId);
    if (memo.has(memoKey)) {
      return memo.get(memoKey) ?? null;
    }

    if (path.has(memoKey)) {
      return null;
    }

    const column = columnsById.get(columnId);
    if (!column) {
      return null;
    }

    if (
      column.columnType === PerformanceReviewColumnType.fixed &&
      column.filledBy === PerformanceReviewColumnFilledBy.owner
    ) {
      const templateCell = templateRowsByOrder
        .get(rowOrder)
        ?.cells.find((cell) => cell.performanceReviewDefinitionColumnId === columnId);
      return readNumericCellValue(column.dataType, templateCell);
    }

    if (
      column.columnType === PerformanceReviewColumnType.computed &&
      column.dataType === PerformanceReviewColumnDataType.computed
    ) {
      if (column.computedScope === PerformanceReviewComputedScope.down_rows) {
        const aggregateMemoKey = `down_rows:${column.id}`;

        if (memo.has(aggregateMemoKey)) {
          const aggregateValue = memo.get(aggregateMemoKey) ?? null;
          memo.set(memoKey, aggregateValue);
          return aggregateValue;
        }

        if (path.has(aggregateMemoKey)) {
          return null;
        }

        const nextPath = new Set(path);
        nextPath.add(aggregateMemoKey);
        const sourceColumnId = column.computedSources[0]?.sourceColumnId;

        if (!sourceColumnId) {
          memo.set(aggregateMemoKey, null);
          memo.set(memoKey, null);
          return null;
        }

        const sourceValues = usedRowOrders
          .map((usedRowOrder) => resolveValue(usedRowOrder, sourceColumnId, nextPath))
          .filter((value): value is Prisma.Decimal => value !== null);
        const aggregateValue = computePerformanceReviewOperationValue(
          column.computedOperation ?? '',
          sourceValues
        );

        memo.set(aggregateMemoKey, aggregateValue);
        memo.set(memoKey, aggregateValue);
        return aggregateValue;
      }

      const nextPath = new Set(path);
      nextPath.add(memoKey);

      const sourceValues = column.computedSources
        .map((source) => resolveValue(rowOrder, source.sourceColumnId, nextPath))
        .filter((value): value is Prisma.Decimal => value !== null);

      if (sourceValues.length !== column.computedSources.length) {
        memo.set(memoKey, null);
        return null;
      }

      const computedValue = computePerformanceReviewOperationValue(
        column.computedOperation ?? '',
        sourceValues
      );
      memo.set(memoKey, computedValue);
      return computedValue;
    }

    const overrideCell = overrideByRowAndColumn.get(memoKey);
    if (overrideCell) {
      return readNumericCellValue(column.dataType, overrideCell);
    }

    const employeeCell = employeeRowsByOrder
      .get(rowOrder)
      ?.cells.find((cell) => cell.performanceReviewDefinitionColumnId === columnId);

    return readNumericCellValue(column.dataType, employeeCell);
  };

  return {
    usedRowOrders,
    resolveValue
  };
};

const deriveComputedPerformanceReviewValues = (
  review: EmployeePerformanceReviewDetailRecord,
  overrides?: PersistedEmployeeReviewCellValue[]
) => {
  const { usedRowOrders, resolveValue } = createEmployeeReviewNumericValueResolver(
    review,
    overrides
  );
  const computedColumns = review.performanceReviewTemplate.performanceReviewDefinition.columns.filter(
    (column) =>
      column.columnType === PerformanceReviewColumnType.computed &&
      column.dataType === PerformanceReviewColumnDataType.computed &&
      (column.computedScope === PerformanceReviewComputedScope.per_row ||
        column.computedScope === PerformanceReviewComputedScope.down_rows)
  );

  return new Map(
    usedRowOrders.flatMap((rowOrder) =>
      computedColumns.map((column) => [
        getPersistedCellMapKey(rowOrder, column.id),
        resolveValue(rowOrder, column.id, new Set())
      ] as const)
    )
  );
};

export type FormatEmployeePerformanceReviewDetailInput = {
  review: EmployeePerformanceReviewDetailRecord;
  currentActor: 'employee' | 'manager' | 'hr';
};

const formatEmployeePerformanceReviewDetail = (input: FormatEmployeePerformanceReviewDetailInput) => {
  const templatePreparation = formatPerformanceReviewTemplatePreparation(
    input.review.performanceReviewTemplate
  );
  const completion = derivePerformanceReviewCompletionFlags(input.review);
  const employeeRowsByTemplateRowId = new Map(
    input.review.rows.map((row) => [row.performanceReviewTemplateRowId, row] as const)
  );
  const templateRowIdByOrder = new Map(
    input.review.performanceReviewTemplate.rows.map((row) => [row.rowOrder, row.id] as const)
  );
  const computedValues = deriveComputedPerformanceReviewValues(input.review);

  return {
    review: {
      id: input.review.id,
      tenantId: input.review.tenantId,
      performanceReviewTemplateId: input.review.performanceReviewTemplateId,
      performanceReviewDefinitionId: input.review.performanceReviewDefinitionId,
      employeeId: input.review.employeeId,
      currentActor: input.currentActor,
      employee: {
        id: input.review.employee.id,
        displayName: input.review.employee.displayName,
        employeeCode: input.review.employee.employeeCode,
        email: input.review.employee.email,
        designation: input.review.employee.designation
      },
      completion: completion,
      workflowStatus: input.review.workflowStatus,
      currentStageRole: input.review.currentStageRole,
      stages: input.review.stages.map((stage) => ({
        id: stage.id,
        role: stage.role,
        sequence: stage.sequence,
        status: stage.status,
        submittedByMembershipId: stage.submittedByMembershipId,
        submittedAt: stage.submittedAt?.toISOString() ?? null
      })),
      versionToken: input.review.updatedAt.toISOString(),
      finalScore: input.review.finalScore ? Number(input.review.finalScore.toString()) : null,
      finalScoreBand: input.review.finalScoreBand
        ? {
            id: input.review.finalScoreBand.id,
            label: input.review.finalScoreBand.label,
            color: input.review.finalScoreBand.color
          }
        : null,
      finalScoreComputedAt: input.review.finalScoreComputedAt?.toISOString() ?? null,
      createdAt: input.review.createdAt.toISOString(),
      updatedAt: input.review.updatedAt.toISOString()
    },
    template: templatePreparation.template,
    performanceReview: templatePreparation.performanceReview,
    columns: templatePreparation.columns.map((column) => ({
      ...column,
      isEditableForCurrentActor:
        input.review.workflowStatus !== PerformanceReviewWorkflowStatus.finalized &&
        input.review.currentStageRole === input.currentActor &&
        column.type === 'variable' &&
        column.filledBy === input.currentActor
    })),
    rows: templatePreparation.rows
      .filter((templateRow) => templateRow.isUsed)
      .map((templateRow) => {
      const employeeRow = employeeRowsByTemplateRowId.get(
        templateRowIdByOrder.get(templateRow.rowOrder) ?? ''
      );
      const employeeCellByColumnId = new Map(
        (employeeRow?.cells ?? []).map((cell) => [
          cell.performanceReviewDefinitionColumnId,
          cell
        ])
      );

        return {
          rowOrder: templateRow.rowOrder,
          isUsed: templateRow.isUsed,
          isTemplateRowComplete: templateRow.isComplete,
          cells: templatePreparation.columns.map((column) => {
            const employeeCell = employeeCellByColumnId.get(column.id);
            const templateCell = templateRow.cells.find(
              (cell) => cell.performanceReviewColumnId === column.id
            );
            const source =
              column.filledBy === 'owner' && column.type === 'fixed'
                ? ('template' as const)
                : employeeCell ||
                    (column.type === 'computed' &&
                    computedValues.get(getPersistedCellMapKey(templateRow.rowOrder, column.id)))
                  ? ('employee_review' as const)
                  : ('empty' as const);
            const displayValue =
              column.filledBy === 'owner' && column.type === 'fixed'
                ? templateCell?.value ?? ''
                : column.type === 'computed'
                  ? computedValues
                      .get(getPersistedCellMapKey(templateRow.rowOrder, column.id))
                      ?.toString() ?? formatEmployeePerformanceReviewCellValue(column, employeeCell)
                : formatEmployeePerformanceReviewCellValue(column, employeeCell);

            return {
              performanceReviewColumnId: column.id,
              value: displayValue,
              dataType: column.dataType,
              filledBy: column.filledBy,
              type: column.type,
              isEditableForCurrentActor:
                input.review.workflowStatus !== PerformanceReviewWorkflowStatus.finalized &&
                input.review.currentStageRole === input.currentActor &&
                column.type === 'variable' &&
                column.filledBy === input.currentActor,
              source
            };
          })
        };
      })
  };
};

const isEditablePrepareColumn = (column: PerformanceReviewColumnRecord) =>
  column.filledBy === PerformanceReviewColumnFilledBy.owner &&
  column.columnType === PerformanceReviewColumnType.fixed;

const formatPrepareCellValue = (
  column: {
    dataType: PerformanceReviewColumnDataType;
  },
  cell:
    | {
        valueText: string | null;
        valueNumber: Prisma.Decimal | null;
        valueDate: Date | null;
        attachmentId: string | null;
      }
    | undefined
) => {
  if (!cell) {
    return '';
  }

  switch (column.dataType) {
    case PerformanceReviewColumnDataType.number:
    case PerformanceReviewColumnDataType.rating:
      return cell.valueNumber ? cell.valueNumber.toString() : '';
    case PerformanceReviewColumnDataType.date:
      return cell.valueDate ? cell.valueDate.toISOString().slice(0, 10) : '';
    case PerformanceReviewColumnDataType.text:
    default:
      return cell.valueText ?? '';
    case PerformanceReviewColumnDataType.attachment:
      return cell.attachmentId ?? '';
  }
};

const formatPerformanceReviewTemplatePreparation = (
  template: PerformanceReviewTemplatePreparationRecord
) => {
  const columns = template.performanceReviewDefinition.columns.map((column) => {
    const formattedColumn = formatPerformanceReviewColumn(column);

    return {
      ...formattedColumn,
      isEditable: isEditablePrepareColumn(column)
    };
  });
  const editableColumnIds = columns
    .filter((column) => column.isEditable)
    .map((column) => column.id);

  const persistedRows = new Map(
    template.rows.map((row) => [row.rowOrder, row] as const)
  );

  const rows = Array.from(
    { length: PERFORMANCE_REVIEW_PREPARE_DEFAULT_ROW_COUNT },
    (_, index) => {
      const rowOrder = index + 1;
      const persistedRow = persistedRows.get(rowOrder);
      const cellByColumnId = new Map(
        (persistedRow?.cells ?? []).map((cell) => [
          cell.performanceReviewDefinitionColumnId,
          cell
        ])
      );

      const cells = columns.map((column) => ({
        performanceReviewColumnId: column.id,
        value: formatPrepareCellValue(column, cellByColumnId.get(column.id)),
        isEditable: column.isEditable,
        dataType: column.dataType
      }));

      const hasAnyValue = cells.some((cell) => cell.value.trim().length > 0);
      const isUsed = cells.some(
        (cell) =>
          editableColumnIds.includes(cell.performanceReviewColumnId) &&
          cell.value.trim().length > 0
      );
      const isComplete =
        editableColumnIds.length === 0 ||
        (isUsed &&
          cells
            .filter((cell) => editableColumnIds.includes(cell.performanceReviewColumnId))
            .every((cell) => cell.value.trim().length > 0));

      return {
        rowOrder,
        isUsed,
        isComplete,
        hasAnyValue,
        cells
      };
    }
  );

  const usedRows = rows.filter((row) => row.isUsed);
  const isComplete =
    editableColumnIds.length === 0
      ? true
      : usedRows.length > 0 && usedRows.every((row) => row.isComplete);

  return {
    template: {
      id: template.id,
      tenantId: template.tenantId,
      performanceReviewDefinitionId: template.performanceReviewDefinitionId,
      performanceReviewName: template.performanceReviewDefinition.name,
      performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
      templateName: template.templateName,
      cycleName: template.cycleName,
      periodStart: template.periodStart.toISOString().slice(0, 10),
      periodEnd: template.periodEnd.toISOString().slice(0, 10),
      status: template.status
    },
    performanceReview: {
      id: template.performanceReviewDefinition.id,
      name: template.performanceReviewDefinition.name,
      ownedBy: template.performanceReviewDefinition.ownedBy
    },
    columns,
    rows,
    completion: {
      isComplete,
      usedRowCount: usedRows.length,
      editableColumnCount: editableColumnIds.length,
      statusAfterSave: isComplete
        ? PerformanceReviewTemplateStatus.active
        : PerformanceReviewTemplateStatus.draft
    }
  };
};

const resolvePerformanceReviewDefinition = async (
  performanceReviewDefinitionId: string,
  tenantId: string
) => {
  const definition = await performanceSettingsRepository.findPerformanceReviewDefinitionById(
    tenantId,
    performanceReviewDefinitionId
  );

  if (!definition) {
    throw new NotFoundError(
      'Performance review definition',
      performanceReviewDefinitionId
    );
  }

  return definition;
};

const resolvePerformanceReviewColumn = async (
  performanceReviewColumnId: string,
  tenantId: string
) => {
  const column = await performanceSettingsRepository.findPerformanceReviewColumnById(
    tenantId,
    performanceReviewColumnId
  );

  if (!column) {
    throw new NotFoundError('Performance review column', performanceReviewColumnId);
  }

  return column;
};

const resolvePerformanceReviewTemplate = async (
  performanceReviewTemplateId: string,
  tenantId: string
) => {
  const template = await performanceSettingsRepository.findPerformanceReviewTemplateById(
    tenantId,
    performanceReviewTemplateId
  );

  if (!template) {
    throw new NotFoundError('Performance review template', performanceReviewTemplateId);
  }

  return template;
};

const resolvePerformanceReviewTemplatePreparation = async (
  performanceReviewTemplateId: string,
  tenantId: string
) => {
  const template =
    await performanceSettingsRepository.findPerformanceReviewTemplatePreparationById(
      tenantId,
      performanceReviewTemplateId
    );

  if (!template) {
    throw new NotFoundError('Performance review template', performanceReviewTemplateId);
  }

  return template;
};

const assertTemplateOwnerAccess = (input: {
  ownerPath: z.infer<typeof performanceReviewTemplateOwnerPathSchema>;
  performanceReviewOwnedBy: PerformanceReviewOwner;
  ctx: PerformanceSettingsContext;
}) => {
  if (input.ownerPath === 'hr') {
    ensureTenantAdmin(input.ctx);

    if (input.performanceReviewOwnedBy !== PerformanceReviewOwner.hr) {
      throw new ForbiddenError(
        'This performance review template must be created from the manager flow'
      );
    }

    return;
  }
  ensureManagerEssActor(input.ctx);

  if (input.performanceReviewOwnedBy !== PerformanceReviewOwner.manager) {
    throw new ForbiddenError(
      'This performance review template must be created from the HR flow'
    );
  }
};

const assertTemplateViewAccess = (input: {
  ownerPath: z.infer<typeof performanceReviewTemplateOwnerPathSchema>;
  performanceReviewOwnedBy: PerformanceReviewOwner;
  ctx: PerformanceSettingsContext;
}) => {
  if (input.ownerPath === 'hr') {
    ensureTenantAdmin(input.ctx);
    return;
  }

  ensureManagerEssActor(input.ctx);
};

const assertManagerCanViewTemplate = async (input: {
  tenantId: string;
  performanceReviewTemplateId: string;
  ctx: PerformanceSettingsContext;
}) => {
  const actorEmployee = await resolveActorEmployeeForManagerFlow(input.tenantId, input.ctx);
  const visible = await performanceSettingsRepository.managerHasTemplateVisibility({
    tenantId: input.tenantId,
    performanceReviewTemplateId: input.performanceReviewTemplateId,
    creatorMembershipId:
      input.ctx.scope === 'tenant' ? input.ctx.membershipId : '',
    managerEmployeeId: actorEmployee.id
  });

  if (!visible) {
    throw new ForbiddenError(
      'Managers can view only their own templates or HR templates assigned to their reportees'
    );
  }
};

const assertManagerCanManageTemplate = (input: {
  tenantId: string;
  template: Pick<
    PerformanceReviewTemplateRecord,
    'id' | 'createdByMembershipId' | 'performanceReviewDefinition'
  >;
  ctx: PerformanceSettingsContext;
}) => {
  if (input.template.performanceReviewDefinition.ownedBy !== PerformanceReviewOwner.manager) {
    return;
  }

  ensureManagerEssActor(input.ctx);

  if (input.ctx.scope === 'platform') {
    throw new ForbiddenError(
      'Manager ESS session required for manager-owned performance review templates'
    );
  }

  if (
    input.template.createdByMembershipId &&
    input.template.createdByMembershipId !== input.ctx.membershipId
  ) {
    throw new ForbiddenError(
      'Only the creating manager can manage this Performance Review template'
    );
  }
};

const assertTemplateStatusTransition = (input: {
  currentStatus: PerformanceReviewTemplateStatus;
  nextStatus: z.infer<typeof performanceReviewTemplateTransitionSchema>;
}) => {
  if (input.currentStatus === PerformanceReviewTemplateStatus.active) {
    return;
  }

  throw new ValidationError(
    `Unsupported performance review template status transition: ${input.currentStatus} -> ${input.nextStatus}`
  );
};

const assertTemplateCanDelete = (template: PerformanceReviewTemplateRecord) => {
  const assignmentCount = template.assignmentCount ?? template.assignments?.length ?? 0;
  const performanceReviewCount = template.performanceReviewCount ?? 0;

  if (assignmentCount > 0 || performanceReviewCount > 0) {
    throw new ValidationError(
      'Only unused performance review templates can be deleted'
    );
  }
};

const assertTemplateReadyForAssignment = (template: PerformanceReviewTemplateRecord) => {
  if (template.status !== PerformanceReviewTemplateStatus.active) {
    throw new ValidationError(
      'Performance Review template must be prepared before employees can be assigned'
    );
  }
};

const resolveActorEmployeeForManagerFlow = async (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureManagerEssActor(ctx);

  if (ctx.scope === 'platform') {
    throw new ForbiddenError('Manager ESS session required for manager-owned performance review templates');
  }

  const actorEmployee = await performanceSettingsRepository.findEmployeeByMembershipId(
    tenantId,
    ctx.membershipId
  );

  if (!actorEmployee) {
    throw new NotFoundError('Employee');
  }

  return actorEmployee;
};

const resolveActorEmployeeForEss = async (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureManagerEssActor(ctx);

  if (ctx.scope === 'platform') {
    throw new ForbiddenError('Employee ESS session required for employee Performance Review access');
  }

  const actorEmployee = await performanceSettingsRepository.findEmployeeByMembershipId(
    tenantId,
    ctx.membershipId
  );

  if (!actorEmployee) {
    throw new NotFoundError('Employee');
  }

  return actorEmployee;
};

const parseDateOnlyValue = (value: string) => {
  if (!ISO_DATE_PATTERN.test(value)) {
    throw new ValidationError('Date values must use YYYY-MM-DD format');
  }

  const [yearValue, monthValue, dayValue] = value.split('-').map((segment) => Number(segment));
  const parsed = new Date(Date.UTC(yearValue, monthValue - 1, dayValue));

  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Date values must be valid calendar dates');
  }

  if (
    parsed.getUTCFullYear() !== yearValue ||
    parsed.getUTCMonth() !== monthValue - 1 ||
    parsed.getUTCDate() !== dayValue
  ) {
    throw new ValidationError('Date values must be valid calendar dates');
  }

  return parsed;
};

const assertPerformanceAttachment = async (tenantId: string, attachmentId: string) => {
  const document = await prisma.tenantDocument.findFirst({
    where: {
      id: attachmentId,
      tenantId,
      archivedAt: null
    },
    select: { id: true }
  });

  if (!document) {
    throw new ValidationError('Attachment must reference an active document in this tenant');
  }
};

const normalizePrepareCellValue = async (input: {
  tenantId: string;
  column: PerformanceReviewColumnRecord;
  rawValue: string | null | undefined;
}) => {
  const trimmedValue = input.rawValue?.trim() ?? '';
  const isEditable = isEditablePrepareColumn(input.column);

  if (!isEditable) {
    if (trimmedValue.length > 0) {
      throw new ValidationError(
        `${input.column.columnName} is system-controlled and cannot be prepared manually`
      );
    }

    return {
      rawValue: '',
      hasValue: false,
      persistedValue: null as
        | null
        | { valueText: string | null; valueNumber: Prisma.Decimal | null; valueDate: Date | null; attachmentId: string | null }
    };
  }

  if (trimmedValue.length === 0) {
    return {
      rawValue: '',
      hasValue: false,
      persistedValue: null
    };
  }

  switch (input.column.dataType) {
    case PerformanceReviewColumnDataType.text:
      return {
        rawValue: trimmedValue,
        hasValue: true,
        persistedValue: {
          valueText: trimmedValue,
          valueNumber: null,
          valueDate: null,
          attachmentId: null
        }
      };
    case PerformanceReviewColumnDataType.attachment:
      await assertPerformanceAttachment(input.tenantId, trimmedValue);
      return {
        rawValue: trimmedValue,
        hasValue: true,
        persistedValue: {
          valueText: null,
          valueNumber: null,
          valueDate: null,
          attachmentId: trimmedValue
        }
      };
    case PerformanceReviewColumnDataType.number: {
      const parsedValue = Number(trimmedValue);

      if (!Number.isFinite(parsedValue)) {
        throw new ValidationError(`${input.column.columnName} must use a numeric value`);
      }

      return {
        rawValue: trimmedValue,
        hasValue: true,
        persistedValue: {
          valueText: null,
          valueNumber: new Prisma.Decimal(trimmedValue),
          valueDate: null,
          attachmentId: null
        }
      };
    }
    case PerformanceReviewColumnDataType.rating: {
      const parsedValue = Number(trimmedValue);
      const ratingMin = input.column.ratingMin ?? 1;
      const ratingMax = input.column.ratingMax ?? 5;

      if (!Number.isInteger(parsedValue) || parsedValue < ratingMin || parsedValue > ratingMax) {
        throw new ValidationError(
          `${input.column.columnName} must be a whole number between ${String(ratingMin)} and ${String(ratingMax)}`
        );
      }

      return {
        rawValue: trimmedValue,
        hasValue: true,
        persistedValue: {
          valueText: null,
          valueNumber: new Prisma.Decimal(parsedValue),
          valueDate: null,
          attachmentId: null
        }
      };
    }
    case PerformanceReviewColumnDataType.date:
      return {
        rawValue: trimmedValue,
        hasValue: true,
        persistedValue: {
          valueText: null,
          valueNumber: null,
          valueDate: parseDateOnlyValue(trimmedValue),
          attachmentId: null
        }
      };
    case PerformanceReviewColumnDataType.computed:
    default:
      throw new ValidationError(
        `${input.column.columnName} cannot be prepared manually`
      );
  }
};

const buildPreparedTemplateRows = async (input: {
  tenantId: string;
  columns: PerformanceReviewColumnRecord[];
  rows: Array<z.infer<typeof performanceReviewTemplatePrepareRowSchema>>;
}) => {
  const columnById = new Map(input.columns.map((column) => [column.id, column] as const));
  const editableColumns = input.columns.filter(isEditablePrepareColumn);
  const rowOrderSet = new Set<number>();

  const normalizedRows = input.rows
    .slice()
    .sort((left, right) => left.rowOrder - right.rowOrder)
    .map(async (row) => {
      if (rowOrderSet.has(row.rowOrder)) {
        throw new ValidationError('Each prepare row order must be unique');
      }

      rowOrderSet.add(row.rowOrder);

      const incomingValues = new Map<string, string | null | undefined>();
      for (const cell of row.cells) {
        if (incomingValues.has(cell.performanceReviewColumnId)) {
          throw new ValidationError('Each prepare row can include a column only once');
        }

        incomingValues.set(cell.performanceReviewColumnId, cell.value);
      }

      const normalizedEditableCells = await Promise.all(editableColumns.map(async (column) => {
        const normalized = await normalizePrepareCellValue({
          tenantId: input.tenantId,
          column,
          rawValue: incomingValues.get(column.id)
        });

        return {
          columnId: column.id,
          ...normalized
        };
      }));

      for (const [columnId, rawValue] of incomingValues.entries()) {
        const column = columnById.get(columnId);

        if (!column) {
          throw new ValidationError('Prepare values must belong to the linked Performance Review');
        }

        if (!isEditablePrepareColumn(column)) {
          await normalizePrepareCellValue({
            tenantId: input.tenantId,
            column,
            rawValue
          });
        }
      }

      const isUsed = normalizedEditableCells.some((cell) => cell.hasValue);
      const isComplete =
        editableColumns.length === 0 ||
        (isUsed && normalizedEditableCells.every((cell) => cell.hasValue));

      return {
        rowOrder: row.rowOrder,
        isUsed,
        isComplete,
        cells: normalizedEditableCells
          .filter((cell) => cell.persistedValue !== null)
          .map((cell) => ({
            performanceReviewDefinitionColumnId: cell.columnId,
            valueText: cell.persistedValue?.valueText ?? null,
            valueNumber: cell.persistedValue?.valueNumber ?? null,
            valueDate: cell.persistedValue?.valueDate ?? null,
            attachmentId: cell.persistedValue?.attachmentId ?? null
          }))
      };
    });

  const resolvedRows = await Promise.all(normalizedRows);

  if (rowOrderSet.size !== PERFORMANCE_REVIEW_PREPARE_DEFAULT_ROW_COUNT) {
    throw new ValidationError('Prepare grid must include the default 10 rows');
  }

  const usedRows = resolvedRows.filter((row) => row.isUsed);
  const isComplete =
    editableColumns.length === 0
      ? true
      : usedRows.length > 0 && usedRows.every((row) => row.isComplete);

  return {
    rows: resolvedRows,
    isComplete
  };
};

const assertColumnCombination = (input: {
  dataType: PerformanceReviewColumnDataType;
  filledBy: PerformanceReviewColumnFilledBy;
  type: PerformanceReviewColumnType;
  ratingMin?: number | null;
  ratingMax?: number | null;
  computedOperation?: string | null;
  computedSourceColumnIds?: string[] | null;
  computedScope?: PerformanceReviewComputedScope | null;
}) => {
  const computedOperation = input.computedOperation?.trim() || null;
  const computedSourceColumnIds = Array.from(
    new Set((input.computedSourceColumnIds ?? []).map((value) => value.trim()).filter(Boolean))
  );

  if (input.type === PerformanceReviewColumnType.computed) {
    if (input.dataType !== PerformanceReviewColumnDataType.computed) {
      throw new ValidationError('Computed columns must use dataType computed');
    }

    if (input.filledBy !== PerformanceReviewColumnFilledBy.system) {
      throw new ValidationError('Computed columns must use filledBy system');
    }

    if (!computedOperation) {
      throw new ValidationError('Computed columns require an operation');
    }

    if (
      !SUPPORTED_COMPUTED_OPERATIONS.includes(
        computedOperation as (typeof SUPPORTED_COMPUTED_OPERATIONS)[number]
      )
    ) {
      throw new ValidationError('Unsupported computed column operation');
    }

    if (!computedSourceColumnIds.length) {
      throw new ValidationError('Computed columns require at least one source column');
    }

    const computedScope = input.computedScope ?? PerformanceReviewComputedScope.per_row;

    if (
      computedScope === PerformanceReviewComputedScope.down_rows &&
      !SUPPORTED_DOWN_ROWS_OPERATIONS.includes(
        computedOperation as (typeof SUPPORTED_DOWN_ROWS_OPERATIONS)[number]
      )
    ) {
      throw new ValidationError(
        'Down-rows computed columns support sum, average, min, or max only'
      );
    }

    if (
      computedScope === PerformanceReviewComputedScope.down_rows &&
      computedSourceColumnIds.length !== 1
    ) {
      throw new ValidationError('Down-rows computed columns require exactly one source column');
    }

    return {
      ratingMin: null,
      ratingMax: null,
      computedOperation,
      computedSourceColumnIds,
      computedScope
    };
  }

  if (input.dataType === PerformanceReviewColumnDataType.computed) {
    throw new ValidationError('Only computed columns can use dataType computed');
  }

  const isFixedOwner =
    input.filledBy === PerformanceReviewColumnFilledBy.owner &&
    input.type === PerformanceReviewColumnType.fixed;
  const isVariableActor =
    (input.filledBy === PerformanceReviewColumnFilledBy.employee ||
      input.filledBy === PerformanceReviewColumnFilledBy.manager ||
      input.filledBy === PerformanceReviewColumnFilledBy.hr) &&
    input.type === PerformanceReviewColumnType.variable;

  if (!isFixedOwner && !isVariableActor) {
    throw new ValidationError(
      'Unsupported filledBy and type combination for performance review column'
    );
  }

  if (input.dataType === PerformanceReviewColumnDataType.rating) {
    const ratingMin = input.ratingMin ?? 1;
    const ratingMax = input.ratingMax ?? 5;

    if (ratingMin !== 1 || ratingMax !== 5) {
      throw new ValidationError('Rating columns must use the 1 to 5 scoring contract');
    }

    return {
      ratingMin,
      ratingMax,
      computedOperation: null,
      computedSourceColumnIds: [],
      computedScope: null
    };
  }

  return {
    ratingMin: null,
    ratingMax: null,
    computedOperation: null,
    computedSourceColumnIds: [],
    computedScope: null
  };
};

const validateComputedSourceColumns = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  performanceReviewColumnId?: string;
  sourceColumnIds: string[];
  computedScope?: PerformanceReviewComputedScope | null;
}) => {
  if (!input.sourceColumnIds.length) {
    return;
  }

  if (
    input.performanceReviewColumnId &&
    input.sourceColumnIds.includes(input.performanceReviewColumnId)
  ) {
    throw new ValidationError('Computed columns cannot reference themselves');
  }

  const matchingColumns = await performanceSettingsRepository.listPerformanceReviewColumnsByIds({
    tenantId: input.tenantId,
    performanceReviewDefinitionId: input.performanceReviewDefinitionId,
    columnIds: input.sourceColumnIds
  });

  if (matchingColumns.length !== input.sourceColumnIds.length) {
    throw new ValidationError(
      'Computed source columns must belong to the same performance review'
    );
  }

  const hasIncompatibleSourceColumn = matchingColumns.some(
    (column) => !isNumericComputedSourceDataType(column.dataType)
  );

  if (hasIncompatibleSourceColumn) {
    throw new ValidationError(
      'Computed source columns must use numeric-compatible column types only'
    );
  }

  if (input.computedScope === PerformanceReviewComputedScope.down_rows) {
    const hasNonScorableSourceColumn = matchingColumns.some(
      (column) => !isScorableDataType(column.dataType)
    );

    if (hasNonScorableSourceColumn) {
      throw new ValidationError(
        'Down-rows computed columns require a scorable numeric-compatible source column'
      );
    }
  }

  // H7: reject indirect/multi-hop dependency cycles (A -> B -> A), not just direct self-reference.
  // Only relevant on update: a brand-new column cannot yet be referenced by any other column.
  if (input.performanceReviewColumnId) {
    const definitionColumns = await performanceSettingsRepository.listPerformanceReviewColumns(
      input.tenantId,
      input.performanceReviewDefinitionId
    );
    const sourceEdges = new Map<string, string[]>(
      definitionColumns.map((column) => [
        column.id,
        column.computedSources.map((source) => source.sourceColumnId)
      ])
    );
    const targetColumnId = input.performanceReviewColumnId;
    const reachesTarget = (start: string) => {
      const visited = new Set<string>();
      const stack = [start];
      while (stack.length) {
        const node = stack.pop();
        if (node === undefined) {
          continue;
        }
        if (node === targetColumnId) {
          return true;
        }
        if (visited.has(node)) {
          continue;
        }
        visited.add(node);
        for (const next of sourceEdges.get(node) ?? []) {
          stack.push(next);
        }
      }
      return false;
    };

    if (input.sourceColumnIds.some((sourceColumnId) => reachesTarget(sourceColumnId))) {
      throw new ValidationError(
        'Computed columns cannot form a dependency cycle, directly or indirectly'
      );
    }
  }
};

const normalizePerformanceReviewFinalScoreConfig = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  finalScoreEnabled?: boolean;
  finalScoreValueColumnId?: string | null;
  finalScoreWeightColumnId?: string | null;
  finalScoreMethod?: PerformanceReviewFinalScoreAggregation | null;
}) => {
  if (!input.finalScoreEnabled) {
    return {
      finalScoreEnabled: false,
      finalScoreColumnId: null,
      finalScoreWeightColumnId: null,
      finalScoreAggregation: null
    };
  }

  if (!input.finalScoreValueColumnId) {
    throw new ValidationError('Choose the value column for the final score');
  }

  if (!input.finalScoreMethod) {
    throw new ValidationError('Choose a final score method');
  }

  const matchingColumns = await performanceSettingsRepository.listPerformanceReviewColumnsByIds({
    tenantId: input.tenantId,
    performanceReviewDefinitionId: input.performanceReviewDefinitionId,
    columnIds: [
      input.finalScoreValueColumnId,
      ...(input.finalScoreWeightColumnId ? [input.finalScoreWeightColumnId] : [])
    ]
  });

  const sourceColumn = matchingColumns.find(
    (column) => column.id === input.finalScoreValueColumnId
  );

  if (!sourceColumn) {
    throw new ValidationError(
      'Final score value column must belong to the same Performance Review'
    );
  }

  if (!isScorableDataType(sourceColumn.dataType)) {
    throw new ValidationError(
      'Final score value column must be a scorable Performance Review column'
    );
  }

  if (
    input.finalScoreMethod === PerformanceReviewFinalScoreAggregation.weighted_average &&
    sourceColumn.computedScope === PerformanceReviewComputedScope.down_rows
  ) {
    throw new ValidationError(
      'Weighted average requires a per-row value column, not a down-rows total column'
    );
  }

  let weightColumnId: string | null = null;

  if (input.finalScoreMethod === PerformanceReviewFinalScoreAggregation.weighted_average) {
    if (!input.finalScoreWeightColumnId) {
      throw new ValidationError('Choose the weight column for weighted average');
    }

    const weightColumn = matchingColumns.find(
      (column) => column.id === input.finalScoreWeightColumnId
    );

    if (!weightColumn) {
      throw new ValidationError(
        'Final score weight column must belong to the same Performance Review'
      );
    }

    if (!isNumericComputedSourceDataType(weightColumn.dataType)) {
      throw new ValidationError(
        'Final score weight column must be a numeric-compatible Performance Review column'
      );
    }

    if (weightColumn.computedScope === PerformanceReviewComputedScope.down_rows) {
      throw new ValidationError(
        'Weighted average requires a per-row weight column, not a down-rows total column'
      );
    }

    weightColumnId = weightColumn.id;
  }

  return {
    finalScoreEnabled: true,
    finalScoreColumnId: sourceColumn.id,
    finalScoreWeightColumnId: weightColumnId,
    finalScoreAggregation: input.finalScoreMethod
  };
};

const normalizePerformanceReviewScoreBands = (input: {
  bands: Array<{
    label: string;
    lowerBound: number;
    upperBound: number;
    displayOrder: number;
    color?: string | null;
  }>;
}) => {
  if (!input.bands.length) {
    throw new ValidationError('At least one score band is required');
  }

  const normalizedBands = input.bands
    .map((band) => ({
      label: band.label.trim(),
      lowerBound: Number(band.lowerBound.toFixed(2)),
      upperBound: Number(band.upperBound.toFixed(2)),
      displayOrder: band.displayOrder,
      color: band.color?.trim() ? band.color.trim() : null
    }))
    .sort((left, right) => left.displayOrder - right.displayOrder);

  const displayOrderSet = new Set<number>();

  for (const band of normalizedBands) {
    if (!band.label) {
      throw new ValidationError('Each score band requires a label');
    }

    if (band.displayOrder < 1) {
      throw new ValidationError('Score band display order must be 1 or greater');
    }

    if (displayOrderSet.has(band.displayOrder)) {
      throw new ValidationError('Score band display order must be unique within the tenant');
    }

    displayOrderSet.add(band.displayOrder);

    if (!Number.isFinite(band.lowerBound) || !Number.isFinite(band.upperBound)) {
      throw new ValidationError('Score band bounds must be valid numbers');
    }

    if (band.lowerBound > band.upperBound) {
      throw new ValidationError(
        'Each score band lower bound must be less than or equal to the upper bound'
      );
    }
  }

  for (let index = 1; index < normalizedBands.length; index += 1) {
    const previousBand = normalizedBands[index - 1];
    const currentBand = normalizedBands[index];
    const expectedLowerBound = Number((previousBand.upperBound + 0.01).toFixed(2));

    if (currentBand.lowerBound !== expectedLowerBound) {
      throw new ValidationError(
        'Score bands must be contiguous, ascending, and non-overlapping'
      );
    }
  }

  return normalizedBands;
};

const assertUniqueColumnShape = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  columnName: string;
  displayOrder: number;
  excludePerformanceReviewColumnId?: string;
}) => {
  const duplicateName = await performanceSettingsRepository.findPerformanceReviewColumnByName({
    tenantId: input.tenantId,
    performanceReviewDefinitionId: input.performanceReviewDefinitionId,
    columnName: input.columnName,
    excludeColumnId: input.excludePerformanceReviewColumnId
  });

  if (duplicateName) {
    throw new ConflictError('Performance review column name already exists');
  }

  const duplicateDisplayOrder =
    await performanceSettingsRepository.findPerformanceReviewColumnByDisplayOrder({
      tenantId: input.tenantId,
      performanceReviewDefinitionId: input.performanceReviewDefinitionId,
      displayOrder: input.displayOrder,
      excludeColumnId: input.excludePerformanceReviewColumnId
    });

  if (duplicateDisplayOrder) {
    throw new ConflictError(
      'Performance review column display order already exists for this performance review'
    );
  }
};

export const listPerformanceReviewDefinitions = async (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(tenantId, ctx);
  ensureTenantAdmin(ctx);

  const definitions =
    await performanceSettingsRepository.listPerformanceReviewDefinitions(tenantId);

  return definitions.map(formatPerformanceReviewDefinition);
};

export const createPerformanceReviewDefinition = async (
  input: z.input<typeof performanceReviewDefinitionSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = performanceReviewDefinitionSchema.parse(input);

  const duplicate =
    await performanceSettingsRepository.findPerformanceReviewDefinitionByName(
      parsedInput.tenantId,
      parsedInput.name
    );

  if (duplicate) {
    throw new ConflictError('Performance review definition name already exists');
  }

  if (parsedInput.finalScoreEnabled) {
    throw new ValidationError(
      'Final score configuration can be enabled after Performance Review columns are defined'
    );
  }

  const definition = await performanceSettingsRepository.createPerformanceReviewDefinition({
    tenantId: parsedInput.tenantId,
    name: parsedInput.name,
    ownedBy: parsedInput.ownedBy,
    finalScoreEnabled: false,
    finalScoreColumnId: null,
    finalScoreWeightColumnId: null,
    finalScoreAggregation: null
  });

  logAuditEvent('Performance review definition created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: definition.id
  });

  return formatPerformanceReviewDefinition(definition);
};

export const updatePerformanceReviewDefinition = async (
  input: z.input<typeof updatePerformanceReviewDefinitionSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = updatePerformanceReviewDefinitionSchema.parse(input);
  const definition = await resolvePerformanceReviewDefinition(
    parsedInput.performanceReviewDefinitionId,
    parsedInput.tenantId
  );

  const nextName = parsedInput.name?.trim() ?? definition.name;
  const nextOwnedBy = parsedInput.ownedBy ?? definition.ownedBy;
  const nextFinalScoreConfig = await normalizePerformanceReviewFinalScoreConfig({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: definition.id,
    finalScoreEnabled: parsedInput.finalScoreEnabled ?? definition.finalScoreEnabled,
    finalScoreValueColumnId:
      parsedInput.finalScoreValueColumnId === undefined
        ? definition.finalScoreColumnId
        : parsedInput.finalScoreValueColumnId,
    finalScoreWeightColumnId:
      parsedInput.finalScoreWeightColumnId === undefined
        ? definition.finalScoreWeightColumnId
        : parsedInput.finalScoreWeightColumnId,
    finalScoreMethod:
      parsedInput.finalScoreMethod === undefined
        ? definition.finalScoreAggregation
        : parsedInput.finalScoreMethod
  });

  const duplicate =
    await performanceSettingsRepository.findPerformanceReviewDefinitionByName(
      parsedInput.tenantId,
      nextName,
      definition.id
    );

  if (duplicate) {
    throw new ConflictError('Performance review definition name already exists');
  }

  const updatedDefinition =
    await performanceSettingsRepository.updatePerformanceReviewDefinition(definition.id, {
      name: nextName,
      ownedBy: nextOwnedBy,
      ...nextFinalScoreConfig
    });

  logAuditEvent('Performance review definition updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: definition.id
  });

  return formatPerformanceReviewDefinition(updatedDefinition);
};

export const listPerformanceReviewColumns = async (
  performanceReviewDefinitionId: string,
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(tenantId, ctx);
  ensureTenantAdmin(ctx);
  await resolvePerformanceReviewDefinition(performanceReviewDefinitionId, tenantId);

  const columns = await performanceSettingsRepository.listPerformanceReviewColumns(
    tenantId,
    performanceReviewDefinitionId
  );

  return columns.map(formatPerformanceReviewColumn);
};

export const createPerformanceReviewColumn = async (
  input: z.input<typeof performanceReviewColumnSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = performanceReviewColumnSchema.parse(input);
  await resolvePerformanceReviewDefinition(
    parsedInput.performanceReviewDefinitionId,
    parsedInput.tenantId
  );

  const normalizedColumn = assertColumnCombination(parsedInput);
  await validateComputedSourceColumns({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    sourceColumnIds: normalizedColumn.computedSourceColumnIds,
    computedScope: normalizedColumn.computedScope
  });
  await assertUniqueColumnShape({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    columnName: parsedInput.columnName,
    displayOrder: parsedInput.displayOrder
  });

  const column = await performanceSettingsRepository.createPerformanceReviewColumn({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    columnName: parsedInput.columnName,
    dataType: parsedInput.dataType,
    filledBy: parsedInput.filledBy,
    columnType: parsedInput.type,
    displayOrder: parsedInput.displayOrder,
    ratingMin: normalizedColumn.ratingMin,
    ratingMax: normalizedColumn.ratingMax,
    computedOperation: normalizedColumn.computedOperation,
    computedScope: normalizedColumn.computedScope,
    computedSourceColumnIds: normalizedColumn.computedSourceColumnIds
  });

  logAuditEvent('Performance review column created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    performanceReviewColumnId: column.id
  });

  return formatPerformanceReviewColumn(column);
};

export const updatePerformanceReviewColumn = async (
  input: z.input<typeof updatePerformanceReviewColumnSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = updatePerformanceReviewColumnSchema.parse(input);
  const column = await resolvePerformanceReviewColumn(
    parsedInput.performanceReviewColumnId,
    parsedInput.tenantId
  );

  const nextPerformanceReviewDefinitionId =
    parsedInput.performanceReviewDefinitionId ?? column.performanceReviewDefinitionId;
  await resolvePerformanceReviewDefinition(
    nextPerformanceReviewDefinitionId,
    parsedInput.tenantId
  );

  const normalizedColumn = assertColumnCombination({
    dataType: parsedInput.dataType ?? column.dataType,
    filledBy: parsedInput.filledBy ?? column.filledBy,
    type: parsedInput.type ?? column.columnType,
    ratingMin: parsedInput.ratingMin ?? column.ratingMin,
    ratingMax: parsedInput.ratingMax ?? column.ratingMax,
    computedOperation:
      parsedInput.computedOperation === undefined
        ? column.computedOperation
        : parsedInput.computedOperation,
    computedSourceColumnIds:
      parsedInput.computedSourceColumnIds === undefined
        ? column.computedSources.map((source) => source.sourceColumnId)
        : parsedInput.computedSourceColumnIds,
    computedScope:
      parsedInput.computedScope === undefined
        ? column.computedScope
        : parsedInput.computedScope
  });

  const nextColumnName = parsedInput.columnName?.trim() ?? column.columnName;
  const nextDisplayOrder = parsedInput.displayOrder ?? column.displayOrder;

  await validateComputedSourceColumns({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: nextPerformanceReviewDefinitionId,
    performanceReviewColumnId: column.id,
    sourceColumnIds: normalizedColumn.computedSourceColumnIds,
    computedScope: normalizedColumn.computedScope
  });
  await assertUniqueColumnShape({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: nextPerformanceReviewDefinitionId,
    columnName: nextColumnName,
    displayOrder: nextDisplayOrder,
    excludePerformanceReviewColumnId: column.id
  });

  const updatedColumn = await performanceSettingsRepository.updatePerformanceReviewColumn(
    column.id,
    {
      tenantId: parsedInput.tenantId,
      performanceReviewDefinitionId: nextPerformanceReviewDefinitionId,
      columnName: nextColumnName,
      dataType: parsedInput.dataType ?? column.dataType,
      filledBy: parsedInput.filledBy ?? column.filledBy,
      columnType: parsedInput.type ?? column.columnType,
      displayOrder: nextDisplayOrder,
      ratingMin: normalizedColumn.ratingMin,
      ratingMax: normalizedColumn.ratingMax,
      computedOperation: normalizedColumn.computedOperation,
      computedScope: normalizedColumn.computedScope,
      computedSourceColumnIds: normalizedColumn.computedSourceColumnIds
    }
  );

  logAuditEvent('Performance review column updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: nextPerformanceReviewDefinitionId,
    performanceReviewColumnId: column.id
  });

  return formatPerformanceReviewColumn(updatedColumn);
};

export const listPerformanceReviewDefinitionsByOwner = async (
  tenantId: string,
  ownedBy: PerformanceReviewOwner,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(tenantId, ctx);
  if (ownedBy === PerformanceReviewOwner.hr) {
    ensureTenantAdmin(ctx);
  } else {
    ensureManagerEssActor(ctx);
  }

  const definitions = await performanceSettingsRepository.listPerformanceReviewDefinitionsByOwner(
    tenantId,
    ownedBy
  );

  return definitions.map(formatPerformanceReviewDefinition);
};

export const listManagerVisiblePerformanceReviewDefinitions = async (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(tenantId, ctx);
  const actorEmployee = await resolveActorEmployeeForManagerFlow(tenantId, ctx);
  const definitions =
    await performanceSettingsRepository.listManagerVisiblePerformanceReviewDefinitions({
      tenantId,
      managerEmployeeId: actorEmployee.id
    });

  return definitions.map(formatPerformanceReviewDefinition);
};

export const getPerformancePeriodSettings = async (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(tenantId, ctx);
  ensureTenantAdmin(ctx);

  const settings = await performanceSettingsRepository.getPerformancePeriodSettings(tenantId);

  return formatPerformancePeriodSettings(settings);
};

export const updatePerformancePeriodSettings = async (
  input: z.input<typeof performanceReviewPeriodSettingsSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = performanceReviewPeriodSettingsSchema.parse(input);

  const settings = await performanceSettingsRepository.upsertPerformancePeriodSettings({
    tenantId: parsedInput.tenantId,
    weekStartsOn: parsedInput.weekStartsOn,
    fiscalYearStartMonth: parsedInput.fiscalYearStartMonth
  });

  logAuditEvent('Performance period settings updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    weekStartsOn: parsedInput.weekStartsOn,
    fiscalYearStartMonth: parsedInput.fiscalYearStartMonth
  });

  return formatPerformancePeriodSettings(settings);
};

export const listPerformanceReviewScoreBands = async (
  tenantId: string,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(tenantId, ctx);
  ensureTenantAdmin(ctx);
  const bands = await ensureDefaultPerformanceReviewScoreBands(tenantId);

  return bands.map(formatPerformanceReviewScoreBand);
};

export const replacePerformanceReviewScoreBands = async (
  input: z.input<typeof performanceReviewScoreBandsSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = performanceReviewScoreBandsSchema.parse(input);
  const normalizedBands = normalizePerformanceReviewScoreBands({
    bands: parsedInput.bands
  });
  const bands = await performanceSettingsRepository.replacePerformanceReviewScoreBands({
    tenantId: parsedInput.tenantId,
    bands: normalizedBands
  });

  logAuditEvent('Performance review score bands updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    bandCount: bands.length
  });

  return bands.map(formatPerformanceReviewScoreBand);
};

export const listPerformanceReviewTemplates = async (
  input: z.input<typeof performanceReviewTemplateFiltersSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewTemplateFiltersSchema.parse(input);
  const visibilityScope = parsedInput.visibilityScope ?? 'owner';

  if (parsedInput.ownerPath === 'hr') {
    ensureTenantAdmin(ctx);
  } else {
    ensureManagerEssActor(ctx);
  }

  if (visibilityScope === 'all' && parsedInput.ownerPath !== 'hr') {
    throw new ForbiddenError(
      'Only HR can load all visible Performance Review templates'
    );
  }

  const templates = await performanceSettingsRepository.listPerformanceReviewTemplates({
    tenantId: parsedInput.tenantId,
    ownedBy:
      visibilityScope === 'all'
        ? undefined
        : parsedInput.ownerPath === 'hr'
          ? PerformanceReviewOwner.hr
          : undefined,
    creatorMembershipId:
      parsedInput.ownerPath === 'manager' && ctx.scope === 'tenant'
        ? ctx.membershipId
        : undefined,
    managerEmployeeId:
      parsedInput.ownerPath === 'manager'
        ? (await resolveActorEmployeeForManagerFlow(parsedInput.tenantId, ctx)).id
        : undefined,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId || undefined,
    templateName: parsedInput.templateName || undefined,
    cycleName: parsedInput.cycleName || undefined,
    cadence: parsedInput.cadence,
    periodStartFrom: parsedInput.periodStartFrom
      ? new Date(parsedInput.periodStartFrom)
      : undefined,
    periodEndTo: parsedInput.periodEndTo ? new Date(parsedInput.periodEndTo) : undefined
  });

  return templates.map(formatPerformanceReviewTemplate);
};

export const createPerformanceReviewTemplate = async (
  input: z.input<typeof performanceReviewTemplateSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewTemplateSchema.parse(input);
  const definition = await resolvePerformanceReviewDefinition(
    parsedInput.performanceReviewDefinitionId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: definition.ownedBy,
    ctx
  });

  const template = await performanceSettingsRepository.createPerformanceReviewTemplate({
    tenantId: parsedInput.tenantId,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : '',
    seriesId: `performance_review_series_${randomUUID()}`,
    templateName: parsedInput.templateName,
    description: parsedInput.description?.trim() || null,
    cycleName: parsedInput.cycleName,
    cadence: parsedInput.cadence,
    periodStart: new Date(parsedInput.periodStart),
    periodEnd: new Date(parsedInput.periodEnd),
    status: PerformanceReviewTemplateStatus.draft
  });

  logAuditEvent('Performance review template created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    performanceReviewTemplateId: template.id
  });

  return formatPerformanceReviewTemplate(template);
};

export const updatePerformanceReviewTemplate = async (
  input: z.input<typeof updatePerformanceReviewTemplateSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updatePerformanceReviewTemplateSchema.parse(input);
  const existingTemplate = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );
  const definition = await resolvePerformanceReviewDefinition(
    parsedInput.performanceReviewDefinitionId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: definition.ownedBy,
    ctx
  });

  const updatedTemplate = await performanceSettingsRepository.updatePerformanceReviewTemplate(
    existingTemplate.id,
    {
      performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
      templateName: parsedInput.templateName,
      description: parsedInput.description?.trim() || null,
      cycleName: parsedInput.cycleName,
      cadence: parsedInput.cadence,
      periodStart: new Date(parsedInput.periodStart),
      periodEnd: new Date(parsedInput.periodEnd)
    }
  );

  logAuditEvent('Performance review template updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewDefinitionId: parsedInput.performanceReviewDefinitionId,
    performanceReviewTemplateId: existingTemplate.id
  });

  return formatPerformanceReviewTemplate(updatedTemplate);
};

export const updatePerformanceReviewTemplateStatus = async (
  input: z.input<typeof updatePerformanceReviewTemplateStatusSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updatePerformanceReviewTemplateStatusSchema.parse(input);
  const existingTemplate = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: existingTemplate.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: parsedInput.tenantId,
      template: existingTemplate,
      ctx
    });
  }
  assertTemplateStatusTransition({
    currentStatus: existingTemplate.status,
    nextStatus: parsedInput.status
  });

  const updatedTemplate = await performanceSettingsRepository.updatePerformanceReviewTemplateStatus(
    existingTemplate.id,
    parsedInput.status
  );

  logAuditEvent('Performance review template status updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewDefinitionId: existingTemplate.performanceReviewDefinitionId,
    performanceReviewTemplateId: existingTemplate.id,
    previousStatus: existingTemplate.status,
    nextStatus: parsedInput.status
  });

  return formatPerformanceReviewTemplate(updatedTemplate);
};

export const clonePerformanceReviewTemplateForward = async (
  input: z.input<typeof performanceReviewCloneForwardSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewCloneForwardSchema.parse(input);
  const existingTemplate = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: existingTemplate.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: parsedInput.tenantId,
      template: existingTemplate,
      ctx
    });
  }

  if (existingTemplate.status === PerformanceReviewTemplateStatus.draft) {
    throw new ValidationError(
      'Draft Performance Review templates cannot be cloned forward yet'
    );
  }

  const result = await clonePerformanceReviewTemplateSuccessor({
    tenantId: parsedInput.tenantId,
    existingTemplate: {
      ...existingTemplate,
      createdByMembershipId:
        ctx.scope === 'tenant'
          ? existingTemplate.createdByMembershipId ?? ctx.membershipId
          : existingTemplate.createdByMembershipId ?? ''
    }
  });

  logAuditEvent('Performance review template cloned forward', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewDefinitionId: existingTemplate.performanceReviewDefinitionId,
    performanceReviewTemplateId: existingTemplate.id,
    successorPerformanceReviewTemplateId: result.template.id,
    nextPeriodStart: result.nextPeriod.periodStart.toISOString(),
    nextPeriodEnd: result.nextPeriod.periodEnd.toISOString()
  });

  return {
    template: formatPerformanceReviewTemplate(result.template),
    periodSettings: formatPerformancePeriodSettings(result.periodSettings)
  };
};

export const runPerformanceReviewLifecycleJob = async (input?: {
  now?: Date;
}) => {
  const referenceTime = input?.now ?? new Date();
  const tenantIds =
    await performanceSettingsRepository.listTenantIdsWithDuePerformanceReviewTemplates();

  const tenantResults: Array<{
    tenantId: string;
    processed: number;
    rolledForward: number;
    closedOnly: number;
    failed: number;
    templateResults: Array<{
      performanceReviewTemplateId: string;
      action: 'rolled_forward' | 'closed_only' | 'failed';
      successorPerformanceReviewTemplateId?: string;
      message?: string;
    }>;
  }> = [];

  for (const tenantId of tenantIds) {
    const tenantResult = {
      tenantId,
      processed: 0,
      rolledForward: 0,
      closedOnly: 0,
      failed: 0,
      templateResults: [] as Array<{
        performanceReviewTemplateId: string;
        action: 'rolled_forward' | 'closed_only' | 'failed';
        successorPerformanceReviewTemplateId?: string;
        message?: string;
      }>
    };

    try {
      const periodSettings =
        await performanceSettingsRepository.getPerformancePeriodSettings(tenantId);
      const candidateTemplates =
        await performanceSettingsRepository.listDuePerformanceReviewTemplatesForTenant({
          tenantId,
          limit: PERFORMANCE_REVIEW_LIFECYCLE_BATCH_LIMIT
        });
      const dueTemplates: typeof candidateTemplates = [];

      for (const template of candidateTemplates) {
        if (
          !isPerformanceReviewTemplateDueForLifecycle({
            status: template.status,
            periodEnd: template.periodEnd,
            now: referenceTime,
            timeZone: periodSettings.defaultTimezone
          })
        ) {
          break;
        }

        dueTemplates.push(template);
      }

      for (const template of dueTemplates) {
        tenantResult.processed += 1;

        try {
          if (
            resolvePerformanceReviewLifecycleAction(template.autoRenew) === 'closed_only'
          ) {
            await performanceSettingsRepository.updatePerformanceReviewTemplateStatus(
              template.id,
              PerformanceReviewTemplateStatus.closed
            );

            logAuditEvent('Performance review lifecycle auto-closed template', {
              actorUserId: PERFORMANCE_REVIEW_LIFECYCLE_ACTOR_USER_ID,
              tenantId,
              ownerPath: template.performanceReviewDefinition.ownedBy,
              performanceReviewDefinitionId: template.performanceReviewDefinitionId,
              performanceReviewTemplateId: template.id
            });

            tenantResult.closedOnly += 1;
            tenantResult.templateResults.push({
              performanceReviewTemplateId: template.id,
              action: 'closed_only'
            });
            continue;
          }

          const result = await clonePerformanceReviewTemplateSuccessor({
            tenantId,
            existingTemplate: template
          });

          logAuditEvent('Performance review lifecycle rolled forward template', {
            actorUserId: PERFORMANCE_REVIEW_LIFECYCLE_ACTOR_USER_ID,
            tenantId,
            ownerPath: template.performanceReviewDefinition.ownedBy,
            performanceReviewDefinitionId: template.performanceReviewDefinitionId,
            performanceReviewTemplateId: template.id,
            successorPerformanceReviewTemplateId: result.template.id,
            nextPeriodStart: result.nextPeriod.periodStart.toISOString(),
            nextPeriodEnd: result.nextPeriod.periodEnd.toISOString()
          });

          tenantResult.rolledForward += 1;
          tenantResult.templateResults.push({
            performanceReviewTemplateId: template.id,
            action: 'rolled_forward',
            successorPerformanceReviewTemplateId: result.template.id
          });
        } catch (error) {
          tenantResult.failed += 1;
          tenantResult.templateResults.push({
            performanceReviewTemplateId: template.id,
            action: 'failed',
            message: error instanceof Error ? error.message : 'Unexpected lifecycle failure'
          });

          logger.error(
            {
              service: 'performance-settings',
              tenantId,
              performanceReviewTemplateId: template.id,
              error:
                error instanceof Error
                  ? { message: error.message, stack: error.stack }
                  : error
            },
            'Performance review lifecycle template processing failed'
          );
        }
      }
    } catch (error) {
      tenantResult.failed += 1;
      tenantResult.templateResults.push({
        performanceReviewTemplateId: 'tenant_lifecycle',
        action: 'failed',
        message: error instanceof Error ? error.message : 'Unexpected tenant lifecycle failure'
      });

      logger.error(
        {
          service: 'performance-settings',
          tenantId,
          error:
            error instanceof Error ? { message: error.message, stack: error.stack } : error
        },
        'Performance review lifecycle tenant processing failed'
      );
    }

    tenantResults.push(tenantResult);
  }

  return {
    ranAt: referenceTime.toISOString(),
    tenantCount: tenantResults.length,
    processed: tenantResults.reduce((sum, tenant) => sum + tenant.processed, 0),
    rolledForward: tenantResults.reduce((sum, tenant) => sum + tenant.rolledForward, 0),
    closedOnly: tenantResults.reduce((sum, tenant) => sum + tenant.closedOnly, 0),
    failed: tenantResults.reduce((sum, tenant) => sum + tenant.failed, 0),
    tenants: tenantResults
  };
};

export const getPerformanceReviewTemplatePreparation = async (
  input: {
    tenantId: string;
    ownerPath: z.infer<typeof performanceReviewTemplateOwnerPathSchema>;
    performanceReviewTemplateId: string;
  },
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const template = await resolvePerformanceReviewTemplatePreparation(
    input.performanceReviewTemplateId,
    input.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: input.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (input.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: input.tenantId,
      template,
      ctx
    });
  }

  return formatPerformanceReviewTemplatePreparation(template);
};

export const savePerformanceReviewTemplatePreparation = async (
  input: z.input<typeof performanceReviewTemplatePrepareSaveSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewTemplatePrepareSaveSchema.parse(input);
  const template = await resolvePerformanceReviewTemplatePreparation(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });

  if (template.status === PerformanceReviewTemplateStatus.closed) {
    throw new ValidationError('Closed performance review templates cannot be prepared');
  }

  const preparedRows = await buildPreparedTemplateRows({
    tenantId: parsedInput.tenantId,
    columns: template.performanceReviewDefinition.columns,
    rows: parsedInput.rows
  });
  const nextStatus = preparedRows.isComplete
    ? PerformanceReviewTemplateStatus.active
    : PerformanceReviewTemplateStatus.draft;

  const savedTemplate = await performanceSettingsRepository.savePerformanceReviewTemplatePreparation(
    {
      tenantId: parsedInput.tenantId,
      performanceReviewTemplateId: template.id,
      status: nextStatus,
      rows: preparedRows.rows.map((row) => ({
        rowOrder: row.rowOrder,
        cells: row.cells
      }))
    }
  );

  logAuditEvent('Performance review template prepared', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewDefinitionId: template.performanceReviewDefinitionId,
    performanceReviewTemplateId: template.id,
    nextStatus
  });

  return formatPerformanceReviewTemplatePreparation(savedTemplate);
};

export const listPerformanceReviewTemplateAssignments = async (
  input: z.input<typeof performanceReviewTemplateAssignmentsFiltersSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewTemplateAssignmentsFiltersSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: parsedInput.tenantId,
      template,
      ctx
    });
  }
  assertTemplateReadyForAssignment(template);

  const managerActorEmployeeId =
    parsedInput.ownerPath === 'manager'
      ? (await resolveActorEmployeeForManagerFlow(parsedInput.tenantId, ctx)).id
      : undefined;

  const assignments = await performanceSettingsRepository.listPerformanceReviewTemplateAssignments(
    parsedInput.tenantId,
    template.id
  );
  const assignedEmployeeIds = assignments.map((assignment) => assignment.employeeId);
  const employees = await performanceSettingsRepository.listAssignableEmployees({
    tenantId: parsedInput.tenantId,
    search: parsedInput.search?.trim() || undefined,
    excludeEmployeeIds: assignedEmployeeIds,
    managerEmployeeId: managerActorEmployeeId
  });

  return {
    template: formatPerformanceReviewTemplate(template),
    assignments: assignments.map(formatPerformanceReviewTemplateAssignment),
    employees: employees.map(formatAssignableEmployee),
    assignmentModeOptions:
      parsedInput.ownerPath === 'hr'
        ? (['selected', 'all'] as const)
        : (['selected'] as const)
  };
};

export const createPerformanceReviewTemplateAssignments = async (
  input: z.input<typeof createPerformanceReviewTemplateAssignmentsSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = createPerformanceReviewTemplateAssignmentsSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: parsedInput.tenantId,
      template,
      ctx
    });
  }
  assertTemplateReadyForAssignment(template);

  const managerActorEmployeeId =
    parsedInput.ownerPath === 'manager'
      ? (await resolveActorEmployeeForManagerFlow(parsedInput.tenantId, ctx)).id
      : undefined;

  const existingAssignments =
    await performanceSettingsRepository.listPerformanceReviewTemplateAssignments(
      parsedInput.tenantId,
      template.id
    );
  const assignedEmployeeIdSet = new Set(
    existingAssignments.map((assignment) => assignment.employeeId)
  );
  let employees: AssignableEmployeeRecord[] = [];
  let employeeIds: string[] = [];

  if (parsedInput.assignMode === 'all') {
    if (parsedInput.ownerPath !== 'hr') {
      throw new ValidationError('Assign all employees is available only from the HR flow');
    }

    employees = await performanceSettingsRepository.listAssignableEmployees({
      tenantId: parsedInput.tenantId,
      search: parsedInput.search?.trim() || undefined,
      excludeEmployeeIds: Array.from(assignedEmployeeIdSet)
    });
    employeeIds = employees.map((employee) => employee.id);

    if (employeeIds.length === 0) {
      throw new ValidationError('No active employees are available to assign');
    }
  } else {
    employeeIds = Array.from(
      new Set(parsedInput.employeeIds.map((employeeId) => employeeId.trim()).filter(Boolean))
    );

    if (employeeIds.length === 0) {
      throw new ValidationError('Select at least one employee');
    }

    employees = await performanceSettingsRepository.listEmployeesByIds({
      tenantId: parsedInput.tenantId,
      employeeIds
    });

    if (employees.length !== employeeIds.length) {
      throw new NotFoundError('Employee');
    }

    if (managerActorEmployeeId) {
      const hasNonReport = employees.some(
        (employee) => employee.managerEmployeeId !== managerActorEmployeeId
      );

      if (hasNonReport) {
        throw new ForbiddenError(
          'Managers can assign Performance Reviews only to their direct reports'
        );
      }
    }

    const inactiveEmployee = employees.find(
      (employee) => employee.employmentStatus !== 'active'
    );

    if (inactiveEmployee) {
      throw new ValidationError('Inactive employees cannot be assigned');
    }

    const duplicateEmployee = employees.find((employee) =>
      assignedEmployeeIdSet.has(employee.id)
    );

    if (duplicateEmployee) {
      throw new ConflictError('Employee is already assigned to this Performance Review template');
    }
  }

  await performanceSettingsRepository.createPerformanceReviewTemplateAssignments({
    tenantId: parsedInput.tenantId,
    performanceReviewTemplateId: template.id,
    employeeIds
  });

  logAuditEvent('Performance review template assignments created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewTemplateId: template.id,
    employeeIds
  });

  return listPerformanceReviewTemplateAssignments(
    {
      tenantId: parsedInput.tenantId,
      ownerPath: parsedInput.ownerPath,
      performanceReviewTemplateId: template.id,
      search: parsedInput.search?.trim() || undefined
    },
    ctx
  );
};

export const deletePerformanceReviewTemplateAssignment = async (
  input: z.input<typeof deletePerformanceReviewTemplateAssignmentSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = deletePerformanceReviewTemplateAssignmentSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: parsedInput.tenantId,
      template,
      ctx
    });
  }
  assertTemplateReadyForAssignment(template);

  const deleted = await performanceSettingsRepository.deletePerformanceReviewTemplateAssignment(
    parsedInput.tenantId,
    template.id,
    parsedInput.employeeId
  );

  if (deleted.count === 0) {
    throw new NotFoundError('Performance review template assignment');
  }

  logAuditEvent('Performance review template assignment deleted', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewTemplateId: template.id,
    employeeId: parsedInput.employeeId
  });

  return listPerformanceReviewTemplateAssignments(
    {
      tenantId: parsedInput.tenantId,
      ownerPath: parsedInput.ownerPath,
      performanceReviewTemplateId: template.id
    },
    ctx
  );
};

export const listEmployeePerformanceReviews = async (
  input: z.input<typeof performanceReviewRecordFiltersSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewRecordFiltersSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateViewAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    await assertManagerCanViewTemplate({
      tenantId: parsedInput.tenantId,
      performanceReviewTemplateId: template.id,
      ctx
    });
  }

  await performanceSettingsRepository.ensureEmployeePerformanceReviewsForTemplate(
    parsedInput.tenantId,
    template.id
  );

  const createdFrom = parsedInput.createdFrom
    ? parseDateOnlyValue(parsedInput.createdFrom)
    : undefined;
  const createdTo = parsedInput.createdTo
    ? (() => {
        const value = parseDateOnlyValue(parsedInput.createdTo);
        value.setUTCHours(23, 59, 59, 999);
        return value;
      })()
    : undefined;
  const managerActorEmployeeId =
    parsedInput.ownerPath === 'manager'
      ? (await resolveActorEmployeeForManagerFlow(parsedInput.tenantId, ctx)).id
      : undefined;

  const reviews = await performanceSettingsRepository.listEmployeePerformanceReviews({
    tenantId: parsedInput.tenantId,
    performanceReviewTemplateId: template.id,
    managerEmployeeId: managerActorEmployeeId,
    employeeName: parsedInput.employeeName?.trim() || undefined,
    createdFrom,
    createdTo
  });

  return {
    template: formatPerformanceReviewTemplate(template),
    performanceReviews: reviews.map(formatEmployeePerformanceReviewSummary)
  };
};

export const getEmployeePerformanceReview = async (
  input: z.input<typeof performanceReviewRecordDetailSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = performanceReviewRecordDetailSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateViewAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    await assertManagerCanViewTemplate({
      tenantId: parsedInput.tenantId,
      performanceReviewTemplateId: template.id,
      ctx
    });
  }

  await performanceSettingsRepository.ensureEmployeePerformanceReviewsForTemplate(
    parsedInput.tenantId,
    template.id
  );

  const review = await performanceSettingsRepository.findEmployeePerformanceReviewById(
    parsedInput.tenantId,
    parsedInput.employeePerformanceReviewId
  );

  if (!review || review.performanceReviewTemplateId !== template.id) {
    throw new NotFoundError(
      'Employee performance review',
      parsedInput.employeePerformanceReviewId
    );
  }

  if (
    parsedInput.ownerPath === 'manager' &&
    review.employee.managerEmployeeId !==
      (await resolveActorEmployeeForManagerFlow(parsedInput.tenantId, ctx)).id
  ) {
    throw new ForbiddenError(
      'Managers can view Performance Reviews only for their direct reportees'
    );
  }

  logAuditEvent('Employee performance review opened', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewTemplateId: template.id,
    employeePerformanceReviewId: review.id,
    employeeId: review.employeeId
  });

  return formatEmployeePerformanceReviewDetail({
    review,
    currentActor: parsedInput.ownerPath === 'hr' ? 'hr' : 'manager'
  });
};

export const listEssEmployeePerformanceReviews = async (
  input: z.input<typeof employeeSelfPerformanceReviewFiltersSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = employeeSelfPerformanceReviewFiltersSchema.parse(input);
  const actorEmployee = await resolveActorEmployeeForEss(parsedInput.tenantId, ctx);
  const assignedTemplateIds =
    await performanceSettingsRepository.listAssignedPerformanceReviewTemplateIdsForEmployee(
      parsedInput.tenantId,
      actorEmployee.id
    );

  await Promise.all(
    Array.from(new Set(assignedTemplateIds.map((item) => item.performanceReviewTemplateId))).map(
      (performanceReviewTemplateId) =>
        performanceSettingsRepository.ensureEmployeePerformanceReviewsForTemplate(
          parsedInput.tenantId,
          performanceReviewTemplateId
        )
    )
  );

  const periodStartFrom = parsedInput.periodStartFrom
    ? parseDateOnlyValue(parsedInput.periodStartFrom)
    : undefined;
  const periodEndTo = parsedInput.periodEndTo
    ? (() => {
        const value = parseDateOnlyValue(parsedInput.periodEndTo);
        value.setUTCHours(23, 59, 59, 999);
        return value;
      })()
    : undefined;

  const reviews = await performanceSettingsRepository.listEmployeeSelfPerformanceReviews({
    tenantId: parsedInput.tenantId,
    employeeId: actorEmployee.id,
    seriesId: parsedInput.seriesId?.trim() || undefined,
    performanceReviewName: parsedInput.performanceReviewName?.trim() || undefined,
    templateName: parsedInput.templateName?.trim() || undefined,
    cycleName: parsedInput.cycleName?.trim() || undefined,
    periodStartFrom,
    periodEndTo
  });
  const formattedReviews = reviews.map(formatEmployeeSelfPerformanceReviewSummary);

  return {
    actorEmployee: {
      id: actorEmployee.id,
      displayName: actorEmployee.displayName,
      employeeCode: actorEmployee.employeeCode,
      email: actorEmployee.email,
      designation: actorEmployee.designation
    },
    summary: buildEssPerformanceReviewDashboardSummary(formattedReviews),
    seriesOptions: buildEssPerformanceReviewSeriesOptions(formattedReviews),
    trendSeries: buildEssPerformanceReviewTrendSeries(formattedReviews),
    performanceReviews: formattedReviews
  };
};

export const getManagerTeamPerformanceDashboard = async (
  input: z.input<typeof managerTeamDashboardFiltersSchema>,
  ctx: PerformanceSettingsContext
): Promise<ManagerTeamPerformanceDashboardPayload> => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = managerTeamDashboardFiltersSchema.parse(input);

  // H1: the acting manager is resolved server-side from the session, never trusted from the client.
  const manager = await resolveActorEmployeeForManagerFlow(parsedInput.tenantId, ctx);

  // H1: only this manager's active direct reports are ever in scope.
  const directReports = await performanceSettingsRepository.listAssignableEmployees({
    tenantId: parsedInput.tenantId,
    managerEmployeeId: manager.id
  });
  const reports = [...directReports].sort((left, right) =>
    left.displayName.localeCompare(right.displayName)
  );
  const reportIds = reports.map((report) => report.id);

  if (parsedInput.reportEmployeeId && !reportIds.includes(parsedInput.reportEmployeeId)) {
    throw new NotFoundError('Employee performance review', parsedInput.reportEmployeeId);
  }

  const scopedIds = parsedInput.reportEmployeeId ? [parsedInput.reportEmployeeId] : reportIds;

  if (scopedIds.length) {
    const assignedTemplateIdLists = await Promise.all(
      scopedIds.map((employeeId) =>
        performanceSettingsRepository.listAssignedPerformanceReviewTemplateIdsForEmployee(
          parsedInput.tenantId,
          employeeId
        )
      )
    );
    const templateIds = Array.from(
      new Set(assignedTemplateIdLists.flat().map((item) => item.performanceReviewTemplateId))
    );
    await Promise.all(
      templateIds.map((templateId) =>
        performanceSettingsRepository.ensureEmployeePerformanceReviewsForTemplate(
          parsedInput.tenantId,
          templateId
        )
      )
    );
  }

  const periodStartFrom = parsedInput.periodStartFrom
    ? parseDateOnlyValue(parsedInput.periodStartFrom)
    : undefined;
  const periodEndTo = parsedInput.periodEndTo
    ? (() => {
        const value = parseDateOnlyValue(parsedInput.periodEndTo);
        value.setUTCHours(23, 59, 59, 999);
        return value;
      })()
    : undefined;

  const records = scopedIds.length
    ? await performanceSettingsRepository.listEmployeePerformanceReviewsForEmployees({
        tenantId: parsedInput.tenantId,
        employeeIds: scopedIds,
        seriesId: parsedInput.seriesId?.trim() || undefined,
        performanceReviewName: parsedInput.performanceReviewName?.trim() || undefined,
        periodStartFrom,
        periodEndTo
      })
    : [];

  const rows = records.map((record) => ({
    employeeId: record.employeeId,
    summary: formatEmployeeSelfPerformanceReviewSummary(record)
  }));
  const reportById = new Map(reports.map((report) => [report.id, report] as const));

  const waitingOnMe = rows
    .filter((row) => row.summary.currentStageRole === 'manager')
    .map((row) => {
      const report = reportById.get(row.employeeId);
      return {
        employeePerformanceReviewId: row.summary.id,
        performanceReviewTemplateId: row.summary.performanceReviewTemplateId,
        employee: {
          id: row.employeeId,
          displayName: report?.displayName ?? 'Unknown employee',
          employeeCode: report?.employeeCode ?? null
        },
        performanceReviewName: row.summary.performanceReviewName,
        cycleName: row.summary.cycleName,
        periodStart: row.summary.periodStart,
        periodEnd: row.summary.periodEnd
      };
    });

  const latestByEmployee = new Map<string, ManagerTeamReviewSummary>();
  for (const row of rows) {
    if (!latestByEmployee.has(row.employeeId)) {
      latestByEmployee.set(row.employeeId, row.summary);
    }
  }

  const reportsRoster = reports.map((report) => ({
    employee: {
      id: report.id,
      displayName: report.displayName,
      employeeCode: report.employeeCode,
      designation: report.designation
    },
    latestReview: latestByEmployee.get(report.id) ?? null
  }));

  const scoredRows = rows.filter((row) => row.summary.finalScore !== null);
  const teamAverageScore = scoredRows.length
    ? Number(
        (
          scoredRows.reduce((sum, row) => sum + (row.summary.finalScore ?? 0), 0) /
          scoredRows.length
        ).toFixed(2)
      )
    : null;
  const finalizedCount = rows.filter((row) => row.summary.workflowStatus === 'finalized').length;
  const teamCompletionPct = rows.length
    ? Math.round((finalizedCount / rows.length) * 100)
    : 0;

  return {
    actorManager: {
      id: manager.id,
      displayName: manager.displayName,
      employeeCode: manager.employeeCode,
      email: manager.email,
      designation: manager.designation,
      directReportsCount: reports.length
    },
    summary: {
      directReports: reports.length,
      awaitingMe: waitingOnMe.length,
      teamCompletionPct,
      teamAverageScore
    },
    waitingOnMe,
    reports: reportsRoster,
    trendSeries: buildManagerTeamTrendSeries(rows.map((row) => row.summary)),
    seriesOptions: buildEssPerformanceReviewSeriesOptions(rows.map((row) => row.summary))
  };
};

export const getManagerDirectReportPerformanceReviews = async (
  input: {
    tenantId: string;
    employeeId: string;
  },
  ctx: PerformanceSettingsContext
): Promise<ManagerDirectReportPerformanceReviewsPayload> => {
  ensureTenantScope(input.tenantId, ctx);

  const manager = await resolveActorEmployeeForManagerFlow(input.tenantId, ctx);
  const directReports = await performanceSettingsRepository.listAssignableEmployees({
    tenantId: input.tenantId,
    managerEmployeeId: manager.id
  });
  const directReport = directReports.find((employee) => employee.id === input.employeeId);

  if (!directReport) {
    throw new NotFoundError('Employee performance review', input.employeeId);
  }

  const assignedTemplateIds =
    await performanceSettingsRepository.listAssignedPerformanceReviewTemplateIdsForEmployee(
      input.tenantId,
      directReport.id
    );

  await Promise.all(
    Array.from(new Set(assignedTemplateIds.map((item) => item.performanceReviewTemplateId))).map(
      (performanceReviewTemplateId) =>
        performanceSettingsRepository.ensureEmployeePerformanceReviewsForTemplate(
          input.tenantId,
          performanceReviewTemplateId
        )
    )
  );

  const records = await performanceSettingsRepository.listEmployeePerformanceReviewsForEmployees({
    tenantId: input.tenantId,
    employeeIds: [directReport.id]
  });
  const formatted = records.map(formatEmployeeSelfPerformanceReviewSummary);
  const scoredReviews = formatted.filter((review) => review.finalScore !== null);

  return {
    actorManager: {
      id: manager.id,
      displayName: manager.displayName,
      employeeCode: manager.employeeCode,
      email: manager.email,
      designation: manager.designation
    },
    employee: {
      id: directReport.id,
      displayName: directReport.displayName,
      employeeCode: directReport.employeeCode,
      email: directReport.email,
      designation: directReport.designation
    },
    summary: {
      assignedReviews: formatted.length,
      awaitingManager: formatted.filter((review) => review.currentStageRole === 'manager').length,
      finalized: formatted.filter((review) => review.workflowStatus === 'finalized').length,
      averageScore: scoredReviews.length
        ? Number(
            (
              scoredReviews.reduce((sum, review) => sum + (review.finalScore ?? 0), 0) /
              scoredReviews.length
            ).toFixed(2)
          )
        : null
    },
    performanceReviews: formatted
  };
};

export type HrPerformanceDashboardPayload = {
  summary: {
    totalReviews: number;
    employeesReviewed: number;
    finalizedPct: number;
    averageScore: number | null;
    overdueRounds: number;
  };
  bandDistribution: Array<{ label: string; value: number; color: string | null }>;
  waitingOnMe: Array<{
    employeePerformanceReviewId: string;
    performanceReviewTemplateId: string;
    employeeId: string;
    employeeDisplayName: string;
    employeeEmail: string;
    performanceReviewName: string;
    cycleName: string;
    periodStart: string;
    periodEnd: string;
  }>;
  overdue: Array<{
    performanceReviewTemplateId: string;
    performanceReviewName: string;
    cycleName: string;
    periodEnd: string;
    pendingCount: number;
  }>;
  trendSeries: ManagerTeamPerformanceDashboardPayload['trendSeries'];
  seriesOptions: Array<{ value: string; label: string }>;
};

export const getHrPerformanceDashboard = async (
  input: z.input<typeof hrPerformanceDashboardFiltersSchema>,
  ctx: PerformanceSettingsContext
): Promise<HrPerformanceDashboardPayload> => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = hrPerformanceDashboardFiltersSchema.parse(input);

  const [records, bands, periodSettings] = await Promise.all([
    performanceSettingsRepository.listTenantEmployeePerformanceReviews({
      tenantId: parsedInput.tenantId,
      seriesId: parsedInput.seriesId?.trim() || undefined,
      performanceReviewName: parsedInput.performanceReviewName?.trim() || undefined
    }),
    performanceSettingsRepository.listPerformanceReviewScoreBands(parsedInput.tenantId),
    performanceSettingsRepository.getPerformancePeriodSettings(parsedInput.tenantId)
  ]);

  const formatted = records.map(formatEmployeeSelfPerformanceReviewSummary);
  const reviewById = new Map(records.map((record) => [record.id, record] as const));

  const countByBandId = new Map<string, number>();
  for (const review of formatted) {
    if (review.finalScoreBand) {
      countByBandId.set(
        review.finalScoreBand.id,
        (countByBandId.get(review.finalScoreBand.id) ?? 0) + 1
      );
    }
  }
  const bandDistribution = bands.map((band) => ({
    label: band.label,
    value: countByBandId.get(band.id) ?? 0,
    color: band.color
  }));

  const timeZone = toPerformanceReviewTimezone(periodSettings.defaultTimezone);
  const todayKey = formatDateKeyInTimeZone(new Date(), timeZone);
  const overdueByTemplate = new Map<string, HrPerformanceDashboardPayload['overdue'][number]>();
  for (const review of formatted) {
    if (
      review.templateStatus === 'active' &&
      review.workflowStatus !== 'finalized' &&
      review.periodEnd < todayKey
    ) {
      const existing = overdueByTemplate.get(review.performanceReviewTemplateId) ?? {
        performanceReviewTemplateId: review.performanceReviewTemplateId,
        performanceReviewName: review.performanceReviewName,
        cycleName: review.cycleName,
        periodEnd: review.periodEnd,
        pendingCount: 0
      };
      existing.pendingCount += 1;
      overdueByTemplate.set(review.performanceReviewTemplateId, existing);
    }
  }
  const overdue = Array.from(overdueByTemplate.values()).sort((left, right) =>
    left.periodEnd.localeCompare(right.periodEnd)
  );
  const waitingOnMe = formatted
    .filter(
      (review) => review.workflowStatus !== 'finalized' && review.currentStageRole === 'hr'
    )
    .map((review) => {
      const record = reviewById.get(review.id);

      return {
        employeePerformanceReviewId: review.id,
        performanceReviewTemplateId: review.performanceReviewTemplateId,
        employeeId: record?.employeeId ?? '',
        employeeDisplayName: record?.employee.displayName ?? 'Unknown employee',
        employeeEmail: record?.employee.email ?? '',
        performanceReviewName: review.performanceReviewName,
        cycleName: review.cycleName,
        periodStart: review.periodStart,
        periodEnd: review.periodEnd
      };
    });

  const scoredReviews = formatted.filter((review) => review.finalScore !== null);
  const averageScore = scoredReviews.length
    ? Number(
        (
          scoredReviews.reduce((sum, review) => sum + (review.finalScore ?? 0), 0) /
          scoredReviews.length
        ).toFixed(2)
      )
    : null;
  const finalizedCount = formatted.filter(
    (review) => review.workflowStatus === 'finalized'
  ).length;
  const totalReviews = formatted.length;
  const employeesReviewed = new Set(records.map((record) => record.employeeId)).size;

  return {
    summary: {
      totalReviews,
      employeesReviewed,
      finalizedPct: totalReviews ? Math.round((finalizedCount / totalReviews) * 100) : 0,
      averageScore,
      overdueRounds: overdue.length
    },
    bandDistribution,
    waitingOnMe,
    overdue,
    trendSeries: buildManagerTeamTrendSeries(formatted),
    seriesOptions: buildEssPerformanceReviewSeriesOptions(formatted)
  };
};

export const listHrEmployeePerformanceReviews = async (
  input: z.input<typeof hrEmployeePerformanceFiltersSchema>,
  ctx: PerformanceSettingsContext
): Promise<HrEmployeePerformanceListPayload> => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = hrEmployeePerformanceFiltersSchema.parse(input);

  const [records, periodSettings] = await Promise.all([
    performanceSettingsRepository.listTenantEmployeePerformanceReviews({
      tenantId: parsedInput.tenantId
    }),
    performanceSettingsRepository.getPerformancePeriodSettings(parsedInput.tenantId)
  ]);

  const formatted = records.map(formatHrEmployeePerformanceSummary);
  const filtered = filterHrEmployeePerformanceSummaries(formatted, parsedInput);
  const timeZone = toPerformanceReviewTimezone(periodSettings.defaultTimezone);
  const anchorDateKey = formatDateKeyInTimeZone(new Date(), timeZone);

  return {
    summary: buildHrEmployeeTopPerformerSummary(filtered, anchorDateKey),
    filterOptions: buildHrEmployeePerformanceFilterOptions(formatted),
    employees: buildHrEmployeePerformanceRows(filtered)
  };
};

export const getHrEmployeePerformanceReviewDetail = async (
  input: z.input<typeof hrEmployeePerformanceDetailSchema>,
  ctx: PerformanceSettingsContext
): Promise<HrEmployeePerformanceDetailPayload> => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = hrEmployeePerformanceDetailSchema.parse(input);
  const [records, employees] = await Promise.all([
    performanceSettingsRepository.listTenantEmployeePerformanceReviews({
      tenantId: parsedInput.tenantId
    }),
    performanceSettingsRepository.listEmployeesByIds({
      tenantId: parsedInput.tenantId,
      employeeIds: [parsedInput.employeeId]
    })
  ]);

  if (employees.length === 0) {
    throw new NotFoundError('Employee', parsedInput.employeeId);
  }

  const employee = employees[0];
  const formatted = records.map(formatHrEmployeePerformanceSummary);
  const filtered = filterHrEmployeePerformanceSummaries(
    formatted.filter((review) => review.employee.id === parsedInput.employeeId),
    parsedInput
  );
  const scoredReviews = filtered.filter((review) => review.finalScore !== null);

  return {
    employee: {
      id: employee.id,
      displayName: employee.displayName,
      employeeCode: employee.employeeCode,
      email: employee.email,
      designation: employee.designation,
      departmentName: employee.department?.name ?? null,
      reportingManagerName: employee.lineManagerName ?? null
    },
    summary: {
      assignedReviews: filtered.length,
      awaitingEmployee: filtered.filter(
        (review) => review.currentStageRole === PerformanceReviewWorkflowRole.employee
      ).length,
      awaitingManager: filtered.filter(
        (review) => review.currentStageRole === PerformanceReviewWorkflowRole.manager
      ).length,
      awaitingHr: filtered.filter(
        (review) => review.currentStageRole === PerformanceReviewWorkflowRole.hr
      ).length,
      finalized: filtered.filter(
        (review) => review.workflowStatus === PerformanceReviewWorkflowStatus.finalized
      ).length,
      averageScore: scoredReviews.length
        ? Number(
            (
              scoredReviews.reduce((sum, review) => sum + (review.finalScore ?? 0), 0) /
              scoredReviews.length
            ).toFixed(2)
          )
        : null
    },
    performanceReviews: filtered.map((review) => {
      const { employee, ...reviewWithoutEmployee } = review;
      void employee;
      return reviewWithoutEmployee;
    })
  };
};

export const getEssEmployeePerformanceReview = async (
  input: z.input<typeof employeeSelfPerformanceReviewDetailSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = employeeSelfPerformanceReviewDetailSchema.parse(input);
  const actorEmployee = await resolveActorEmployeeForEss(parsedInput.tenantId, ctx);
  const review = await performanceSettingsRepository.findEmployeePerformanceReviewByIdForEmployee(
    parsedInput.tenantId,
    actorEmployee.id,
    parsedInput.employeePerformanceReviewId
  );

  if (!review) {
    throw new NotFoundError('Employee performance review', parsedInput.employeePerformanceReviewId);
  }

  logAuditEvent('Employee self performance review opened', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeePerformanceReviewId: review.id,
    employeeId: review.employeeId
  });

  return formatEmployeePerformanceReviewDetail({
    review,
    currentActor: 'employee'
  });
};

export const saveEssEmployeePerformanceReview = async (
  input: z.input<typeof employeeSelfPerformanceReviewSaveSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = employeeSelfPerformanceReviewSaveSchema.parse(input);
  const actorEmployee = await resolveActorEmployeeForEss(parsedInput.tenantId, ctx);
  const review = await performanceSettingsRepository.findEmployeePerformanceReviewByIdForEmployee(
    parsedInput.tenantId,
    actorEmployee.id,
    parsedInput.employeePerformanceReviewId
  );

  if (!review) {
    throw new NotFoundError('Employee performance review', parsedInput.employeePerformanceReviewId);
  }

  assertActorCanEditCurrentWorkflowStage({
    review,
    actor: PerformanceReviewWorkflowRole.employee
  });

  const columnsById = new Map(
    review.performanceReviewTemplate.performanceReviewDefinition.columns.map((column) => [
      column.id,
      column
    ] as const)
  );
  const employeeRowsByOrder = new Map(
    review.rows.map((row) => [row.rowOrder, row] as const)
  );

  const persistedCells = await Promise.all(
    parsedInput.cells.map(async (cell) => {
      const column = columnsById.get(cell.performanceReviewColumnId);

      if (!column) {
        throw new ValidationError('Performance review column is not part of this Performance Review');
      }

      const employeeRow = employeeRowsByOrder.get(cell.rowOrder);

      if (!employeeRow) {
        throw new ValidationError('Performance Review row is not available');
      }

      const normalizedValue = await normalizeEmployeeReviewCellValue({
        tenantId: parsedInput.tenantId,
        column,
        rawValue: cell.value,
        actor: PerformanceReviewWorkflowRole.employee,
        review
      });

      return {
        employeePerformanceReviewRowId: employeeRow.id,
        performanceReviewDefinitionColumnId: column.id,
        ...normalizedValue
      };
    })
  );
  const computedValues = deriveComputedPerformanceReviewValues(review, persistedCells);
  const computedPersistedCells = review.rows.flatMap((row) =>
    review.performanceReviewTemplate.performanceReviewDefinition.columns
      .filter(
        (column) =>
          column.columnType === PerformanceReviewColumnType.computed &&
          column.dataType === PerformanceReviewColumnDataType.computed &&
          (column.computedScope === PerformanceReviewComputedScope.per_row ||
            column.computedScope === PerformanceReviewComputedScope.down_rows)
      )
      .map((column) => ({
        employeePerformanceReviewRowId: row.id,
        performanceReviewDefinitionColumnId: column.id,
        valueText: null,
        valueNumber:
          computedValues.get(getPersistedCellMapKey(row.rowOrder, column.id)) ?? null,
        valueDate: null,
        attachmentId: null
      }))
  );
  const finalScoreSnapshot = await deriveEmployeePerformanceReviewFinalScore({
    review,
    overrideCells: [...persistedCells, ...computedPersistedCells]
  });
  const completionSnapshot = deriveStoredPerformanceReviewCompletion({
    review,
    overrideCells: [...persistedCells, ...computedPersistedCells]
  });

  let savedReview;

  try {
    savedReview = await performanceSettingsRepository.saveEmployeePerformanceReviewCells({
      tenantId: parsedInput.tenantId,
      employeePerformanceReviewId: review.id,
      expectedUpdatedAt: parseVersionToken(parsedInput.versionToken),
      employeeCompletion: completionSnapshot.employeeCompletion,
      managerCompletion: completionSnapshot.managerCompletion,
      hrCompletion: completionSnapshot.hrCompletion,
      cells: [...persistedCells, ...computedPersistedCells],
      finalScore: finalScoreSnapshot.finalScore,
      finalScoreBandId: finalScoreSnapshot.finalScoreBandId,
      finalScoreComputedAt: finalScoreSnapshot.finalScoreComputedAt
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT') {
      throw new ConflictError(
        'This Performance Review changed since you opened it. Reload and save again.'
      );
    }

    throw error;
  }

  logAuditEvent('Employee self performance review saved', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeePerformanceReviewId: review.id,
    employeeId: review.employeeId,
    updatedCellCount: persistedCells.length
  });

  return formatEmployeePerformanceReviewDetail({
    review: savedReview,
    currentActor: 'employee'
  });
};

export const saveEmployeePerformanceReview = async (
  input: z.input<typeof ownerPerformanceReviewSaveSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = ownerPerformanceReviewSaveSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateViewAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    await assertManagerCanViewTemplate({
      tenantId: parsedInput.tenantId,
      performanceReviewTemplateId: template.id,
      ctx
    });
  }

  await performanceSettingsRepository.ensureEmployeePerformanceReviewsForTemplate(
    parsedInput.tenantId,
    template.id
  );

  const review = await performanceSettingsRepository.findEmployeePerformanceReviewById(
    parsedInput.tenantId,
    parsedInput.employeePerformanceReviewId
  );

  if (!review || review.performanceReviewTemplateId !== template.id) {
    throw new NotFoundError(
      'Employee performance review',
      parsedInput.employeePerformanceReviewId
    );
  }

  const actor =
    parsedInput.ownerPath === 'hr'
      ? PerformanceReviewWorkflowRole.hr
      : PerformanceReviewWorkflowRole.manager;
  assertActorCanEditCurrentWorkflowStage({
    review,
    actor
  });
  const columnsById = new Map(
    review.performanceReviewTemplate.performanceReviewDefinition.columns.map((column) => [
      column.id,
      column
    ] as const)
  );
  const employeeRowsByOrder = new Map(review.rows.map((row) => [row.rowOrder, row] as const));

  const persistedCells = await Promise.all(
    parsedInput.cells.map(async (cell) => {
      const column = columnsById.get(cell.performanceReviewColumnId);

      if (!column) {
        throw new ValidationError('Performance review column is not part of this Performance Review');
      }

      const employeeRow = employeeRowsByOrder.get(cell.rowOrder);

      if (!employeeRow) {
        throw new ValidationError('Performance Review row is not available');
      }

      const normalizedValue = await normalizeEmployeeReviewCellValue({
        tenantId: parsedInput.tenantId,
        column,
        rawValue: cell.value,
        actor,
        review
      });

      return {
        employeePerformanceReviewRowId: employeeRow.id,
        performanceReviewDefinitionColumnId: column.id,
        ...normalizedValue
      };
    })
  );
  const computedValues = deriveComputedPerformanceReviewValues(review, persistedCells);
  const computedPersistedCells = review.rows.flatMap((row) =>
    review.performanceReviewTemplate.performanceReviewDefinition.columns
      .filter(
        (column) =>
          column.columnType === PerformanceReviewColumnType.computed &&
          column.dataType === PerformanceReviewColumnDataType.computed &&
          (column.computedScope === PerformanceReviewComputedScope.per_row ||
            column.computedScope === PerformanceReviewComputedScope.down_rows)
      )
      .map((column) => ({
        employeePerformanceReviewRowId: row.id,
        performanceReviewDefinitionColumnId: column.id,
        valueText: null,
        valueNumber:
          computedValues.get(getPersistedCellMapKey(row.rowOrder, column.id)) ?? null,
        valueDate: null,
        attachmentId: null
      }))
  );
  const finalScoreSnapshot = await deriveEmployeePerformanceReviewFinalScore({
    review,
    overrideCells: [...persistedCells, ...computedPersistedCells]
  });
  const completionSnapshot = deriveStoredPerformanceReviewCompletion({
    review,
    overrideCells: [...persistedCells, ...computedPersistedCells]
  });

  let savedReview;

  try {
    savedReview = await performanceSettingsRepository.saveEmployeePerformanceReviewCells({
      tenantId: parsedInput.tenantId,
      employeePerformanceReviewId: review.id,
      expectedUpdatedAt: parseVersionToken(parsedInput.versionToken),
      employeeCompletion: completionSnapshot.employeeCompletion,
      managerCompletion: completionSnapshot.managerCompletion,
      hrCompletion: completionSnapshot.hrCompletion,
      cells: [...persistedCells, ...computedPersistedCells],
      finalScore: finalScoreSnapshot.finalScore,
      finalScoreBandId: finalScoreSnapshot.finalScoreBandId,
      finalScoreComputedAt: finalScoreSnapshot.finalScoreComputedAt
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT') {
      throw new ConflictError(
        'This Performance Review changed since you opened it. Reload and save again.'
      );
    }

    throw error;
  }

  logAuditEvent('Employee performance review saved by owner', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ownerPath: parsedInput.ownerPath,
    performanceReviewTemplateId: template.id,
    employeePerformanceReviewId: review.id,
    employeeId: review.employeeId,
    updatedCellCount: persistedCells.length
  });

  return formatEmployeePerformanceReviewDetail({
    review: savedReview,
    currentActor: actor
  });
};

const submitResolvedEmployeePerformanceReview = async (input: {
  tenantId: string;
  review: EmployeePerformanceReviewDetailRecord;
  actor: PerformanceReviewWorkflowRole;
  actorUserId: string;
  actorMembershipId: string | null;
  ownerPath?: 'hr' | 'manager';
  versionToken: string;
}) => {
  assertActorCanEditCurrentWorkflowStage({
    review: input.review,
    actor: input.actor
  });

  if (
    getWorkflowCompletionForRole(input.review, input.actor) !==
    PerformanceReviewRoleCompletionStatus.complete
  ) {
    throw new ValidationError('Complete your Performance Review inputs before submitting');
  }

  const currentStage = getCurrentWorkflowStage(input.review);

  if (!currentStage) {
    throw new ValidationError('No active workflow stage is available for submit');
  }

  const nextStage =
    input.review.stages.find((stage) => stage.sequence > currentStage.sequence) ?? null;
  const finalScoreSnapshot =
    nextStage === null
      ? await deriveEmployeePerformanceReviewFinalScore({
          review: input.review
        })
      : null;

  if (
    nextStage === null &&
    input.review.performanceReviewTemplate.performanceReviewDefinition.finalScoreEnabled &&
    finalScoreSnapshot?.finalScore === null
  ) {
    throw new ValidationError(
      'This Performance Review cannot be finalized until a final score can be computed from the configured scoring setup'
    );
  }

  let savedReview;

  try {
    savedReview = await performanceSettingsRepository.submitEmployeePerformanceReviewStage({
      tenantId: input.tenantId,
      employeePerformanceReviewId: input.review.id,
      expectedUpdatedAt: parseVersionToken(input.versionToken),
      submittedStageRole: currentStage.role,
      submittedByMembershipId: input.actorMembershipId,
      nextWorkflowStatus: nextStage
        ? PerformanceReviewWorkflowStatus.in_progress
        : PerformanceReviewWorkflowStatus.finalized,
      nextStageRole: nextStage?.role ?? null,
      finalScore: finalScoreSnapshot?.finalScore,
      finalScoreBandId: finalScoreSnapshot?.finalScoreBandId,
      finalScoreComputedAt: finalScoreSnapshot?.finalScoreComputedAt
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT') {
      throw new ConflictError(
        'This Performance Review changed since you opened it. Reload and submit again.'
      );
    }

    throw error;
  }

  logAuditEvent('Performance review submitted', {
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    ownerPath: input.ownerPath ?? 'employee',
    employeePerformanceReviewId: input.review.id,
    employeeId: input.review.employeeId,
    fromStageRole: currentStage.role,
    toStageRole: nextStage?.role ?? null,
    workflowStatus: nextStage ? 'in_progress' : 'finalized'
  });

  return formatEmployeePerformanceReviewDetail({
    review: savedReview,
    currentActor: input.actor
  });
};

const sendBackResolvedEmployeePerformanceReview = async (input: {
  tenantId: string;
  review: EmployeePerformanceReviewDetailRecord;
  actor: PerformanceReviewWorkflowRole;
  actorUserId: string;
  actorMembershipId: string | null;
  targetRole: PerformanceReviewWorkflowRole;
  ownerPath?: 'hr' | 'manager';
  versionToken: string;
}) => {
  const targetStage = input.review.stages.find((stage) => stage.role === input.targetRole);

  if (!targetStage) {
    throw new ValidationError('The selected role does not participate in this Performance Review');
  }

  const currentStage = getCurrentWorkflowStage(input.review);
  const previousStage = getPreviousParticipatingWorkflowStage(input.review);
  const canSendToAnyEarlierRole =
    (input.actor === PerformanceReviewWorkflowRole.hr &&
      input.review.performanceReviewTemplate.performanceReviewDefinition.ownedBy ===
        PerformanceReviewOwner.hr) ||
    (input.actor === PerformanceReviewWorkflowRole.manager &&
      input.review.performanceReviewTemplate.performanceReviewDefinition.ownedBy ===
        PerformanceReviewOwner.manager);

  if (input.review.workflowStatus !== PerformanceReviewWorkflowStatus.finalized) {
    if (input.review.currentStageRole !== input.actor) {
      throw new ForbiddenError('Only the current workflow actor can send this review back');
    }

    if (!currentStage || targetStage.sequence >= currentStage.sequence) {
      throw new ValidationError('Send-back target must be an earlier workflow role');
    }

    if (!canSendToAnyEarlierRole && previousStage?.role !== input.targetRole) {
      throw new ForbiddenError('You can send back only to the immediately previous role');
    }
  } else {
    if (!canSendToAnyEarlierRole) {
      throw new ForbiddenError('Only the owning HR or manager can reopen a finalized review');
    }
  }

  let savedReview;

  try {
    savedReview = await performanceSettingsRepository.sendBackEmployeePerformanceReviewStage({
      tenantId: input.tenantId,
      employeePerformanceReviewId: input.review.id,
      expectedUpdatedAt: parseVersionToken(input.versionToken),
      targetRole: input.targetRole,
      resetFromSequence: targetStage.sequence
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT') {
      throw new ConflictError(
        'This Performance Review changed since you opened it. Reload and send back again.'
      );
    }

    throw error;
  }

  logAuditEvent('Performance review sent back', {
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    ownerPath: input.ownerPath ?? 'employee',
    employeePerformanceReviewId: input.review.id,
    employeeId: input.review.employeeId,
    fromStageRole: input.review.currentStageRole,
    toStageRole: input.targetRole
  });

  return formatEmployeePerformanceReviewDetail({
    review: savedReview,
    currentActor: input.actor
  });
};

export const submitEssEmployeePerformanceReview = async (
  input: z.input<typeof employeeSelfPerformanceReviewSubmitSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = employeeSelfPerformanceReviewSubmitSchema.parse(input);
  const actorEmployee = await resolveActorEmployeeForEss(parsedInput.tenantId, ctx);
  const review = await performanceSettingsRepository.findEmployeePerformanceReviewByIdForEmployee(
    parsedInput.tenantId,
    actorEmployee.id,
    parsedInput.employeePerformanceReviewId
  );

  if (!review) {
    throw new NotFoundError('Employee performance review', parsedInput.employeePerformanceReviewId);
  }

  return submitResolvedEmployeePerformanceReview({
    tenantId: parsedInput.tenantId,
    review,
    actor: PerformanceReviewWorkflowRole.employee,
    actorUserId: ctx.userId,
    actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
    versionToken: parsedInput.versionToken
  });
};

export const submitEmployeePerformanceReview = async (
  input: z.input<typeof ownerPerformanceReviewSubmitSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = ownerPerformanceReviewSubmitSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateViewAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    await assertManagerCanViewTemplate({
      tenantId: parsedInput.tenantId,
      performanceReviewTemplateId: template.id,
      ctx
    });
  }

  const hydratedReview = await performanceSettingsRepository.findEmployeePerformanceReviewById(
    parsedInput.tenantId,
    parsedInput.employeePerformanceReviewId
  );

  if (!hydratedReview || hydratedReview.performanceReviewTemplateId !== template.id) {
    throw new NotFoundError('Employee performance review', parsedInput.employeePerformanceReviewId);
  }

  return submitResolvedEmployeePerformanceReview({
    tenantId: parsedInput.tenantId,
    review: hydratedReview,
    actor:
      parsedInput.ownerPath === 'hr'
        ? PerformanceReviewWorkflowRole.hr
        : PerformanceReviewWorkflowRole.manager,
    actorUserId: ctx.userId,
    actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
    ownerPath: parsedInput.ownerPath,
    versionToken: parsedInput.versionToken
  });
};

export const sendBackEssEmployeePerformanceReview = async (
  input: z.input<typeof employeeSelfPerformanceReviewSendBackSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = employeeSelfPerformanceReviewSendBackSchema.parse(input);
  const actorEmployee = await resolveActorEmployeeForEss(parsedInput.tenantId, ctx);
  const review = await performanceSettingsRepository.findEmployeePerformanceReviewByIdForEmployee(
    parsedInput.tenantId,
    actorEmployee.id,
    parsedInput.employeePerformanceReviewId
  );

  if (!review) {
    throw new NotFoundError('Employee performance review', parsedInput.employeePerformanceReviewId);
  }

  return sendBackResolvedEmployeePerformanceReview({
    tenantId: parsedInput.tenantId,
    review,
    actor: PerformanceReviewWorkflowRole.employee,
    actorUserId: ctx.userId,
    actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
    targetRole: parsedInput.targetRole,
    versionToken: parsedInput.versionToken
  });
};

export const sendBackEmployeePerformanceReview = async (
  input: z.input<typeof ownerPerformanceReviewSendBackSchema>,
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = ownerPerformanceReviewSendBackSchema.parse(input);
  const template = await resolvePerformanceReviewTemplate(
    parsedInput.performanceReviewTemplateId,
    parsedInput.tenantId
  );

  assertTemplateViewAccess({
    ownerPath: parsedInput.ownerPath,
    performanceReviewOwnedBy: template.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (parsedInput.ownerPath === 'manager') {
    await assertManagerCanViewTemplate({
      tenantId: parsedInput.tenantId,
      performanceReviewTemplateId: template.id,
      ctx
    });
  }

  const review = await performanceSettingsRepository.findEmployeePerformanceReviewById(
    parsedInput.tenantId,
    parsedInput.employeePerformanceReviewId
  );

  if (!review || review.performanceReviewTemplateId !== template.id) {
    throw new NotFoundError('Employee performance review', parsedInput.employeePerformanceReviewId);
  }

  return sendBackResolvedEmployeePerformanceReview({
    tenantId: parsedInput.tenantId,
    review,
    actor:
      parsedInput.ownerPath === 'hr'
        ? PerformanceReviewWorkflowRole.hr
        : PerformanceReviewWorkflowRole.manager,
    actorUserId: ctx.userId,
    actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
    targetRole: parsedInput.targetRole,
    ownerPath: parsedInput.ownerPath,
    versionToken: parsedInput.versionToken
  });
};

export const deletePerformanceReviewTemplate = async (
  input: {
    tenantId: string;
    ownerPath: z.infer<typeof performanceReviewTemplateOwnerPathSchema>;
    performanceReviewTemplateId: string;
  },
  ctx: PerformanceSettingsContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const existingTemplate = await resolvePerformanceReviewTemplate(
    input.performanceReviewTemplateId,
    input.tenantId
  );

  assertTemplateOwnerAccess({
    ownerPath: input.ownerPath,
    performanceReviewOwnedBy: existingTemplate.performanceReviewDefinition.ownedBy,
    ctx
  });
  if (input.ownerPath === 'manager') {
    assertManagerCanManageTemplate({
      tenantId: input.tenantId,
      template: existingTemplate,
      ctx
    });
  }
  assertTemplateCanDelete(existingTemplate);

  await performanceSettingsRepository.deletePerformanceReviewTemplate(existingTemplate.id);

  logAuditEvent('Performance review template deleted', {
    actorUserId: ctx.userId,
    tenantId: input.tenantId,
    ownerPath: input.ownerPath,
    performanceReviewDefinitionId: existingTemplate.performanceReviewDefinitionId,
    performanceReviewTemplateId: existingTemplate.id
  });
};

export const performanceSettingsUtils = {
  buildPreparedTemplateRows,
  buildEssPerformanceReviewDashboardSummary,
  buildEssPerformanceReviewSeriesOptions,
  buildEssPerformanceReviewTrendSeries,
  buildHrEmployeePerformanceRows,
  buildHrEmployeeTopPerformerSummary,
  filterHrEmployeePerformanceSummaries,
  assertTemplateReadyForAssignment,
  assertTemplateOwnerAccess,
  assertTemplateViewAccess,
  assertTemplateCanDelete,
  assertTemplateStatusTransition,
  assertColumnCombination,
  deriveCycleNameForPeriod,
  derivePeriodBounds,
  deriveStrictNextPeriodBounds,
  derivePerformanceReviewCompletionFlags,
  isPerformanceReviewTemplateDueForLifecycle,
  isScorableDataType,
  isNumericComputedSourceDataType,
  isEditablePrepareColumn,
  formatEmployeePerformanceReviewDetail,
  computeWeightedPerformanceReviewFinalScore,
  resolveFinalScoreSourceValues,
  normalizePrepareCellValue,
  performanceReviewColumnSchema,
  performanceReviewDefinitionSchema,
  performanceReviewPeriodSettingsSchema,
  performanceReviewRecordFiltersSchema,
  performanceReviewCloneForwardSchema,
  performanceReviewTemplatePrepareSaveSchema,
  performanceReviewTemplateFiltersSchema,
  performanceReviewTemplateSchema,
  resolvePerformanceReviewLifecycleAction,
  supportedComputedOperations: SUPPORTED_COMPUTED_OPERATIONS
};

