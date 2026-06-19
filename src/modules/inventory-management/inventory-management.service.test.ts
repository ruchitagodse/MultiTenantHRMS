import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const tx = {
    inventoryItem: {
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findFirst: vi.fn()
    },
    inventoryTransaction: {
      count: vi.fn(),
      create: vi.fn()
    }
  };

  const prisma = {
    inventoryItem: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    inventoryTransaction: {
      count: vi.fn()
    },
    vendor: {
      findFirst: vi.fn()
    },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx)
    )
  };

  const logger = {
    info: vi.fn()
  };

  return { tx, prisma, logger };
});

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/shared/logging/logger', () => ({
  logger: mocks.logger
}));

import {
  archiveInventoryItem,
  createInventoryItem,
  createInventoryTransaction,
  restoreInventoryItem,
  inventoryManagementUtils
} from '@/modules/inventory-management';

const baseItem = (overrides: Record<string, unknown> = {}) => ({
  id: 'inv_item_1',
  tenantId: 'tenant_1',
  itemName: 'Copy Paper',
  itemCode: 'PAPER-001',
  category: 'Stationery',
  unitOfMeasure: 'ream',
  currentQuantity: 10,
  minimumThreshold: 5,
  reorderQuantity: 25,
  storageLocation: 'Cabinet A',
  vendorId: null,
  description: null,
  isActive: true,
  archivedAt: null,
  createdAt: new Date('2026-06-01T10:00:00.000Z'),
  updatedAt: new Date('2026-06-01T10:00:00.000Z'),
  vendor: null,
  ...overrides
});

const baseTransaction = (overrides: Record<string, unknown> = {}) => ({
  id: 'txn_1',
  tenantId: 'tenant_1',
  inventoryItemId: 'inv_item_1',
  transactionType: 'stock_in',
  quantity: 4,
  balanceAfter: 14,
  transactionDate: new Date('2026-06-17T10:00:00.000Z'),
  notes: 'restocked',
  vendorId: null,
  referenceType: null,
  referenceId: null,
  actorMembershipId: 'membership_1',
  createdAt: new Date('2026-06-17T10:00:00.000Z'),
  vendor: null,
  actorMembership: {
    id: 'membership_1',
    role: 'tenant_admin',
    user: {
      id: 'user_1',
      displayName: 'Admin User',
      email: 'admin@example.com'
    }
  },
  ...overrides
});

const session = {
  scope: 'tenant' as const,
  userId: 'user_1',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'tenant_admin' as const,
  email: 'admin@example.com',
  displayName: 'Admin User',
  tenantStatus: 'active' as const,
  onboardingCompleted: true,
  onboardingState: 'active' as const,
  onboardingAccessAllowed: true
};

beforeEach(() => {
  vi.clearAllMocks();

  mocks.prisma.inventoryItem.findFirst.mockResolvedValue(baseItem());
  mocks.prisma.vendor.findFirst.mockResolvedValue(null);
  mocks.tx.inventoryTransaction.count.mockResolvedValue(0);
  mocks.tx.inventoryItem.updateMany.mockResolvedValue({ count: 1 });
  mocks.tx.inventoryItem.findFirst.mockResolvedValue(baseItem({ currentQuantity: 14 }));
  mocks.tx.inventoryTransaction.create.mockResolvedValue(
    baseTransaction({
      quantity: 4,
      balanceAfter: 14
    })
  );
});

describe('inventoryManagementUtils', () => {
  it('normalizes inventory item metadata consistently', () => {
    expect(inventoryManagementUtils.normalizeItemName('  Office   Stapler  ')).toBe(
      'Office Stapler'
    );
    expect(inventoryManagementUtils.normalizeItemCode('  inv 001 ')).toBe('INV001');
    expect(inventoryManagementUtils.normalizeCategory('  Stationery  ')).toBe('Stationery');
    expect(inventoryManagementUtils.normalizeUnitOfMeasure('  pcs ')).toBe('pcs');
    expect(inventoryManagementUtils.normalizeNullableText('   ')).toBeNull();
  });

  it('maps transaction types to signed quantity deltas', () => {
    expect(inventoryManagementUtils.deriveSignedTransactionQuantity('stock_in', 4)).toBe(4);
    expect(inventoryManagementUtils.deriveSignedTransactionQuantity('stock_out', 4)).toBe(-4);
    expect(inventoryManagementUtils.deriveSignedTransactionQuantity('damaged', 2)).toBe(-2);
    expect(inventoryManagementUtils.deriveSignedTransactionQuantity('returned', 3)).toBe(3);
  });
});

describe('createInventoryTransaction', () => {
  it('records a stock in transaction and updates the item balance', async () => {
    const result = await createInventoryTransaction(
      {
        tenantId: 'tenant_1',
        itemId: 'inv_item_1',
        transactionType: 'stock_in',
        quantity: 4,
        notes: 'restocked',
        transactionDate: new Date('2026-06-17T10:00:00.000Z')
      },
      session
    );

    const updateManyCall = mocks.tx.inventoryItem.updateMany.mock.calls[0]?.[0] as {
      where: {
        id: string;
        currentQuantity: number;
      };
      data: {
        currentQuantity: number;
      };
    };
    expect(updateManyCall).toMatchObject({
      where: {
        id: 'inv_item_1',
        currentQuantity: 10
      },
      data: {
        currentQuantity: 14
      }
    });

    const createTransactionCall = mocks.tx.inventoryTransaction.create.mock.calls[0]?.[0] as {
      data: {
        transactionType: 'stock_in';
        quantity: number;
        balanceAfter: number;
      };
    };
    expect(createTransactionCall).toMatchObject({
      data: {
        transactionType: 'stock_in',
        quantity: 4,
        balanceAfter: 14
      }
    });
    expect(result.item.currentQuantity).toBe(14);
    expect(result.transaction.balanceAfter).toBe(14);
  });

  it('logs a structured audit event for stock in transactions', async () => {
    await createInventoryTransaction(
      {
        tenantId: 'tenant_1',
        itemId: 'inv_item_1',
        transactionType: 'stock_in',
        quantity: 4,
        notes: 'restocked',
        transactionDate: new Date('2026-06-17T10:00:00.000Z')
      },
      session
    );

    expect(mocks.logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'inventory-management',
        auditEvent: true,
        inventoryAuditAction: 'inventory_stock_in_recorded',
        inventoryItemId: 'inv_item_1',
        inventoryTransactionId: 'txn_1',
        transactionType: 'stock_in',
        quantity: 4,
        balanceAfter: 14
      })
    );
  });

  it('allows an opening balance as the first stock event', async () => {
    mocks.tx.inventoryTransaction.count.mockResolvedValueOnce(0);
    mocks.prisma.inventoryItem.findFirst.mockResolvedValueOnce(baseItem({ currentQuantity: 0 }));
    mocks.tx.inventoryItem.findFirst.mockResolvedValueOnce(baseItem({ currentQuantity: 12 }));
    mocks.tx.inventoryTransaction.create.mockResolvedValueOnce(
      baseTransaction({
        transactionType: 'opening_balance',
        quantity: 12,
        balanceAfter: 12,
        notes: 'initial stock'
      })
    );

    const result = await createInventoryTransaction(
      {
        tenantId: 'tenant_1',
        itemId: 'inv_item_1',
        transactionType: 'opening_balance',
        quantity: 12,
        notes: 'initial stock'
      },
      session
    );

    expect(mocks.tx.inventoryTransaction.count).toHaveBeenCalledWith({
      where: {
        tenantId: 'tenant_1',
        inventoryItemId: 'inv_item_1'
      }
    });
    expect(result.item.currentQuantity).toBe(12);
    expect(result.transaction.transactionType).toBe('opening_balance');
  });

  it('rejects a transaction that would drive stock below zero', async () => {
    mocks.prisma.inventoryItem.findFirst.mockResolvedValueOnce(baseItem({ currentQuantity: 2 }));

    await expect(
      createInventoryTransaction(
        {
          tenantId: 'tenant_1',
          itemId: 'inv_item_1',
          transactionType: 'stock_out',
          quantity: 5,
          notes: 'dispatch'
        },
        session
      )
    ).rejects.toThrow('Inventory transaction cannot drive stock below zero');

    expect(mocks.tx.inventoryItem.updateMany).not.toHaveBeenCalled();
    expect(mocks.tx.inventoryTransaction.create).not.toHaveBeenCalled();
  });

  it('rejects transactions on archived inventory items', async () => {
    mocks.prisma.inventoryItem.findFirst.mockResolvedValueOnce(
      baseItem({
        isActive: false,
        archivedAt: new Date('2026-06-17T09:00:00.000Z')
      })
    );

    await expect(
      createInventoryTransaction(
        {
          tenantId: 'tenant_1',
          itemId: 'inv_item_1',
          transactionType: 'stock_in',
          quantity: 2,
          notes: 'restock'
        },
        session
      )
    ).rejects.toThrow('Archived inventory items cannot receive new transactions');
  });

  it('requires notes for adjustment and damaged transactions', async () => {
    await expect(
      createInventoryTransaction(
        {
          tenantId: 'tenant_1',
          itemId: 'inv_item_1',
          transactionType: 'adjustment_out',
          quantity: 1
        },
        session
      )
    ).rejects.toThrow('Notes are required for adjustment and damaged transactions');
  });
});

describe('inventory item audit events', () => {
  it('logs a structured audit event when an inventory item is created', async () => {
    mocks.prisma.inventoryItem.findFirst.mockResolvedValueOnce(null);
    mocks.tx.inventoryItem.create.mockResolvedValueOnce(
      baseItem({
        currentQuantity: 0,
        itemName: 'Printer Paper',
        itemCode: 'PAPER-002'
      })
    );

    await createInventoryItem(
      {
        tenantId: 'tenant_1',
        itemName: 'Printer Paper',
        itemCode: 'PAPER-002',
        category: 'Stationery',
        unitOfMeasure: 'ream',
        minimumThreshold: 5,
        reorderQuantity: 25,
        storageLocation: 'Cabinet B',
        description: 'A4 paper'
      },
      session
    );

    expect(mocks.logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'inventory-management',
        auditEvent: true,
        inventoryAuditAction: 'inventory_item_created',
        inventoryItemId: 'inv_item_1',
        itemCode: 'PAPER-002',
        itemName: 'Printer Paper',
        openingQuantity: 0
      })
    );
  });

  it('logs structured audit events when an inventory item is archived and restored', async () => {
    mocks.prisma.inventoryItem.findFirst
      .mockResolvedValueOnce(baseItem())
      .mockResolvedValueOnce(
        baseItem({
          isActive: false,
          archivedAt: new Date('2026-06-17T10:30:00.000Z')
        })
      )
      .mockResolvedValueOnce(null);
    mocks.prisma.inventoryItem.update
      .mockResolvedValueOnce(
        baseItem({
          isActive: false,
          archivedAt: new Date('2026-06-17T11:00:00.000Z')
        })
      )
      .mockResolvedValueOnce(
        baseItem({
          isActive: true,
          archivedAt: null
        })
      );

    await archiveInventoryItem('inv_item_1', 'tenant_1', session);
    await restoreInventoryItem('inv_item_1', 'tenant_1', session);

    expect(mocks.logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        inventoryAuditAction: 'inventory_item_archived',
        inventoryItemId: 'inv_item_1',
        itemCode: 'PAPER-001',
        itemName: 'Copy Paper'
      })
    );
    expect(mocks.logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        inventoryAuditAction: 'inventory_item_restored',
        inventoryItemId: 'inv_item_1',
        itemCode: 'PAPER-001',
        itemName: 'Copy Paper'
      })
    );
  });
});
