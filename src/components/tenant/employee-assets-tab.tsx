'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';

type AssetImage = {
  id: string;
  fileName: string;
  fileUrl: string;
};

type EmployeeAssetAllocation = {
  id: string;
  assetId: string;
  employeeId: string;
  allocationDate: string;
  expectedReturnDate: string | null;
  actualReturnDate: string | null;
  status: 'active' | 'returned' | 'replaced' | 'cancelled';
  notes: string | null;
  asset: {
    id: string;
    assetName: string;
    assetCategory: string;
    assetCode: string;
    serialNumber: string | null;
    status:
      | 'in_use'
      | 'returned'
      | 'in_storage'
      | 'not_in_use'
      | 'inventory'
      | 'faulty'
      | 'available'
      | 'allocated'
      | 'under_maintenance'
      | 'retired'
      | 'disposed'
      | 'archived';
    images: AssetImage[];
  } | null;
};

type AssetOption = {
  id: string;
  assetName: string;
  assetCategory: string;
  assetCode: string;
  status:
    | 'in_use'
    | 'returned'
    | 'in_storage'
    | 'not_in_use'
    | 'inventory'
    | 'faulty'
    | 'available'
    | 'allocated'
    | 'under_maintenance'
    | 'retired'
    | 'disposed'
    | 'archived';
};

const ALLOCATION_READY_STATUSES = new Set([
  'available',
  'inventory',
  'in_storage',
  'not_in_use',
  'returned'
]);

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }
  return data as T;
};

type EmployeeAssetsTabProps = {
  employeeId: string;
};

type EmployeeAssetsTabCache = {
  loaded: boolean;
  allocations: EmployeeAssetAllocation[];
  history: EmployeeAssetAllocation[];
  assetOptions: AssetOption[];
  selectedAssetId: string;
  allocationDate: string;
  expectedReturnDate: string;
  notes: string;
  replaceAllocationId: string | null;
  replaceAssetId: string;
  replaceNotes: string;
  showAllocateForm: boolean;
};

const employeeAssetsTabCache = new Map<string, EmployeeAssetsTabCache>();

export function EmployeeAssetsTab({ employeeId }: EmployeeAssetsTabProps) {
  const cachedState = employeeAssetsTabCache.get(employeeId);
  const [loaded, setLoaded] = useState(() => cachedState?.loaded ?? false);
  const [allocations, setAllocations] = useState<EmployeeAssetAllocation[]>(
    () => cachedState?.allocations ?? []
  );
  const [history, setHistory] = useState<EmployeeAssetAllocation[]>(
    () => cachedState?.history ?? []
  );
  const [assetOptions, setAssetOptions] = useState<AssetOption[]>(
    () => cachedState?.assetOptions ?? []
  );
  const [selectedAssetId, setSelectedAssetId] = useState(
    () => cachedState?.selectedAssetId ?? ''
  );
  const [allocationDate, setAllocationDate] = useState(
    () => cachedState?.allocationDate ?? new Date().toISOString().slice(0, 10)
  );
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    () => cachedState?.expectedReturnDate ?? ''
  );
  const [notes, setNotes] = useState(() => cachedState?.notes ?? '');
  const [replaceAllocationId, setReplaceAllocationId] = useState<string | null>(
    () => cachedState?.replaceAllocationId ?? null
  );
  const [replaceAssetId, setReplaceAssetId] = useState(
    () => cachedState?.replaceAssetId ?? ''
  );
  const [replaceNotes, setReplaceNotes] = useState(() => cachedState?.replaceNotes ?? '');
  const [showAllocateForm, setShowAllocateForm] = useState(
    () => cachedState?.showAllocateForm ?? false
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sectionContentClass = pending
    ? 'pointer-events-none opacity-45 transition-opacity duration-150'
    : 'transition-opacity duration-150';

  const sectionOverlay = pending ? (
    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-[1.25rem] bg-white/60 backdrop-blur-[1px]">
      <div className="flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-medium text-[color:var(--text-muted)] shadow-sm">
        <span
          className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--brand)] border-r-transparent"
          aria-hidden="true"
        />
        Processing...
      </div>
    </div>
  ) : null;

  const loadData = useCallback(() => {
    startTransition(async () => {
      setError(null);
      try {
        const [allocationResponse, historyResponse, availableResponse, inventoryResponse, inStorageResponse, notInUseResponse, returnedResponse] = await Promise.all([
          requestJson<{ allocations: EmployeeAssetAllocation[] }>(
            `/api/tenant/employees/${employeeId}/assets`
          ),
          requestJson<{ allocations: EmployeeAssetAllocation[] }>(
            `/api/tenant/employees/${employeeId}/assets/history`
          ),
          requestJson<{ assets: AssetOption[] }>(
            '/api/tenant/assets?status=available&page=1&pageSize=100&sortBy=assetName&sortDirection=asc'
          ),
          requestJson<{ assets: AssetOption[] }>(
            '/api/tenant/assets?status=inventory&page=1&pageSize=100&sortBy=assetName&sortDirection=asc'
          ),
          requestJson<{ assets: AssetOption[] }>(
            '/api/tenant/assets?status=in_storage&page=1&pageSize=100&sortBy=assetName&sortDirection=asc'
          ),
          requestJson<{ assets: AssetOption[] }>(
            '/api/tenant/assets?status=not_in_use&page=1&pageSize=100&sortBy=assetName&sortDirection=asc'
          ),
          requestJson<{ assets: AssetOption[] }>(
            '/api/tenant/assets?status=returned&page=1&pageSize=100&sortBy=assetName&sortDirection=asc'
          )
        ]);

        setAllocations(allocationResponse.allocations);
        setHistory(historyResponse.allocations);
        const merged = [
          ...availableResponse.assets,
          ...inventoryResponse.assets,
          ...inStorageResponse.assets,
          ...notInUseResponse.assets,
          ...returnedResponse.assets
        ];
        const deduped = Array.from(new Map(merged.map((asset) => [asset.id, asset])).values());
        setAssetOptions(deduped);
        setLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load employee assets');
      }
    });
  }, [employeeId, startTransition]);

  useEffect(() => {
    if (!loaded) {
      loadData();
    }
  }, [loadData, loaded]);

  useEffect(() => {
    employeeAssetsTabCache.set(employeeId, {
      loaded,
      allocations,
      history,
      assetOptions,
      selectedAssetId,
      allocationDate,
      expectedReturnDate,
      notes,
      replaceAllocationId,
      replaceAssetId,
      replaceNotes,
      showAllocateForm
    });
  }, [
    allocationDate,
    allocations,
    assetOptions,
    employeeId,
    expectedReturnDate,
    history,
    loaded,
    notes,
    replaceAllocationId,
    replaceAssetId,
    replaceNotes,
    selectedAssetId,
    showAllocateForm
  ]);

  const allocateAsset = () => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ allocation: EmployeeAssetAllocation }>(
          `/api/tenant/employees/${employeeId}/assets/allocate`,
          {
            method: 'POST',
            body: JSON.stringify({
              assetId: selectedAssetId,
              allocationDate: allocationDate ? new Date(allocationDate).toISOString() : null,
              expectedReturnDate: expectedReturnDate
                ? new Date(expectedReturnDate).toISOString()
                : null,
              notes: notes || null
            })
          }
        );

        setShowAllocateForm(false);
        setSelectedAssetId('');
        setAllocationDate(new Date().toISOString().slice(0, 10));
        setExpectedReturnDate('');
        setNotes('');
        setStatusMessage('Asset allocated.');
        loadData();
      } catch (allocateError) {
        setError(allocateError instanceof Error ? allocateError.message : 'Unable to allocate asset');
      }
    });
  };

  const deallocateAsset = (allocationId: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ allocation: EmployeeAssetAllocation }>(
          `/api/tenant/employees/${employeeId}/assets/deallocate`,
          {
            method: 'POST',
            body: JSON.stringify({
              allocationId
            })
          }
        );
        setStatusMessage('Asset deallocated.');
        loadData();
      } catch (deallocateError) {
        setError(
          deallocateError instanceof Error ? deallocateError.message : 'Unable to deallocate asset'
        );
      }
    });
  };

  const replaceAsset = () => {
    if (!replaceAllocationId) {
      return;
    }
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ allocation: EmployeeAssetAllocation }>(
          `/api/tenant/employees/${employeeId}/assets/replace`,
          {
            method: 'POST',
            body: JSON.stringify({
              allocationId: replaceAllocationId,
              replacementAssetId: replaceAssetId,
              allocationDate: new Date().toISOString(),
              notes: replaceNotes || null,
              previousAssetNextStatus: 'available'
            })
          }
        );

        setReplaceAllocationId(null);
        setReplaceAssetId('');
        setReplaceNotes('');
        setStatusMessage('Asset replaced.');
        loadData();
      } catch (replaceError) {
        setError(replaceError instanceof Error ? replaceError.message : 'Unable to replace asset');
      }
    });
  };

  const activeCount = allocations.length;
  const historyCount = history.length;
  const allocatableOptions = useMemo(
    () => assetOptions.filter((asset) => ALLOCATION_READY_STATUSES.has(asset.status)),
    [assetOptions]
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Active assets"
          value={activeCount}
          hint="Assets currently assigned to this employee."
          tone="brand"
        />
        <StatCard
          label="Allocation history"
          value={historyCount}
          hint="Total allocation records including returned and replaced."
          tone="neutral"
        />
        <StatCard
          label="Available inventory"
          value={allocatableOptions.length}
          hint="Assets available right now for allocation."
          tone="success"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Assigned assets"
        description="Allocate, replace, and deallocate assets for this employee."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                loadData();
              }}
              className="btn-secondary"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAllocateForm((current) => !current);
              }}
              className="btn-primary"
            >
              {showAllocateForm ? 'Close allocation' : 'Allocate asset'}
            </button>
          </div>
        }
      >
        <div className="relative">
          {sectionOverlay}
          <div className={`space-y-4 ${sectionContentClass}`}>
          {showAllocateForm ? (
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Asset
                  <select
                    value={selectedAssetId}
                    onChange={(event) => {
                      setSelectedAssetId(event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">Select allocation-ready asset</option>
                    {allocatableOptions.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.assetName} - {asset.assetCode} ({asset.status.replaceAll('_', ' ')})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Allocation date
                    <input
                      type="date"
                      value={allocationDate}
                      onChange={(event) => {
                        setAllocationDate(event.target.value);
                      }}
                      className="control-input"
                    />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Expected return date
                    <input
                      type="date"
                      value={expectedReturnDate}
                      onChange={(event) => {
                        setExpectedReturnDate(event.target.value);
                      }}
                      className="control-input"
                    />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                  Notes
                  <textarea
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                    }}
                    className="control-input min-h-20"
                    placeholder="Optional allocation notes"
                  />
                </label>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => {
                    allocateAsset();
                  }}
                  disabled={pending || !selectedAssetId}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Confirm allocation'}
                </button>
              </div>
            </div>
          ) : null}

          <div className="table-shell overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Asset</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Allocation</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {allocations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-[color:var(--text-muted)]">
                      No active assets assigned.
                    </td>
                  </tr>
                ) : (
                  allocations.map((allocation) => (
                    <tr key={allocation.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4">
                        <p className="font-medium text-slate-900">{allocation.asset?.assetName}</p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {allocation.asset?.assetCode}
                        </p>
                      </td>
                      <td className="px-4 py-4">{allocation.asset?.assetCategory ?? 'N/A'}</td>
                      <td className="px-4 py-4">
                        <p>{formatDisplayDate(allocation.allocationDate)}</p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          Return: {allocation.expectedReturnDate ? formatDisplayDate(allocation.expectedReturnDate) : 'Not set'}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="status-pill-brand">{allocation.status}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceAllocationId(allocation.id);
                              setReplaceAssetId('');
                              setReplaceNotes('');
                            }}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deallocateAsset(allocation.id);
                            }}
                            className="btn-accent !rounded-full !px-4 !py-2"
                          >
                            Deallocate
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      </SectionCard>

      {replaceAllocationId ? (
        <SectionCard
          title="Replace asset"
          description="Swap the current allocation with another available asset."
        >
          <div className="relative">
            {sectionOverlay}
            <div className={sectionContentClass}>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Replacement asset
                  <select
                    value={replaceAssetId}
                    onChange={(event) => {
                      setReplaceAssetId(event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">Select asset</option>
                    {allocatableOptions.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.assetName} - {asset.assetCode} ({asset.status.replaceAll('_', ' ')})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Notes
                  <textarea
                    value={replaceNotes}
                    onChange={(event) => {
                      setReplaceNotes(event.target.value);
                    }}
                    className="control-input min-h-20"
                    placeholder="Optional replacement notes"
                  />
                </label>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    replaceAsset();
                  }}
                  disabled={pending || !replaceAssetId}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Confirm replace'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplaceAllocationId(null);
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Asset allocation history"
        description="Historical timeline of all asset allocations for this employee."
      >
        <div className="relative">
          {sectionOverlay}
          <div className={`table-shell overflow-x-auto ${sectionContentClass}`}>
            <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Asset</th>
                <th className="px-4 py-3 font-semibold">Allocated</th>
                <th className="px-4 py-3 font-semibold">Returned</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No allocation history yet.
                  </td>
                </tr>
              ) : (
                history.map((allocation) => (
                  <tr key={allocation.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">{allocation.asset?.assetName}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {allocation.asset?.assetCode}
                      </p>
                    </td>
                    <td className="px-4 py-4">{formatDisplayDate(allocation.allocationDate)}</td>
                    <td className="px-4 py-4">
                      {allocation.actualReturnDate ? formatDisplayDate(allocation.actualReturnDate) : '-'}
                    </td>
                    <td className="px-4 py-4">
                      <span className="status-pill-neutral">{allocation.status}</span>
                    </td>
                    <td className="px-4 py-4">{allocation.notes ?? '-'}</td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
