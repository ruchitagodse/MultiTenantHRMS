import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const DEFAULT_GENERATION_TEMPLATE = '{categoryCode}/{counter}';
const DEFAULT_COUNTER_PADDING = 4;
const MAX_GENERATION_ATTEMPTS = 20;

const assetCategoryIdSchema = z.string().min(1);

const createAssetCategorySchema = z.object({
  tenantId: z.string().min(1),
  categoryName: z.string().trim().min(2).max(120),
  categoryCode: z.string().trim().min(2).max(32),
  generationTemplate: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .optional()
    .default(DEFAULT_GENERATION_TEMPLATE),
  counterNextValue: z.coerce.number().int().min(1).default(1),
  counterPadding: z.coerce.number().int().min(1).max(8).default(DEFAULT_COUNTER_PADDING),
  description: z.string().trim().max(400).optional().nullable()
});

const updateAssetCategorySchema = z.object({
  tenantId: z.string().min(1),
  categoryId: z.string().min(1),
  categoryName: z.string().trim().min(2).max(120).optional(),
  categoryCode: z.string().trim().min(2).max(32).optional(),
  generationTemplate: z.string().trim().min(3).max(200).optional(),
  counterNextValue: z.coerce.number().int().min(1).optional(),
  counterPadding: z.coerce.number().int().min(1).max(8).optional(),
  description: z.string().trim().max(400).optional().nullable(),
  isActive: z.boolean().optional()
});

type AssetCategoryContext = TenantScopedSession;

const ensureTenantAdmin = (tenantId: string, session: AssetCategoryContext) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for asset category management');
  }

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Asset category');
  }
};

const normalizeCategoryName = (value: string) => value.trim().replace(/\s+/g, ' ');
const normalizeCategoryCode = (value: string) =>
  value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
const normalizeTemplate = (value: string) => value.trim();

const assertGenerationTemplate = (template: string) => {
  const normalized = normalizeTemplate(template);
  if (!normalized.includes('{categoryCode}') || !normalized.includes('{counter}')) {
    throw new ValidationError('Generation template must include {categoryCode} and {counter}');
  }
};

const applyGenerationTemplate = (
  template: string,
  categoryCode: string,
  counter: number,
  padding: number
) => {
  assertGenerationTemplate(template);
  const paddedCounter = String(counter).padStart(padding, '0');
  return normalizeTemplate(template)
    .replaceAll('{categoryCode}', categoryCode)
    .replaceAll('{counter}', paddedCounter);
};

const formatAssetCategory = (category: {
  id: string;
  tenantId: string;
  categoryName: string;
  categoryCode: string;
  generationTemplate: string;
  counterNextValue: number;
  counterPadding: number;
  description: string | null;
  isActive: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: category.id,
  tenantId: category.tenantId,
  categoryName: category.categoryName,
  categoryCode: category.categoryCode,
  generationTemplate: category.generationTemplate,
  counterNextValue: category.counterNextValue,
  counterPadding: category.counterPadding,
  description: category.description,
  isActive: category.isActive,
  archivedAt: category.archivedAt?.toISOString() ?? null,
  createdAt: category.createdAt.toISOString(),
  updatedAt: category.updatedAt.toISOString(),
  nextGeneratedAssetCode: applyGenerationTemplate(
    category.generationTemplate,
    category.categoryCode,
    category.counterNextValue,
    category.counterPadding
  )
});

const findDuplicateCategory = async (
  tenantId: string,
  categoryName: string,
  categoryCode: string,
  excludeCategoryId?: string
) =>
  prisma.assetCategory.findFirst({
    where: {
      tenantId,
      ...(excludeCategoryId ? { id: { not: excludeCategoryId } } : {}),
      OR: [
        { categoryName: { equals: categoryName, mode: 'insensitive' } },
        { categoryCode: { equals: categoryCode, mode: 'insensitive' } }
      ]
    },
    select: {
      id: true,
      categoryName: true,
      categoryCode: true
    }
  });

const assertUniqueGeneratedIdentifier = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  generatedAssetCode: string
) => {
  const duplicate = await tx.asset.findFirst({
    where: {
      tenantId,
      OR: [
        { assetCode: { equals: generatedAssetCode, mode: 'insensitive' } },
        { assetTag: { equals: generatedAssetCode, mode: 'insensitive' } }
      ]
    },
    select: { id: true }
  });

  return !duplicate;
};

export const listAssetCategories = async (
  tenantId: string,
  session: AssetCategoryContext,
  options?: { includeArchived?: boolean; search?: string }
) => {
  ensureTenantAdmin(tenantId, session);

  const search = options?.search?.trim();

  const categories = await prisma.assetCategory.findMany({
    where: {
      tenantId,
      ...(search
        ? {
            OR: [
              { categoryName: { contains: search, mode: 'insensitive' } },
              { categoryCode: { contains: search, mode: 'insensitive' } }
            ]
          }
        : {}),
      ...(options?.includeArchived
        ? {}
        : {
            isActive: true,
            archivedAt: null
          })
    },
    orderBy: [{ isActive: 'desc' }, { categoryName: 'asc' }]
  });

  return categories.map(formatAssetCategory);
};

export const getAssetCategoryById = async (
  categoryId: string,
  tenantId: string,
  session: AssetCategoryContext
) => {
  ensureTenantAdmin(tenantId, session);

  const category = await prisma.assetCategory.findFirst({
    where: {
      id: categoryId,
      tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Asset category', categoryId);
  }

  return formatAssetCategory(category);
};

export const createAssetCategory = async (
  input: z.input<typeof createAssetCategorySchema>,
  session: AssetCategoryContext
) => {
  const parsed = createAssetCategorySchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const categoryName = normalizeCategoryName(parsed.categoryName);
  const categoryCode = normalizeCategoryCode(parsed.categoryCode);
  const generationTemplate = normalizeTemplate(parsed.generationTemplate);
  const counterNextValue = parsed.counterNextValue;
  const counterPadding = parsed.counterPadding;

  if (!categoryCode) {
    throw new ValidationError('Asset category code cannot be empty');
  }

  assertGenerationTemplate(generationTemplate);

  const duplicate = await findDuplicateCategory(parsed.tenantId, categoryName, categoryCode);
  if (duplicate) {
    if (duplicate.categoryName.toLowerCase() === categoryName.toLowerCase()) {
      throw new ConflictError('Asset category name already exists for this tenant');
    }
    throw new ConflictError('Asset category code already exists for this tenant');
  }

  const category = await prisma.assetCategory.create({
    data: {
      tenantId: parsed.tenantId,
      categoryName,
      categoryCode,
      generationTemplate,
      counterNextValue,
      counterPadding,
      description: parsed.description ?? null
    }
  });

  logger.info({
    service: 'asset-categories',
    auditEvent: true,
    message: 'Asset category created',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetCategoryId: category.id
  });

  return formatAssetCategory(category);
};

export const updateAssetCategory = async (
  input: z.input<typeof updateAssetCategorySchema>,
  session: AssetCategoryContext
) => {
  const parsed = updateAssetCategorySchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const category = await prisma.assetCategory.findFirst({
    where: {
      id: parsed.categoryId,
      tenantId: parsed.tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Asset category', parsed.categoryId);
  }

  if (category.archivedAt) {
    throw new ValidationError('Archived asset categories are read-only; restore before editing');
  }

  const nextCategoryName =
    parsed.categoryName === undefined
      ? category.categoryName
      : normalizeCategoryName(parsed.categoryName);
  const nextCategoryCode =
    parsed.categoryCode === undefined
      ? category.categoryCode
      : normalizeCategoryCode(parsed.categoryCode);
  const nextGenerationTemplate =
    parsed.generationTemplate === undefined
      ? category.generationTemplate
      : normalizeTemplate(parsed.generationTemplate);
  const nextCounterNextValue =
    parsed.counterNextValue === undefined ? category.counterNextValue : parsed.counterNextValue;
  const nextCounterPadding =
    parsed.counterPadding === undefined ? category.counterPadding : parsed.counterPadding;
  const nextDescription =
    parsed.description === undefined ? category.description : parsed.description;
  const nextIsActive = parsed.isActive === undefined ? category.isActive : parsed.isActive;

  assertGenerationTemplate(nextGenerationTemplate);

  if (!nextCategoryCode) {
    throw new ValidationError('Asset category code cannot be empty');
  }

  const duplicate = await findDuplicateCategory(
    parsed.tenantId,
    nextCategoryName,
    nextCategoryCode,
    category.id
  );

  if (duplicate) {
    if (duplicate.categoryName.toLowerCase() === nextCategoryName.toLowerCase()) {
      throw new ConflictError('Asset category name already exists for this tenant');
    }
    throw new ConflictError('Asset category code already exists for this tenant');
  }

  const updated = await prisma.assetCategory.update({
    where: { id: category.id },
    data: {
      categoryName: nextCategoryName,
      categoryCode: nextCategoryCode,
      generationTemplate: nextGenerationTemplate,
      counterNextValue: nextCounterNextValue,
      counterPadding: nextCounterPadding,
      description: nextDescription,
      isActive: nextIsActive
    }
  });

  logger.info({
    service: 'asset-categories',
    auditEvent: true,
    message: 'Asset category updated',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetCategoryId: category.id
  });

  return formatAssetCategory(updated);
};

export const archiveAssetCategory = async (
  categoryId: string,
  tenantId: string,
  session: AssetCategoryContext
) => {
  ensureTenantAdmin(tenantId, session);

  const category = await prisma.assetCategory.findFirst({
    where: {
      id: categoryId,
      tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Asset category', categoryId);
  }

  if (!category.isActive || category.archivedAt) {
    throw new ValidationError('Asset category is already archived');
  }

  const archived = await prisma.assetCategory.update({
    where: { id: category.id },
    data: {
      isActive: false,
      archivedAt: new Date()
    }
  });

  logger.info({
    service: 'asset-categories',
    auditEvent: true,
    message: 'Asset category archived',
    tenantId,
    actorUserId: session.userId,
    assetCategoryId: categoryId
  });

  return formatAssetCategory(archived);
};

export const restoreAssetCategory = async (
  categoryId: string,
  tenantId: string,
  session: AssetCategoryContext
) => {
  ensureTenantAdmin(tenantId, session);

  const category = await prisma.assetCategory.findFirst({
    where: {
      id: categoryId,
      tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Asset category', categoryId);
  }

  if (category.isActive && !category.archivedAt) {
    throw new ValidationError('Asset category is already active');
  }

  const restored = await prisma.assetCategory.update({
    where: { id: category.id },
    data: {
      isActive: true,
      archivedAt: null
    }
  });

  logger.info({
    service: 'asset-categories',
    auditEvent: true,
    message: 'Asset category restored',
    tenantId,
    actorUserId: session.userId,
    assetCategoryId: categoryId
  });

  return formatAssetCategory(restored);
};

export const reserveNextAssetCategoryIdentifier = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  categoryId: string
) => {
  const category = await tx.assetCategory.findFirst({
    where: {
      id: categoryId,
      tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Asset category', categoryId);
  }

  if (!category.isActive || category.archivedAt) {
    throw new ConflictError('Archived asset category cannot be used for new assets');
  }

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const bumpedCategory = await tx.assetCategory.update({
      where: { id: category.id },
      data: {
        counterNextValue: {
          increment: 1
        }
      }
    });

    const allocatedCounter = bumpedCategory.counterNextValue - 1;
    const generatedAssetCode = applyGenerationTemplate(
      bumpedCategory.generationTemplate,
      bumpedCategory.categoryCode,
      allocatedCounter,
      bumpedCategory.counterPadding
    );

    const isUnique = await assertUniqueGeneratedIdentifier(tx, tenantId, generatedAssetCode);
    if (isUnique) {
      return {
        assetCategoryId: bumpedCategory.id,
        assetCategoryName: bumpedCategory.categoryName,
        assetCategoryCode: bumpedCategory.categoryCode,
        generationTemplate: bumpedCategory.generationTemplate,
        allocatedCounter,
        generatedAssetCode
      };
    }
  }

  throw new ConflictError('Unable to generate a unique asset identifier for this category');
};

export const previewGeneratedAssetCategoryIdentifier = (
  category: {
    categoryCode: string;
    generationTemplate: string;
    counterNextValue: number;
    counterPadding: number;
  }
) =>
  applyGenerationTemplate(
    category.generationTemplate,
    category.categoryCode,
    category.counterNextValue,
    category.counterPadding
  );

export const previewGeneratedAssetIdentifier = async (
  categoryId: string,
  tenantId: string,
  session: AssetCategoryContext
) => {
  ensureTenantAdmin(tenantId, session);

  const category = await prisma.assetCategory.findFirst({
    where: { id: categoryId, tenantId }
  });

  if (!category) {
    throw new NotFoundError('Asset category', categoryId);
  }

  if (!category.isActive || category.archivedAt) {
    throw new ConflictError('Archived asset category cannot generate new identifiers');
  }

  return {
    categoryId: category.id,
    categoryCode: category.categoryCode,
    previewAssetIdentifier: previewGeneratedAssetCategoryIdentifier(category)
  };
};

export const assetCategoryUtils = {
  assetCategoryIdSchema,
  createAssetCategorySchema,
  updateAssetCategorySchema,
  normalizeCategoryName,
  normalizeCategoryCode,
  normalizeTemplate,
  assertGenerationTemplate,
  applyGenerationTemplate,
  previewGeneratedAssetCategoryIdentifier
};
