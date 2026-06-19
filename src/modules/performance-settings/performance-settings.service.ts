import {
  PerformanceReviewColumnDataType,
  PerformanceReviewColumnFilledBy,
  PerformanceReviewColumnType,
  PerformanceReviewComputedScope,
  PerformanceReviewOwner
} from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  performanceSettingsRepository,
  type PerformanceReviewColumnRecord,
  type PerformanceReviewDefinitionRecord
} from '@/modules/performance-settings/performance-settings.repository';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type PerformanceSettingsContext = TenantScopedSession | PlatformAdminSession;

const SUPPORTED_COMPUTED_OPERATIONS = ['sum', 'average', 'min', 'max', 'multiply'] as const;

const performanceReviewDefinitionSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Performance review name must be at least 2 characters')
    .max(120, 'Performance review name must be 120 characters or fewer'),
  ownedBy: z.nativeEnum(PerformanceReviewOwner)
});

const updatePerformanceReviewDefinitionSchema = performanceReviewDefinitionSchema
  .partial()
  .extend({
    performanceReviewDefinitionId: z.string().min(1),
    tenantId: z.string().min(1)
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
  computedScope: z.nativeEnum(PerformanceReviewComputedScope).optional().nullable()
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
  createdAt: definition.createdAt.toISOString(),
  updatedAt: definition.updatedAt.toISOString()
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

    return {
      ratingMin: null,
      ratingMax: null,
      computedOperation,
      computedSourceColumnIds,
      computedScope: input.computedScope ?? PerformanceReviewComputedScope.per_row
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

  const definition = await performanceSettingsRepository.createPerformanceReviewDefinition({
    tenantId: parsedInput.tenantId,
    name: parsedInput.name,
    ownedBy: parsedInput.ownedBy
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
      ownedBy: nextOwnedBy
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
    sourceColumnIds: normalizedColumn.computedSourceColumnIds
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
    sourceColumnIds: normalizedColumn.computedSourceColumnIds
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

export const performanceSettingsUtils = {
  assertColumnCombination,
  isScorableDataType,
  isNumericComputedSourceDataType,
  performanceReviewColumnSchema,
  performanceReviewDefinitionSchema,
  supportedComputedOperations: SUPPORTED_COMPUTED_OPERATIONS
};
