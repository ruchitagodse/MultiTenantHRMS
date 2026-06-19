import { Prisma, InventoryTransactionType } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const inventoryTransactionTypeValues = [
  'opening_balance',
  'stock_in',
  'stock_out',
  'adjustment_in',
  'adjustment_out',
  'damaged',
  'returned'
] as const;

const listInventoryFiltersSchema = z.object({
  includeArchived: z.boolean().optional(),
  lowStockOnly: z.boolean().optional(),
  search: z.string().trim().max(200).optional().nullable(),
  category: z.string().trim().max(120).optional().nullable()
});

const inventoryItemInputSchema = z.object({
  tenantId: z.string().min(1),
  itemName: z.string().trim().min(2).max(180),
  itemCode: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(120),
  unitOfMeasure: z.string().trim().min(1).max(60),
  minimumThreshold: z.coerce.number().int().min(0).default(0),
  reorderQuantity: z.coerce.number().int().min(0).optional().nullable(),
  storageLocation: z.string().trim().max(120).optional().nullable(),
  vendorId: z.string().min(1).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  openingQuantity: z.coerce.number().int().min(0).optional().nullable(),
  openingNotes: z.string().trim().max(1000).optional().nullable()
});

const updateInventoryItemSchema = z.object({
  tenantId: z.string().min(1),
  itemId: z.string().min(1),
  itemName: z.string().trim().min(2).max(180).optional(),
  itemCode: z.string().trim().min(1).max(80).optional(),
  category: z.string().trim().min(1).max(120).optional(),
  unitOfMeasure: z.string().trim().min(1).max(60).optional(),
  minimumThreshold: z.coerce.number().int().min(0).optional(),
  reorderQuantity: z.coerce.number().int().min(0).optional().nullable(),
  storageLocation: z.string().trim().max(120).optional().nullable(),
  vendorId: z.string().min(1).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable()
});

const inventoryItemLookupSchema = z.object({
  tenantId: z.string().min(1),
  itemId: z.string().min(1)
});

const listTransactionsFiltersSchema = z.object({
  transactionType: z.enum(inventoryTransactionTypeValues).optional(),
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional()
});

const createInventoryTransactionSchema = z
  .object({
    tenantId: z.string().min(1),
    itemId: z.string().min(1),
    transactionType: z.enum(inventoryTransactionTypeValues),
    quantity: z.coerce.number().int().positive(),
    transactionDate: z.coerce.date().optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
    vendorId: z.string().min(1).optional().nullable(),
    referenceType: z.string().trim().max(120).optional().nullable(),
    referenceId: z.string().trim().max(120).optional().nullable()
  })
  .refine(
    (value) =>
      (value.referenceType && value.referenceId) || (!value.referenceType && !value.referenceId),
    {
      message: 'referenceType and referenceId must be provided together'
    }
  );

type InventoryContext = TenantScopedSession;

type InventoryAuditAction =
  | 'inventory_item_created'
  | 'inventory_item_updated'
  | 'inventory_item_archived'
  | 'inventory_item_restored'
  | 'inventory_opening_balance_recorded'
  | 'inventory_stock_in_recorded'
  | 'inventory_stock_out_recorded'
  | 'inventory_adjustment_in_recorded'
  | 'inventory_adjustment_out_recorded'
  | 'inventory_damaged_recorded'
  | 'inventory_returned_recorded';

const normalizeText = (value: string) => value.trim().replace(/\s+/g, ' ');
const normalizeNullableText = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = normalizeText(value);
  return normalized.length > 0 ? normalized : null;
};
const normalizeItemName = (value: string) => normalizeText(value);
const normalizeItemCode = (value: string) =>
  normalizeText(value)
    .replace(/\s+/g, '')
    .toUpperCase();
const normalizeCategory = (value: string) => normalizeText(value);
const normalizeUnitOfMeasure = (value: string) => normalizeText(value);

const transactionDeltaByType: Record<InventoryTransactionType, number> = {
  opening_balance: 1,
  stock_in: 1,
  stock_out: -1,
  adjustment_in: 1,
  adjustment_out: -1,
  damaged: -1,
  returned: 1
};

const transactionTypesRequiringNotes = new Set<InventoryTransactionType>([
  InventoryTransactionType.adjustment_in,
  InventoryTransactionType.adjustment_out,
  InventoryTransactionType.damaged
]);

const ensureTenantAdmin = (tenantId: string, session: InventoryContext) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for inventory management');
  }

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Inventory item');
  }
};

const inventoryItemVendorSelect = {
  id: true,
  vendorName: true,
  vendorCode: true,
  isActive: true,
  archivedAt: true
} as const;

const inventoryItemInclude = {
  vendor: {
    select: inventoryItemVendorSelect
  }
} as const;

const inventoryTransactionInclude = {
  vendor: {
    select: inventoryItemVendorSelect
  },
  actorMembership: {
    select: {
      id: true,
      role: true,
      user: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      }
    }
  }
} as const;

const formatVendor = (vendor: {
  id: string;
  vendorName: string;
  vendorCode: string | null;
  isActive: boolean;
  archivedAt: Date | null;
}) => ({
  id: vendor.id,
  vendorName: vendor.vendorName,
  vendorCode: vendor.vendorCode,
  isActive: vendor.isActive,
  archivedAt: vendor.archivedAt?.toISOString() ?? null
});

const formatInventoryItem = (item: {
  id: string;
  tenantId: string;
  itemName: string;
  itemCode: string;
  category: string;
  unitOfMeasure: string;
  currentQuantity: number;
  minimumThreshold: number;
  reorderQuantity: number | null;
  storageLocation: string | null;
  vendorId: string | null;
  description: string | null;
  isActive: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  vendor: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
    isActive: boolean;
    archivedAt: Date | null;
  } | null;
}) => {
  const isLowStock = item.currentQuantity <= item.minimumThreshold;

  return {
    id: item.id,
    tenantId: item.tenantId,
    itemName: item.itemName,
    itemCode: item.itemCode,
    category: item.category,
    unitOfMeasure: item.unitOfMeasure,
    currentQuantity: item.currentQuantity,
    minimumThreshold: item.minimumThreshold,
    reorderQuantity: item.reorderQuantity,
    storageLocation: item.storageLocation,
    vendorId: item.vendorId,
    vendor: item.vendor ? formatVendor(item.vendor) : null,
    description: item.description,
    isActive: item.isActive,
    archivedAt: item.archivedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    isLowStock,
    stockStatus: !item.isActive ? 'archived' : isLowStock ? 'low_stock' : 'in_stock'
  };
};

const formatInventoryTransaction = (transaction: {
  id: string;
  tenantId: string;
  inventoryItemId: string;
  transactionType: InventoryTransactionType;
  quantity: number;
  balanceAfter: number;
  transactionDate: Date;
  notes: string | null;
  vendorId: string | null;
  referenceType: string | null;
  referenceId: string | null;
  actorMembershipId: string;
  createdAt: Date;
  vendor: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
    isActive: boolean;
    archivedAt: Date | null;
  } | null;
  actorMembership: {
    id: string;
    role: string;
    user: {
      id: string;
      displayName: string;
      email: string;
    };
  };
}) => ({
  id: transaction.id,
  tenantId: transaction.tenantId,
  inventoryItemId: transaction.inventoryItemId,
  transactionType: transaction.transactionType,
  quantity: transaction.quantity,
  balanceAfter: transaction.balanceAfter,
  transactionDate: transaction.transactionDate.toISOString(),
  notes: transaction.notes,
  vendorId: transaction.vendorId,
  vendor: transaction.vendor ? formatVendor(transaction.vendor) : null,
  referenceType: transaction.referenceType,
  referenceId: transaction.referenceId,
  actorMembershipId: transaction.actorMembershipId,
  actorMembership: {
    id: transaction.actorMembership.id,
    role: transaction.actorMembership.role,
    user: {
      id: transaction.actorMembership.user.id,
      displayName: transaction.actorMembership.user.displayName,
      email: transaction.actorMembership.user.email
    }
  },
  createdAt: transaction.createdAt.toISOString()
});

const findInventoryItemById = (itemId: string, tenantId: string) =>
  prisma.inventoryItem.findFirst({
    where: {
      id: itemId,
      tenantId
    },
    include: inventoryItemInclude
  });

const findDuplicateActiveItemCode = async (
  tenantId: string,
  itemCode: string,
  excludeItemId?: string
) =>
  prisma.inventoryItem.findFirst({
    where: {
      tenantId,
      ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
      activeItemCode: itemCode
    },
    select: {
      id: true,
      itemCode: true
    }
  });

const resolveVendor = async (
  tenantId: string,
  vendorId: string | null | undefined
) => {
  if (!vendorId) {
    return null;
  }

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: vendorId,
      tenantId
    },
    select: {
      id: true,
      vendorName: true,
      vendorCode: true,
      isActive: true,
      archivedAt: true
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', vendorId);
  }

  if (!vendor.isActive || vendor.archivedAt) {
    throw new ValidationError('Archived vendors cannot be assigned to inventory items');
  }

  return vendor;
};

const ensureInventoryItemAccessible = async (itemId: string, tenantId: string) => {
  const item = await findInventoryItemById(itemId, tenantId);
  if (!item) {
    throw new NotFoundError('Inventory item', itemId);
  }

  return item;
};

const logInventoryAuditEvent = (
  action: InventoryAuditAction,
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'inventory-management',
    auditEvent: true,
    inventoryAuditAction: action,
    message,
    ...payload
  });
};

const getTransactionAuditAction = (
  transactionType: InventoryTransactionType
): InventoryAuditAction => {
  switch (transactionType) {
    case InventoryTransactionType.opening_balance:
      return 'inventory_opening_balance_recorded';
    case InventoryTransactionType.stock_in:
      return 'inventory_stock_in_recorded';
    case InventoryTransactionType.stock_out:
      return 'inventory_stock_out_recorded';
    case InventoryTransactionType.adjustment_in:
      return 'inventory_adjustment_in_recorded';
    case InventoryTransactionType.adjustment_out:
      return 'inventory_adjustment_out_recorded';
    case InventoryTransactionType.damaged:
      return 'inventory_damaged_recorded';
    case InventoryTransactionType.returned:
      return 'inventory_returned_recorded';
    default:
      return 'inventory_stock_in_recorded';
  }
};

const createOpeningBalanceTransaction = async (
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    itemId: string;
    openingQuantity: number;
    notes: string | null;
    vendorId: string | null;
    actorMembershipId: string;
  }
) =>
  tx.inventoryTransaction.create({
    data: {
      tenantId: params.tenantId,
      inventoryItemId: params.itemId,
      transactionType: InventoryTransactionType.opening_balance,
      quantity: params.openingQuantity,
      balanceAfter: params.openingQuantity,
      notes: params.notes,
      vendorId: params.vendorId,
      referenceType: 'inventory_item_create',
      referenceId: params.itemId,
      actorMembershipId: params.actorMembershipId
    }
  });

const deriveSignedTransactionQuantity = (
  transactionType: InventoryTransactionType,
  quantity: number
) => quantity * transactionDeltaByType[transactionType];

export const listInventoryItems = async (
  tenantId: string,
  session: InventoryContext,
  filters?: z.input<typeof listInventoryFiltersSchema>
) => {
  ensureTenantAdmin(tenantId, session);
  const parsed = listInventoryFiltersSchema.parse(filters ?? {});
  const search = parsed.search?.trim();
  const category = parsed.category?.trim();

  const items = await prisma.inventoryItem.findMany({
    where: {
      tenantId,
      ...(parsed.includeArchived
        ? {}
        : {
            isActive: true,
            archivedAt: null
          }),
      ...(category
        ? {
            category: {
              equals: category,
              mode: 'insensitive'
            }
          }
        : {}),
      ...(search
        ? {
            OR: [
              { itemName: { contains: search, mode: 'insensitive' } },
              { itemCode: { contains: search, mode: 'insensitive' } },
              { category: { contains: search, mode: 'insensitive' } },
              { unitOfMeasure: { contains: search, mode: 'insensitive' } },
              { storageLocation: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              {
                vendor: {
                  is: {
                    vendorName: {
                      contains: search,
                      mode: 'insensitive'
                    }
                  }
                }
              }
            ]
          }
        : {})
    },
    orderBy: [
      { isActive: 'desc' },
      { currentQuantity: 'asc' },
      { itemName: 'asc' },
      { updatedAt: 'desc' }
    ],
    include: inventoryItemInclude
  });

  const filteredItems = parsed.lowStockOnly
    ? items.filter((item) => item.currentQuantity <= item.minimumThreshold)
    : items;

  return filteredItems.map(formatInventoryItem);
};

export const getInventoryItemById = async (
  itemId: string,
  tenantId: string,
  session: InventoryContext
) => {
  ensureTenantAdmin(tenantId, session);
  const item = await ensureInventoryItemAccessible(itemId, tenantId);
  return formatInventoryItem(item);
};

export const createInventoryItem = async (
  input: z.input<typeof inventoryItemInputSchema>,
  session: InventoryContext
) => {
  const parsed = inventoryItemInputSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const itemName = normalizeItemName(parsed.itemName);
  const itemCode = normalizeItemCode(parsed.itemCode);
  const category = normalizeCategory(parsed.category);
  const unitOfMeasure = normalizeUnitOfMeasure(parsed.unitOfMeasure);
  const minimumThreshold = parsed.minimumThreshold;
  const reorderQuantity = parsed.reorderQuantity ?? null;
  const storageLocation = normalizeNullableText(parsed.storageLocation);
  const description = normalizeNullableText(parsed.description);
  const openingQuantity = parsed.openingQuantity ?? null;
  const openingNotes = normalizeNullableText(parsed.openingNotes);
  const vendor = await resolveVendor(parsed.tenantId, parsed.vendorId);

  const duplicate = await findDuplicateActiveItemCode(parsed.tenantId, itemCode);
  if (duplicate) {
    throw new ConflictError('Inventory item code already exists for this tenant');
  }

  const item = await prisma.$transaction(async (tx) => {
    const created = await tx.inventoryItem.create({
      data: {
        tenantId: parsed.tenantId,
        itemName,
        itemCode,
        activeItemCode: itemCode,
        category,
        unitOfMeasure,
        currentQuantity: 0,
        minimumThreshold,
        reorderQuantity,
        storageLocation,
        vendorId: vendor?.id ?? null,
        description,
        isActive: true
      },
      include: inventoryItemInclude
    });

    if (openingQuantity && openingQuantity > 0) {
      await createOpeningBalanceTransaction(tx, {
        tenantId: parsed.tenantId,
        itemId: created.id,
        openingQuantity,
        notes: openingNotes,
        vendorId: vendor?.id ?? null,
        actorMembershipId: session.membershipId
      });

      const updated = await tx.inventoryItem.update({
        where: {
          id: created.id
        },
        data: {
          currentQuantity: openingQuantity
        },
        include: inventoryItemInclude
      });

      return updated;
    }

    return created;
  });

  logInventoryAuditEvent('inventory_item_created', 'Inventory item created', {
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    inventoryItemId: item.id,
    itemCode: item.itemCode,
    itemName: item.itemName,
    openingQuantity: openingQuantity ?? 0
  });

  return formatInventoryItem(item);
};

export const updateInventoryItem = async (
  input: z.input<typeof updateInventoryItemSchema>,
  session: InventoryContext
) => {
  const parsed = updateInventoryItemSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const item = await ensureInventoryItemAccessible(parsed.itemId, parsed.tenantId);
  if (!item.isActive || item.archivedAt) {
    throw new ValidationError('Archived inventory items are read-only; restore before editing');
  }

  const nextItemName =
    parsed.itemName === undefined ? item.itemName : normalizeItemName(parsed.itemName);
  const nextItemCode =
    parsed.itemCode === undefined ? item.itemCode : normalizeItemCode(parsed.itemCode);
  const nextCategory =
    parsed.category === undefined ? item.category : normalizeCategory(parsed.category);
  const nextUnitOfMeasure =
    parsed.unitOfMeasure === undefined
      ? item.unitOfMeasure
      : normalizeUnitOfMeasure(parsed.unitOfMeasure);
  const nextMinimumThreshold =
    parsed.minimumThreshold === undefined ? item.minimumThreshold : parsed.minimumThreshold;
  const nextReorderQuantity =
    parsed.reorderQuantity === undefined ? item.reorderQuantity : parsed.reorderQuantity ?? null;
  const nextStorageLocation =
    parsed.storageLocation === undefined
      ? item.storageLocation
      : normalizeNullableText(parsed.storageLocation);
  const nextDescription =
    parsed.description === undefined ? item.description : normalizeNullableText(parsed.description);
  const nextVendor =
    parsed.vendorId === undefined
      ? item.vendorId
      : (await resolveVendor(parsed.tenantId, parsed.vendorId))?.id ?? null;

  if (nextItemCode !== item.itemCode) {
    const duplicate = await findDuplicateActiveItemCode(parsed.tenantId, nextItemCode, item.id);
    if (duplicate) {
      throw new ConflictError('Inventory item code already exists for this tenant');
    }
  }

  const updated = await prisma.inventoryItem.update({
    where: {
      id: item.id
    },
    data: {
      itemName: nextItemName,
      itemCode: nextItemCode,
      activeItemCode: nextItemCode,
      category: nextCategory,
      unitOfMeasure: nextUnitOfMeasure,
      minimumThreshold: nextMinimumThreshold,
      reorderQuantity: nextReorderQuantity,
      storageLocation: nextStorageLocation,
      vendorId: nextVendor,
      description: nextDescription
    },
    include: inventoryItemInclude
  });

  logInventoryAuditEvent('inventory_item_updated', 'Inventory item updated', {
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    inventoryItemId: item.id,
    itemCode: updated.itemCode,
    itemName: updated.itemName
  });

  return formatInventoryItem(updated);
};

export const archiveInventoryItem = async (
  itemId: string,
  tenantId: string,
  session: InventoryContext
) => {
  ensureTenantAdmin(tenantId, session);
  const item = await ensureInventoryItemAccessible(itemId, tenantId);

  if (!item.isActive || item.archivedAt) {
    throw new ValidationError('Inventory item is already archived');
  }

  const archived = await prisma.inventoryItem.update({
    where: {
      id: item.id
    },
    data: {
      isActive: false,
      archivedAt: new Date(),
      activeItemCode: null
    },
    include: inventoryItemInclude
  });

  logInventoryAuditEvent('inventory_item_archived', 'Inventory item archived', {
    tenantId,
    actorUserId: session.userId,
    inventoryItemId: item.id,
    itemCode: archived.itemCode,
    itemName: archived.itemName
  });

  return formatInventoryItem(archived);
};

export const restoreInventoryItem = async (
  itemId: string,
  tenantId: string,
  session: InventoryContext
) => {
  ensureTenantAdmin(tenantId, session);
  const item = await ensureInventoryItemAccessible(itemId, tenantId);

  if (item.isActive && !item.archivedAt) {
    throw new ValidationError('Inventory item is already active');
  }

  const duplicate = await findDuplicateActiveItemCode(tenantId, item.itemCode, item.id);
  if (duplicate) {
    throw new ConflictError('Inventory item code already exists for this tenant');
  }

  const restored = await prisma.inventoryItem.update({
    where: {
      id: item.id
    },
    data: {
      isActive: true,
      archivedAt: null,
      activeItemCode: item.itemCode
    },
    include: inventoryItemInclude
  });

  logInventoryAuditEvent('inventory_item_restored', 'Inventory item restored', {
    tenantId,
    actorUserId: session.userId,
    inventoryItemId: item.id,
    itemCode: restored.itemCode,
    itemName: restored.itemName
  });

  return formatInventoryItem(restored);
};

export const createInventoryTransaction = async (
  input: z.input<typeof createInventoryTransactionSchema>,
  session: InventoryContext
) => {
  const parsed = createInventoryTransactionSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const item = await ensureInventoryItemAccessible(parsed.itemId, parsed.tenantId);
  if (!item.isActive || item.archivedAt) {
    throw new ConflictError('Archived inventory items cannot receive new transactions');
  }

  const notes = normalizeNullableText(parsed.notes);
  if (transactionTypesRequiringNotes.has(parsed.transactionType) && !notes) {
    throw new ValidationError('Notes are required for adjustment and damaged transactions');
  }

  const vendor = await resolveVendor(parsed.tenantId, parsed.vendorId);
  const quantity = parsed.quantity;
  const delta = deriveSignedTransactionQuantity(parsed.transactionType, quantity);
  const transactionDate = parsed.transactionDate ?? new Date();

  const nextQuantity = item.currentQuantity + delta;
  if (nextQuantity < 0) {
    throw new ValidationError('Inventory transaction cannot drive stock below zero');
  }

  const result = await prisma.$transaction(async (tx) => {
    if (parsed.transactionType === InventoryTransactionType.opening_balance) {
      const itemTransactionCount = await tx.inventoryTransaction.count({
        where: {
          tenantId: parsed.tenantId,
          inventoryItemId: item.id
        }
      });

      if (itemTransactionCount > 0 || item.currentQuantity !== 0) {
        throw new ConflictError('Opening balance can only be recorded as the first stock event');
      }
    }

    const updateResult = await tx.inventoryItem.updateMany({
      where: {
        id: item.id,
        tenantId: parsed.tenantId,
        currentQuantity: item.currentQuantity,
        isActive: true,
        archivedAt: null
      },
      data: {
        currentQuantity: nextQuantity
      }
    });

    if (updateResult.count !== 1) {
      throw new ConflictError('Inventory item changed during transaction; retry the operation');
    }

    const transaction = await tx.inventoryTransaction.create({
      data: {
        tenantId: parsed.tenantId,
        inventoryItemId: item.id,
        transactionType: parsed.transactionType,
        quantity,
        balanceAfter: nextQuantity,
        transactionDate,
        notes,
        vendorId: vendor?.id ?? null,
        referenceType: normalizeNullableText(parsed.referenceType),
        referenceId: normalizeNullableText(parsed.referenceId),
        actorMembershipId: session.membershipId
      },
      include: inventoryTransactionInclude
    });

    const updatedItem = await tx.inventoryItem.findFirst({
      where: {
        id: item.id,
        tenantId: parsed.tenantId
      },
      include: inventoryItemInclude
    });

    if (!updatedItem) {
      throw new NotFoundError('Inventory item', item.id);
    }

    return {
      transaction,
      item: updatedItem
    };
  });

  logInventoryAuditEvent(
    getTransactionAuditAction(parsed.transactionType),
    'Inventory transaction recorded',
    {
      tenantId: parsed.tenantId,
      actorUserId: session.userId,
      inventoryItemId: item.id,
      inventoryTransactionId: result.transaction.id,
      transactionType: parsed.transactionType,
      quantity,
      balanceAfter: result.transaction.balanceAfter
    }
  );

  return {
    transaction: formatInventoryTransaction(result.transaction),
    item: formatInventoryItem(result.item)
  };
};

export const listLowStockItems = async (tenantId: string, session: InventoryContext) =>
  listInventoryItems(tenantId, session, {
    lowStockOnly: true,
    includeArchived: false
  });

export const listInventoryTransactions = async (
  itemId: string,
  tenantId: string,
  session: InventoryContext,
  filters?: z.input<typeof listTransactionsFiltersSchema>
) => {
  ensureTenantAdmin(tenantId, session);
  await ensureInventoryItemAccessible(itemId, tenantId);

  const parsed = listTransactionsFiltersSchema.parse(filters ?? {});

  const transactions = await prisma.inventoryTransaction.findMany({
    where: {
      tenantId,
      inventoryItemId: itemId,
      ...(parsed.transactionType
        ? {
            transactionType: parsed.transactionType
          }
        : {}),
      ...(parsed.fromDate || parsed.toDate
        ? {
            transactionDate: {
              ...(parsed.fromDate ? { gte: parsed.fromDate } : {}),
              ...(parsed.toDate ? { lte: parsed.toDate } : {})
            }
          }
        : {})
    },
    orderBy: [
      { transactionDate: 'desc' },
      { createdAt: 'desc' },
      { id: 'desc' }
    ],
    include: inventoryTransactionInclude
  });

  return transactions.map(formatInventoryTransaction);
};

export const inventoryManagementUtils = {
  listInventoryFiltersSchema,
  inventoryItemInputSchema,
  updateInventoryItemSchema,
  inventoryItemLookupSchema,
  listTransactionsFiltersSchema,
  createInventoryTransactionSchema,
  normalizeItemName,
  normalizeItemCode,
  normalizeCategory,
  normalizeUnitOfMeasure,
  normalizeNullableText,
  inventoryTransactionTypeValues,
  deriveSignedTransactionQuantity
};
