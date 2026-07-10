'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import {
  FormLabel,
  InfoPopover,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';

type InventoryVendor = {
  id: string;
  vendorName: string;
  vendorCode: string | null;
  isActive: boolean;
  archivedAt: string | null;
};

type InventoryItem = {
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
  vendor: InventoryVendor | null;
  description: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isLowStock: boolean;
  stockStatus: string;
};

type VendorOption = {
  id: string;
  vendorName: string;
  vendorCode: string | null;
  isActive: boolean;
  archivedAt: string | null;
};

type InventoryManagementManagerProps = {
  initialInventoryItems?: InventoryItem[];
};

type StockTone = 'brand' | 'success' | 'warning' | 'neutral';
type TransactionTone = 'brand' | 'success' | 'warning' | 'neutral';

type InventoryTransactionType =
  | 'opening_balance'
  | 'stock_in'
  | 'stock_out'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'damaged'
  | 'returned';

type InventoryTransaction = {
  id: string;
  tenantId: string;
  inventoryItemId: string;
  transactionType: InventoryTransactionType;
  quantity: number;
  balanceAfter: number;
  transactionDate: string;
  notes: string | null;
  vendorId: string | null;
  vendor: InventoryVendor | null;
  referenceType: string | null;
  referenceId: string | null;
  actorMembershipId: string;
  actorMembership: {
    id: string;
    role: string;
    user: {
      id: string;
      displayName: string;
      email: string;
    };
  };
  createdAt: string;
};

type InventoryItemFormState = {
  itemName: string;
  itemCode: string;
  category: string;
  unitOfMeasure: string;
  minimumThreshold: string;
  reorderQuantity: string;
  storageLocation: string;
  vendorId: string;
  description: string;
  openingQuantity: string;
  openingNotes: string;
};

type InventoryTransactionFormState = {
  transactionType: InventoryTransactionType;
  quantity: string;
  transactionDate: string;
  notes: string;
  vendorId: string;
  referenceType: string;
  referenceId: string;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (typeof payload === 'object' && payload !== null) {
      const maybeError = payload as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return payload as T;
};

const formatNumber = (value: number) => new Intl.NumberFormat('en-US').format(value);
const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));

const normalizeSearch = (value: string) => value.trim().toLowerCase();
const normalizeMaybeText = (value: string | null | undefined) => value?.trim().toLowerCase() ?? '';
const normalizeField = (value: string) => value.trim().replace(/\s+/g, ' ');

const createEmptyFormState = (): InventoryItemFormState => ({
  itemName: '',
  itemCode: '',
  category: '',
  unitOfMeasure: '',
  minimumThreshold: '',
  reorderQuantity: '',
  storageLocation: '',
  vendorId: '',
  description: '',
  openingQuantity: '',
  openingNotes: ''
});

const createCurrentTransactionDateValue = () => {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  const local = new Date(now.getTime() - offsetMs);
  return local.toISOString().slice(0, 16);
};

const createEmptyTransactionState = (
  vendorId = ''
): InventoryTransactionFormState => ({
  transactionType: 'stock_in',
  quantity: '',
  transactionDate: createCurrentTransactionDateValue(),
  notes: '',
  vendorId,
  referenceType: '',
  referenceId: ''
});

const buildFormStateFromItem = (item: InventoryItem): InventoryItemFormState => ({
  itemName: item.itemName,
  itemCode: item.itemCode,
  category: item.category,
  unitOfMeasure: item.unitOfMeasure,
  minimumThreshold: String(item.minimumThreshold),
  reorderQuantity: item.reorderQuantity === null ? '' : String(item.reorderQuantity),
  storageLocation: item.storageLocation ?? '',
  vendorId: item.vendorId ?? '',
  description: item.description ?? '',
  openingQuantity: '',
  openingNotes: ''
});

const parseRequiredInteger = (value: string, label: string) => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error(`${label} is required.`);
  }

  const parsed = Number(trimmed.replace(/[, ]/g, ''));
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${label} must be a whole number greater than or equal to 0.`);
  }

  return parsed;
};

const parseOptionalInteger = (value: string, label: string) => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  const parsed = Number(trimmed.replace(/[, ]/g, ''));
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${label} must be a whole number greater than or equal to 0.`);
  }

  return parsed;
};

const getStockTone = (item: InventoryItem): StockTone =>
  item.stockStatus === 'archived'
    ? 'neutral'
    : item.stockStatus === 'low_stock'
      ? 'warning'
      : 'success';

const getStockLabel = (item: InventoryItem) =>
  item.stockStatus === 'archived' ? 'Archived' : item.stockStatus === 'low_stock' ? 'Low stock' : 'In stock';

const getStockHint = (item: InventoryItem) => {
  if (item.stockStatus === 'archived') {
    return 'Read-only record';
  }

  if (item.stockStatus === 'low_stock') {
    return `At or below minimum threshold (${formatNumber(item.minimumThreshold)})`;
  }

  return 'Healthy stock level';
};

const getVendorLabel = (vendor: InventoryVendor | null) => {
  if (!vendor) {
    return 'No vendor linked';
  }

  return vendor.vendorCode ? `${vendor.vendorName} (${vendor.vendorCode})` : vendor.vendorName;
};

const transactionTypeToneMap: Record<InventoryTransactionType, TransactionTone> = {
  opening_balance: 'brand',
  stock_in: 'success',
  stock_out: 'warning',
  adjustment_in: 'success',
  adjustment_out: 'warning',
  damaged: 'warning',
  returned: 'brand'
};

const transactionTypeLabelMap: Record<InventoryTransactionType, string> = {
  opening_balance: 'Opening balance',
  stock_in: 'Stock in',
  stock_out: 'Stock out',
  adjustment_in: 'Adjustment in',
  adjustment_out: 'Adjustment out',
  damaged: 'Damaged',
  returned: 'Returned'
};

const transactionTypeDeltaMap: Record<InventoryTransactionType, number> = {
  opening_balance: 1,
  stock_in: 1,
  stock_out: -1,
  adjustment_in: 1,
  adjustment_out: -1,
  damaged: -1,
  returned: 1
};

const transactionTypeOptions: InventoryTransactionType[] = [
  'opening_balance',
  'stock_in',
  'stock_out',
  'adjustment_in',
  'adjustment_out',
  'damaged',
  'returned'
];

const formatTransactionQuantity = (transaction: InventoryTransaction) => {
  const signedQuantity = transaction.quantity * transactionTypeDeltaMap[transaction.transactionType];
  const sign = signedQuantity > 0 ? '+' : '';
  return `${sign}${formatNumber(signedQuantity)}`;
};

export function InventoryManagementManager({
  initialInventoryItems = []
}: InventoryManagementManagerProps) {
  const { settings: dateDisplaySettings, dateTimeHint } = useTenantDateTimeFormat();
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>(initialInventoryItems);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [transactionsMessage, setTransactionsMessage] = useState<string | null>(null);
  const [transactionSaving, setTransactionSaving] = useState(false);
  const [transactionForm, setTransactionForm] = useState<InventoryTransactionFormState>(() =>
    createEmptyTransactionState()
  );
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formState, setFormState] = useState<InventoryItemFormState>(() => createEmptyFormState());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [vendorLoading, setVendorLoading] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<InventoryItem | null>(null);

  const loadInventoryItems = async (options?: { silent?: boolean }) => {
    setRefreshing(true);
    if (!options?.silent) {
      setStatusMessage(null);
    }
    setError(null);

    try {
      const response = await requestJson<{ inventoryItems: InventoryItem[] }>(
        '/api/tenant/inventory?includeArchived=1'
      );
      setInventoryItems(response.inventoryItems);
      if (!options?.silent) {
        setStatusMessage('Inventory list refreshed.');
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load inventory items');
    } finally {
      setRefreshing(false);
    }
  };

  const loadVendors = async () => {
    setVendorLoading(true);
    try {
      const response = await requestJson<{ vendors: VendorOption[] }>('/api/tenant/vendors?includeArchived=1');
      setVendors(response.vendors);
    } catch {
      setVendors([]);
    } finally {
      setVendorLoading(false);
    }
  };

  useEffect(() => {
    void loadVendors();
  }, []);

  const loadTransactions = async (itemId: string) => {
    setTransactionsLoading(true);
    setTransactionsError(null);
    setTransactionsMessage(null);

    try {
      const response = await requestJson<{ transactions: InventoryTransaction[] }>(
        `/api/tenant/inventory/${itemId}/transactions`
      );
      setTransactions(response.transactions);
    } catch (loadError) {
      setTransactions([]);
      setTransactionsError(
        loadError instanceof Error ? loadError.message : 'Unable to load transaction history'
      );
    } finally {
      setTransactionsLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedItemId) {
      setTransactions([]);
      setTransactionsError(null);
      setTransactionsMessage(null);
      setTransactionForm(createEmptyTransactionState());
      return;
    }

    const currentItem = inventoryItems.find((item) => item.id === selectedItemId) ?? null;
    setTransactionForm(createEmptyTransactionState(currentItem?.vendorId ?? ''));
    void loadTransactions(selectedItemId);
  }, [inventoryItems, selectedItemId]);

  const categories = useMemo(
    () =>
      Array.from(new Set(inventoryItems.map((item) => item.category).filter((value) => value.trim())))
        .sort((left, right) => left.localeCompare(right)),
    [inventoryItems]
  );

  const filteredItems = useMemo(() => {
    const normalizedSearchTerm = normalizeSearch(search);

    return inventoryItems.filter((item) => {
      const isArchived = Boolean(item.archivedAt) || !item.isActive;
      if (!showArchived && isArchived) {
        return false;
      }

      if (lowStockOnly && item.stockStatus !== 'low_stock') {
        return false;
      }

      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }

      if (normalizedSearchTerm.length > 0) {
        const haystack = [
          item.itemName,
          item.itemCode,
          item.category,
          item.unitOfMeasure,
          item.storageLocation,
          item.description,
          item.vendor?.vendorName,
          item.vendor?.vendorCode
        ]
          .map(normalizeMaybeText)
          .join(' ');

        if (!haystack.includes(normalizedSearchTerm)) {
          return false;
        }
      }

      return true;
    });
  }, [categoryFilter, inventoryItems, lowStockOnly, search, showArchived]);

  const selectedItem = useMemo(
    () => inventoryItems.find((item) => item.id === selectedItemId) ?? null,
    [inventoryItems, selectedItemId]
  );

  const activeVendorOptions = useMemo(
    () =>
      vendors.filter((vendor) => vendor.isActive && !vendor.archivedAt).sort((left, right) =>
        left.vendorName.localeCompare(right.vendorName)
      ),
    [vendors]
  );

  const totalCount = inventoryItems.length;
  const activeCount = inventoryItems.filter((item) => !item.archivedAt && item.isActive).length;
  const lowStockCount = inventoryItems.filter(
    (item) => !item.archivedAt && item.isActive && item.stockStatus === 'low_stock'
  ).length;
  const archivedCount = inventoryItems.filter((item) => Boolean(item.archivedAt) || !item.isActive).length;
  const canRecordOpeningBalance = Boolean(
    selectedItem && selectedItem.currentQuantity === 0 && transactions.length === 0
  );

  const hasFilters =
    search.trim().length > 0 || categoryFilter !== 'all' || showArchived || lowStockOnly;

  const emptyMessage = hasFilters
    ? 'No inventory items match the current filters.'
    : 'No inventory items have been added yet.';

  const resetForm = () => {
    setFormOpen(false);
    setEditingItemId(null);
    setFormMode('create');
    setFormState(createEmptyFormState());
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setSelectedItemId(null);
    setEditingItemId(null);
    setFormMode('create');
    setFormState(createEmptyFormState());
    setFormOpen(true);
  };

  const openEditDrawer = (item: InventoryItem) => {
    setStatusMessage(null);
    setError(null);
    if (item.archivedAt || !item.isActive) {
      setError('Archived inventory items are read-only. Restore the item before editing.');
      return;
    }

    setSelectedItemId(null);
    setEditingItemId(item.id);
    setFormMode('edit');
    setFormState(buildFormStateFromItem(item));
    setFormOpen(true);
  };

  const upsertInventoryItem = (nextItem: InventoryItem) => {
    setInventoryItems((current) => {
      const index = current.findIndex((item) => item.id === nextItem.id);
      if (index === -1) {
        return [nextItem, ...current];
      }

      const nextItems = [...current];
      nextItems[index] = nextItem;
      return nextItems;
    });
  };

  const saveInventoryItem = () => {
    setStatusMessage(null);
    setError(null);

    let minimumThreshold: number;
    let reorderQuantity: number | undefined;
    let openingQuantity: number | undefined;

    try {
      const itemName = normalizeField(formState.itemName);
      const itemCode = normalizeField(formState.itemCode);
      const category = normalizeField(formState.category);
      const unitOfMeasure = normalizeField(formState.unitOfMeasure);

      if (!itemName) {
        throw new Error('Item name is required.');
      }
      if (!itemCode) {
        throw new Error('Item code is required.');
      }
      if (!category) {
        throw new Error('Category is required.');
      }
      if (!unitOfMeasure) {
        throw new Error('Unit of measure is required.');
      }

      minimumThreshold = parseRequiredInteger(formState.minimumThreshold, 'Minimum threshold');
      reorderQuantity = parseOptionalInteger(formState.reorderQuantity, 'Reorder quantity');
      const operationMode = formMode;
      const operationEditingItemId = editingItemId;

      openingQuantity = operationMode === 'create'
        ? parseOptionalInteger(formState.openingQuantity, 'Opening quantity')
        : undefined;

      setSaving(true);

      const payload: Record<string, unknown> = {
        itemName,
        itemCode,
        category,
        unitOfMeasure,
        minimumThreshold,
        reorderQuantity:
          reorderQuantity === undefined ? null : reorderQuantity,
        storageLocation: normalizeField(formState.storageLocation) || null,
        vendorId: formState.vendorId.trim().length > 0 ? formState.vendorId.trim() : null,
        description: normalizeField(formState.description) || null
      };

      if (operationMode === 'create') {
        payload.openingQuantity = openingQuantity === undefined ? null : openingQuantity;
        payload.openingNotes = normalizeField(formState.openingNotes) || null;
      }

      void (async () => {
        try {
          const response = operationMode === 'edit' && operationEditingItemId
            ? await requestJson<{ inventoryItem: InventoryItem }>(
                `/api/tenant/inventory/${operationEditingItemId}`,
                {
                  method: 'PATCH',
                  body: JSON.stringify(payload)
                }
              )
            : await requestJson<{ inventoryItem: InventoryItem }>('/api/tenant/inventory', {
                method: 'POST',
                body: JSON.stringify(payload)
              });

          upsertInventoryItem(response.inventoryItem);
          resetForm();
          setStatusMessage(operationMode === 'edit' ? 'Inventory item updated.' : 'Inventory item created.');
          await loadInventoryItems({ silent: true });
        } catch (saveError) {
          setError(saveError instanceof Error ? saveError.message : 'Unable to save inventory item');
        } finally {
          setSaving(false);
        }
      })();
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Unable to save inventory item');
    }
  };

  const archiveInventoryItem = () => {
    if (!archiveTarget) {
      return;
    }

    const target = archiveTarget;
    setStatusMessage(null);
    setError(null);
    setSaving(true);

    void (async () => {
      try {
        const response = await requestJson<{ inventoryItem: InventoryItem }>(
          `/api/tenant/inventory/${target.id}`,
          {
            method: 'DELETE'
          }
        );
        upsertInventoryItem(response.inventoryItem);
        setStatusMessage('Inventory item archived.');
        setArchiveTarget(null);
        await loadInventoryItems({ silent: true });
      } catch (archiveError) {
        setError(archiveError instanceof Error ? archiveError.message : 'Unable to archive inventory item');
      } finally {
        setSaving(false);
      }
    })();
  };

  const restoreInventoryItem = (item: InventoryItem) => {
    setStatusMessage(null);
    setError(null);
    setSaving(true);

    void (async () => {
      try {
        const response = await requestJson<{ inventoryItem: InventoryItem }>(
          `/api/tenant/inventory/${item.id}/restore`,
          {
            method: 'POST'
          }
        );
        upsertInventoryItem(response.inventoryItem);
        setStatusMessage('Inventory item restored.');
        await loadInventoryItems({ silent: true });
      } catch (restoreError) {
        setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore inventory item');
      } finally {
        setSaving(false);
      }
    })();
  };

  const projectedTransactionBalance = useMemo(() => {
    if (!selectedItem) {
      return null;
    }

    const trimmedQuantity = transactionForm.quantity.trim();
    if (!trimmedQuantity) {
      return selectedItem.currentQuantity;
    }

    const quantity = Number(trimmedQuantity.replace(/[, ]/g, ''));
    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
      return null;
    }

    const delta = transactionTypeDeltaMap[transactionForm.transactionType] * quantity;
    if (transactionForm.transactionType === 'opening_balance') {
      return quantity;
    }

    return selectedItem.currentQuantity + delta;
  }, [selectedItem, transactionForm.quantity, transactionForm.transactionType]);

  const saveInventoryTransaction = () => {
    if (!selectedItem) {
      setTransactionsError('Select an inventory item first.');
      return;
    }

    if (selectedItem.archivedAt || !selectedItem.isActive) {
      setTransactionsError('Archived inventory items cannot receive new transactions.');
      return;
    }

    const transactionType = transactionForm.transactionType;
    const quantity = parseOptionalInteger(transactionForm.quantity, 'Quantity');
    if (quantity === undefined || quantity <= 0) {
      setTransactionsError('Quantity is required and must be greater than zero.');
      return;
    }

    const notes = normalizeField(transactionForm.notes);
    if (
      (transactionType === 'adjustment_in' ||
        transactionType === 'adjustment_out' ||
        transactionType === 'damaged') &&
      !notes
    ) {
      setTransactionsError('Notes are required for adjustment and damaged transactions.');
      return;
    }

    const referenceType = normalizeField(transactionForm.referenceType);
    const referenceId = normalizeField(transactionForm.referenceId);
    if ((referenceType && !referenceId) || (!referenceType && referenceId)) {
      setTransactionsError('Reference type and reference ID must be entered together.');
      return;
    }

    setTransactionSaving(true);
    setTransactionsError(null);
    setTransactionsMessage(null);

    void (async () => {
      try {
        const response = await requestJson<{ transaction: InventoryTransaction; inventoryItem: InventoryItem }>(
          `/api/tenant/inventory/${selectedItem.id}/transactions`,
          {
            method: 'POST',
            body: JSON.stringify({
              transactionType,
              quantity,
              transactionDate: transactionForm.transactionDate,
              notes: notes || null,
              vendorId: transactionForm.vendorId.trim().length > 0 ? transactionForm.vendorId.trim() : null,
              referenceType: referenceType || null,
              referenceId: referenceId || null
            })
          }
        );

        setInventoryItems((current) =>
          current.map((item) => (item.id === response.inventoryItem.id ? response.inventoryItem : item))
        );
        setSelectedItemId(response.inventoryItem.id);
        setTransactions((current) => [response.transaction, ...current]);
        setTransactionsMessage('Transaction recorded.');
        setTransactionForm(createEmptyTransactionState(response.inventoryItem.vendorId ?? ''));
        await loadTransactions(response.inventoryItem.id);
      } catch (saveError) {
        setTransactionsError(saveError instanceof Error ? saveError.message : 'Unable to save transaction');
      } finally {
        setTransactionSaving(false);
      }
    })();
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Total items"
          value={totalCount}
          hint="All inventory master records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active items"
          value={activeCount}
          hint="Visible for normal stock operations."
          tone="success"
        />
        <StatCard
          label="Low stock"
          value={lowStockCount}
          hint="Items at or below their minimum threshold."
          tone="warning"
        />
        <StatCard
          label="Archived"
          value={archivedCount}
          hint="Kept for historical lookups and audit trails."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Inventory master record"
        description="Search, filter, and inspect quantity-based stock items without mixing them into asset lifecycle flows."
        descriptionDisplay="popover"
        actions={
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={openCreateDrawer}
              className="btn-secondary"
            >
              Add item
            </button>
            <button
              type="button"
              onClick={() => void loadInventoryItems()}
              disabled={refreshing}
              className="btn-primary"
            >
              {refreshing ? 'Refreshing...' : 'Refresh inventory'}
            </button>
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_14rem_14rem_14rem]">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Search
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
              className="control-input"
              placeholder="Search by item name, code, vendor, storage, or category"
            />
          </label>

          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Category
            <select
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
              }}
              className="control-input"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Archived records
            <select
              value={showArchived ? 'include' : 'active-only'}
              onChange={(event) => {
                setShowArchived(event.target.value === 'include');
              }}
              className="control-input"
            >
              <option value="active-only">Active only</option>
              <option value="include">Include archived</option>
            </select>
          </label>

          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Stock filter
            <select
              value={lowStockOnly ? 'low-stock' : 'all-stock'}
              onChange={(event) => {
                setLowStockOnly(event.target.value === 'low-stock');
              }}
              className="control-input"
            >
              <option value="all-stock">All stock</option>
              <option value="low-stock">Low stock only</option>
            </select>
          </label>
        </div>

        <div className="mt-4 rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
          Showing {formatNumber(filteredItems.length)} of {formatNumber(totalCount)} items
          {showArchived ? '' : ' | archived items are hidden'}
        </div>

        <div className="table-shell mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Unit</th>
                <th className="px-4 py-3 font-semibold">Current qty</th>
                <th className="px-4 py-3 font-semibold">Minimum</th>
                <th className="px-4 py-3 font-semibold">Stock status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-[color:var(--text-muted)]">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-900">{item.itemName}</div>
                      <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {item.storageLocation ?? 'No storage location'}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-slate-700">{item.itemCode}</td>
                    <td className="px-4 py-4 text-slate-700">{item.category}</td>
                    <td className="px-4 py-4 text-slate-700">{item.unitOfMeasure}</td>
                    <td className="px-4 py-4 text-slate-700">{formatNumber(item.currentQuantity)}</td>
                    <td className="px-4 py-4 text-slate-700">{formatNumber(item.minimumThreshold)}</td>
                    <td className="px-4 py-4">
                      <div className="space-y-2">
                        <span className={`status-pill-${getStockTone(item)}`}>{getStockLabel(item)}</span>
                        <p className="text-xs text-[color:var(--text-muted)]">{getStockHint(item)}</p>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItemId(item.id);
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          Details
                        </button>
                        {item.archivedAt || !item.isActive ? (
                          <button
                            type="button"
                            onClick={() => {
                              restoreInventoryItem(item);
                            }}
                            disabled={saving}
                            className="btn-primary !rounded-full !px-4 !py-2"
                          >
                            Restore
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                openEditDrawer(item);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setArchiveTarget(item);
                              }}
                              disabled={saving}
                              className="btn-accent !rounded-full !px-4 !py-2"
                            >
                              Archive
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {selectedItem ? (
        <>
          <button
            type="button"
            aria-label="Close inventory detail drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              setSelectedItemId(null);
            }}
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-5xl overflow-y-auto border-r bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Inventory item</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {selectedItem.itemName}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Quantity movements, movement history, and item maintenance all live here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedItemId(null);
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <div className="space-y-4">
                <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Stock status
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className={`status-pill-${getStockTone(selectedItem)}`}>{getStockLabel(selectedItem)}</span>
                    <span className="text-sm text-[color:var(--text-muted)]">{getStockHint(selectedItem)}</span>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-white p-3">
                      <div className="text-xs text-[color:var(--text-soft)]">Current qty</div>
                      <div className="mt-1 text-lg font-semibold text-slate-900">
                        {formatNumber(selectedItem.currentQuantity)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white p-3">
                      <div className="text-xs text-[color:var(--text-soft)]">Minimum</div>
                      <div className="mt-1 text-lg font-semibold text-slate-900">
                        {formatNumber(selectedItem.minimumThreshold)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white p-3">
                      <div className="text-xs text-[color:var(--text-soft)]">Reorder</div>
                      <div className="mt-1 text-lg font-semibold text-slate-900">
                        {selectedItem.reorderQuantity === null
                          ? 'Not set'
                          : formatNumber(selectedItem.reorderQuantity)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white p-3">
                      <div className="text-xs text-[color:var(--text-soft)]">Unit</div>
                      <div className="mt-1 text-lg font-semibold text-slate-900">
                        {selectedItem.unitOfMeasure}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Master data
                  </p>
                  <dl className="mt-4 space-y-4 text-sm">
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[color:var(--text-soft)]">Item code</dt>
                      <dd className="text-right font-medium text-slate-900">{selectedItem.itemCode}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[color:var(--text-soft)]">Category</dt>
                      <dd className="text-right font-medium text-slate-900">{selectedItem.category}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[color:var(--text-soft)]">Vendor</dt>
                      <dd className="max-w-[60%] text-right font-medium text-slate-900">
                        {getVendorLabel(selectedItem.vendor)}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[color:var(--text-soft)]">Storage</dt>
                      <dd className="max-w-[60%] text-right font-medium text-slate-900">
                        {selectedItem.storageLocation ?? 'Not set'}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[color:var(--text-soft)]">Created</dt>
                      <dd className="text-right font-medium text-slate-900">
                        {formatDateTime(selectedItem.createdAt)}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[color:var(--text-soft)]">Updated</dt>
                      <dd className="text-right font-medium text-slate-900">
                        {formatDateTime(selectedItem.updatedAt)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Notes
                  </p>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    {selectedItem.description ?? 'No additional inventory notes recorded yet.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 p-4 text-sm text-[color:var(--text-muted)]">
                  {selectedItem.archivedAt || !selectedItem.isActive
                    ? 'This item is archived. History remains visible, but new stock transactions are blocked until restore.'
                    : 'Stock changes are recorded through transactions so the movement history stays append-only.'}
                </div>

                <div className="flex flex-wrap gap-3">
                  {!selectedItem.archivedAt && selectedItem.isActive ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          openEditDrawer(selectedItem);
                        }}
                        className="btn-secondary"
                      >
                        Edit item
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setArchiveTarget(selectedItem);
                        }}
                        disabled={saving}
                        className="btn-accent"
                      >
                        Archive item
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        restoreInventoryItem(selectedItem);
                      }}
                      disabled={saving}
                      className="btn-primary"
                    >
                      Restore item
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItemId(null);
                    }}
                    className="btn-secondary"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl border border-[color:var(--border)] bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="section-label">Transactions</p>
                      <h3 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
                        Record stock movement
                      </h3>
                      <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                        Use this form to capture stock in, stock out, adjustments, damaged items, and returns.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm">
                      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Projected balance
                      </div>
                      <div className="mt-1 text-xl font-semibold text-slate-900">
                        {projectedTransactionBalance === null
                          ? 'Enter quantity'
                          : formatNumber(projectedTransactionBalance)}
                      </div>
                    </div>
                  </div>

                  {transactionsMessage ? (
                    <p className="feedback-success mt-4">{transactionsMessage}</p>
                  ) : null}
                  {transactionsError ? <p className="feedback-error mt-4">{transactionsError}</p> : null}

                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <span className="inline-flex items-center gap-2">
                        <FormLabel required>Transaction type</FormLabel>
                        <InfoPopover
                          label="Show transaction type help"
                          content={
                            <div className="space-y-2 text-sm leading-6">
                              <p>
                                Opening balance seeds the very first stock quantity for an item. It is
                                only allowed before any other stock movement exists.
                              </p>
                              <p>Stock in adds quantity to stock.</p>
                              <p>Stock out subtracts quantity from stock.</p>
                              <p>Adjustment in adds quantity when you are correcting stock upward.</p>
                              <p>Adjustment out subtracts quantity when you are correcting stock downward.</p>
                              <p>
                                Damaged subtracts quantity because broken or lost stock is removed from
                                usable inventory.
                              </p>
                              <p>Returned adds quantity back into stock.</p>
                            </div>
                          }
                        />
                      </span>
                      <select
                        value={transactionForm.transactionType}
                        onChange={(event) => {
                          const nextType = event.target.value as InventoryTransactionType;
                          setTransactionForm((current) => ({ ...current, transactionType: nextType }));
                        }}
                        disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                        className="control-input"
                      >
                        {transactionTypeOptions.map((type) => (
                          <option
                            key={type}
                            value={type}
                            disabled={type === 'opening_balance' && !canRecordOpeningBalance}
                          >
                            {transactionTypeLabelMap[type]}
                          </option>
                        ))}
                      </select>
                      {transactionForm.transactionType === 'opening_balance' && !canRecordOpeningBalance ? (
                        <span className="text-xs text-amber-700">
                          Opening balance is only available before any other stock movement exists.
                        </span>
                      ) : null}
                    </label>

                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Quantity</FormLabel>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={transactionForm.quantity}
                        onChange={(event) => {
                          setTransactionForm((current) => ({ ...current, quantity: event.target.value }));
                        }}
                        disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                        className="control-input"
                        placeholder="10"
                      />
                    </label>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Date and time</FormLabel>
                      <input
                        type="datetime-local"
                        value={transactionForm.transactionDate}
                        onChange={(event) => {
                          setTransactionForm((current) => ({
                            ...current,
                            transactionDate: event.target.value
                          }));
                        }}
                        disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                        className="control-input"
                        placeholder={dateTimeHint}
                      />
                      <DateInputAssist
                        mode="datetime"
                        value={transactionForm.transactionDate}
                        settings={dateDisplaySettings}
                      />
                    </label>

                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Vendor
                      <select
                        value={transactionForm.vendorId}
                        onChange={(event) => {
                          setTransactionForm((current) => ({
                            ...current,
                            vendorId: event.target.value
                          }));
                        }}
                        disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                        className="control-input"
                      >
                        <option value="">No vendor linked</option>
                        {activeVendorOptions.map((vendor) => (
                          <option key={vendor.id} value={vendor.id}>
                            {vendor.vendorCode ? `${vendor.vendorName} (${vendor.vendorCode})` : vendor.vendorName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Notes
                      <textarea
                        value={transactionForm.notes}
                        onChange={(event) => {
                          setTransactionForm((current) => ({ ...current, notes: event.target.value }));
                        }}
                        disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                        className="control-input min-h-24"
                        placeholder="Optional, required for adjustments and damaged stock."
                      />
                    </label>

                    <div className="space-y-4">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Reference type
                        <input
                          value={transactionForm.referenceType}
                          onChange={(event) => {
                            setTransactionForm((current) => ({
                              ...current,
                              referenceType: event.target.value
                            }));
                          }}
                          disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                          className="control-input"
                          placeholder="purchase_order"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Reference ID
                        <input
                          value={transactionForm.referenceId}
                          onChange={(event) => {
                            setTransactionForm((current) => ({
                              ...current,
                              referenceId: event.target.value
                            }));
                          }}
                          disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                          className="control-input"
                          placeholder="PO-2026-001"
                        />
                      </label>
                    </div>
                  </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                      type="button"
                      onClick={() => {
                        saveInventoryTransaction();
                      }}
                      disabled={selectedItem.archivedAt !== null || !selectedItem.isActive || transactionSaving}
                      className="btn-primary"
                    >
                      {transactionSaving ? 'Saving...' : 'Record transaction'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTransactionForm(createEmptyTransactionState(selectedItem.vendorId ?? ''));
                        setTransactionsMessage(null);
                        setTransactionsError(null);
                      }}
                      disabled={transactionSaving}
                      className="btn-secondary"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>

              <div className="xl:col-span-2">
                <div className="rounded-3xl border border-[color:var(--border)] bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="section-label">Movement history</p>
                      <h3 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
                        Append-only transaction log
                      </h3>
                    </div>
                    <div className="text-sm text-[color:var(--text-muted)]">
                      {transactionsLoading ? 'Loading history...' : `${formatNumber(transactions.length)} records`}
                    </div>
                  </div>

                  {transactionsLoading ? (
                    <p className="mt-4 text-sm text-[color:var(--text-muted)]">Loading transaction history...</p>
                  ) : transactionsError ? (
                    <p className="feedback-error mt-4">{transactionsError}</p>
                  ) : transactions.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-6 text-sm text-[color:var(--text-muted)]">
                      No transactions recorded yet for this item.
                    </div>
                  ) : (
                    <div className="table-shell mt-4 overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Date</th>
                            <th className="px-4 py-3 font-semibold">Type</th>
                            <th className="px-4 py-3 font-semibold">Qty</th>
                            <th className="px-4 py-3 font-semibold">Balance</th>
                            <th className="px-4 py-3 font-semibold">Notes</th>
                            <th className="px-4 py-3 font-semibold">Vendor</th>
                            <th className="px-4 py-3 font-semibold">Actor</th>
                            <th className="px-4 py-3 font-semibold">Ref</th>
                          </tr>
                        </thead>
                        <tbody>
                          {transactions.map((transaction) => (
                            <tr key={transaction.id} className="border-t border-[color:var(--border)]">
                              <td className="px-4 py-4 text-slate-700">
                                <div className="font-medium text-slate-900">
                                  {formatDateTime(transaction.transactionDate)}
                                </div>
                                <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                                  Created {formatDateTime(transaction.createdAt)}
                                </div>
                              </td>
                              <td className="px-4 py-4">
                                <span className={`status-pill-${transactionTypeToneMap[transaction.transactionType]}`}>
                                  {transactionTypeLabelMap[transaction.transactionType]}
                                </span>
                              </td>
                              <td className="px-4 py-4 text-slate-700">
                                <span className="font-medium text-slate-900">{formatTransactionQuantity(transaction)}</span>
                              </td>
                              <td className="px-4 py-4 text-slate-700">{formatNumber(transaction.balanceAfter)}</td>
                              <td className="px-4 py-4 text-slate-700">
                                {transaction.notes ?? '—'}
                              </td>
                              <td className="px-4 py-4 text-slate-700">
                                {transaction.vendor ? getVendorLabel(transaction.vendor) : '—'}
                              </td>
                              <td className="px-4 py-4 text-slate-700">
                                <div className="font-medium text-slate-900">
                                  {transaction.actorMembership.user.displayName}
                                </div>
                                <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                                  {transaction.actorMembership.user.email}
                                </div>
                              </td>
                              <td className="px-4 py-4 text-slate-700">
                                <div>{transaction.referenceType ?? '—'}</div>
                                <div className="mt-1 text-xs text-[color:var(--text-muted)]">
                                  {transaction.referenceId ?? '—'}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {formOpen ? (
        <>
          <button
            type="button"
            aria-label="Close inventory item drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-3xl overflow-y-auto border-r bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Inventory master</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {formMode === 'edit' ? 'Edit item' : 'Add item'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Keep item metadata tenant-scoped. Opening stock is captured here as an auditable
                  opening balance transaction when creating a new item.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            {vendorLoading ? (
              <p className="mt-4 text-sm text-[color:var(--text-muted)]">Loading vendors...</p>
            ) : null}

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Item name</FormLabel>
                  <input
                    value={formState.itemName}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, itemName: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="Notebook A5"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Item code</FormLabel>
                  <input
                    value={formState.itemCode}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, itemCode: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="NBK-A5-001"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Category</FormLabel>
                  <input
                    value={formState.category}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, category: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="Stationery"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Unit of measure</FormLabel>
                  <input
                    value={formState.unitOfMeasure}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, unitOfMeasure: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="pcs"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Minimum threshold</FormLabel>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={formState.minimumThreshold}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, minimumThreshold: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="10"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Reorder quantity
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={formState.reorderQuantity}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, reorderQuantity: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="25"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Storage location
                  <input
                    value={formState.storageLocation}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, storageLocation: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="Main store room"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Vendor
                  <select
                    value={formState.vendorId}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, vendorId: event.target.value }));
                    }}
                    className="control-input"
                  >
                    <option value="">No vendor linked</option>
                    {activeVendorOptions.map((vendor) => (
                      <option key={vendor.id} value={vendor.id}>
                        {vendor.vendorCode ? `${vendor.vendorName} (${vendor.vendorCode})` : vendor.vendorName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={formState.description}
                  onChange={(event) => {
                    setFormState((current) => ({ ...current, description: event.target.value }));
                  }}
                  className="control-input min-h-24"
                  placeholder="Optional notes about the item."
                />
              </label>

              {formMode === 'create' ? (
                <div className="rounded-3xl border border-[color:var(--border)] bg-slate-50 p-5">
                  <p className="section-label">Opening stock</p>
                  <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                    If you want to seed stock on create, this writes an opening balance transaction instead
                    of mutating quantity directly.
                  </p>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Opening quantity
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={formState.openingQuantity}
                        onChange={(event) => {
                          setFormState((current) => ({ ...current, openingQuantity: event.target.value }));
                        }}
                        className="control-input"
                        placeholder="0"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Opening notes
                      <input
                        value={formState.openingNotes}
                        onChange={(event) => {
                          setFormState((current) => ({ ...current, openingNotes: event.target.value }));
                        }}
                        className="control-input"
                        placeholder="Optional opening balance notes"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="rounded-3xl border border-[color:var(--border)] bg-slate-50 px-5 py-4 text-sm text-[color:var(--text-muted)]">
                  Opening stock is only captured on create. To seed or correct stock, use the transaction flow
                  in the next stage.
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    saveInventoryItem();
                  }}
                  disabled={saving}
                  className="btn-primary"
                >
                  {saving ? 'Saving...' : formMode === 'edit' ? 'Update item' : 'Create item'}
                </button>
                <button type="button" onClick={resetForm} disabled={saving} className="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive inventory item"
        message={
          archiveTarget ? (
            <>
              This will archive <strong className="text-slate-900">{archiveTarget.itemName}</strong>. Archived
              items stay visible in history but cannot receive new transactions until restored.
            </>
          ) : (
            ''
          )
        }
        confirmLabel={saving ? 'Archiving...' : 'Archive item'}
        confirmButtonClassName="btn-primary"
        pending={saving}
        onConfirm={archiveInventoryItem}
        onCancel={() => {
          setArchiveTarget(null);
        }}
      />
    </div>
  );
}
