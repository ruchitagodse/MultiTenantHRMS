'use client';

import Image from 'next/image';
import { useCallback, useDeferredValue, useEffect, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type AssetImage = {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
};

type Asset = {
  id: string;
  tenantId: string;
  assetName: string;
  assetCategory: string;
  assetCode: string;
  serialNumber: string | null;
  description: string | null;
  status: 'available' | 'allocated' | 'under_maintenance' | 'retired' | 'archived';
  procuredOn: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  currentAllocation: {
    id: string;
    allocationDate: string;
    employee: {
      id: string;
      displayName: string;
      email: string;
      employeeCode: string | null;
    };
  } | null;
  images: AssetImage[];
};

type AssetAllocationHistoryItem = {
  id: string;
  allocationDate: string;
  actualReturnDate: string | null;
  status: 'active' | 'returned' | 'replaced' | 'cancelled';
  notes: string | null;
  employee: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
  } | null;
};

type AssetsPageInfo = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type AssetsResponse = {
  assets: Asset[];
  pageInfo: AssetsPageInfo;
};

type AssetSummary = {
  total: number;
  available: number;
  allocated: number;
  archived: number;
};

type AssetMasterManagerProps = {
  initialResponse?: AssetsResponse | null;
};

type AssetFilterState = {
  status: 'all' | 'available' | 'allocated' | 'under_maintenance' | 'retired' | 'archived';
  search: string;
  sortBy: 'updatedAt' | 'assetName' | 'status';
  sortDirection: 'asc' | 'desc';
};

const DEFAULT_ASSET_FILTERS: AssetFilterState = {
  status: 'all',
  search: '',
  sortBy: 'updatedAt',
  sortDirection: 'desc'
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }
  return data as T;
};

const requestForm = async <T,>(
  input: RequestInfo,
  formData: FormData,
  method: 'POST' | 'PATCH'
): Promise<T> => {
  const response = await fetch(input, {
    method,
    body: formData,
    credentials: 'include'
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }
  return data as T;
};

const formatFileSize = (size: number) => {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export function AssetMasterManager({ initialResponse }: AssetMasterManagerProps) {
  const [assets, setAssets] = useState<Asset[]>(initialResponse?.assets ?? []);
  const [pageInfo, setPageInfo] = useState<AssetsPageInfo | null>(initialResponse?.pageInfo ?? null);
  const [summary, setSummary] = useState<AssetSummary>({
    total: initialResponse?.pageInfo.total ?? 0,
    available: 0,
    allocated: 0,
    archived: 0
  });
  const [filters, setFilters] = useState(DEFAULT_ASSET_FILTERS);
  const [draftFilters, setDraftFilters] = useState(DEFAULT_ASSET_FILTERS);
  const [page, setPage] = useState(initialResponse?.pageInfo.page ?? 1);
  const [pageSize] = useState(10);
  const [skipInitialLoad, setSkipInitialLoad] = useState(Boolean(initialResponse));
  const [showHelp, setShowHelp] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('');
  const [assetCode, setAssetCode] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'available' | 'allocated' | 'under_maintenance' | 'retired'>(
    'available'
  );
  const [procuredOn, setProcuredOn] = useState('');
  const [newImages, setNewImages] = useState<File[]>([]);
  const [newImagePreviews, setNewImagePreviews] = useState<
    Array<{
      id: string;
      url: string;
      name: string;
      size: number;
    }>
  >([]);
  const [existingImages, setExistingImages] = useState<
    Array<AssetImage & { markedForRemoval: boolean }>
  >([]);
  const deferredSearch = useDeferredValue(filters.search);
  const [historyForAsset, setHistoryForAsset] = useState<Asset | null>(null);
  const [historyItems, setHistoryItems] = useState<AssetAllocationHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadAssets = useCallback((overrides?: {
    page?: number;
    status?: 'all' | 'available' | 'allocated' | 'under_maintenance' | 'retired' | 'archived';
    search?: string;
    sortBy?: 'updatedAt' | 'assetName' | 'status';
    sortDirection?: 'asc' | 'desc';
  }) => {
    const nextPage = overrides?.page ?? page;
    const nextStatus = overrides?.status ?? filters.status;
    const nextSearch = overrides?.search ?? deferredSearch;
    const nextSortBy = overrides?.sortBy ?? filters.sortBy;
    const nextSortDirection = overrides?.sortDirection ?? filters.sortDirection;

    startTransition(async () => {
      setError(null);
      try {
        const query = new URLSearchParams({
          status: nextStatus,
          page: String(nextPage),
          pageSize: String(pageSize),
          sortBy: nextSortBy,
          sortDirection: nextSortDirection
        });
        if (nextSearch.trim()) {
          query.set('search', nextSearch.trim());
        }

        const response = await requestJson<AssetsResponse>(`/api/tenant/assets?${query.toString()}`);
        setAssets(response.assets);
        setPageInfo(response.pageInfo);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load assets');
      }
    });
  }, [deferredSearch, filters.sortBy, filters.sortDirection, filters.status, page, pageSize, startTransition]);

  const loadSummary = useCallback(() => {
    startTransition(async () => {
      try {
        const [allResponse, availableResponse, allocatedResponse, archivedResponse] =
          await Promise.all([
            requestJson<AssetsResponse>(
              '/api/tenant/assets?status=all&page=1&pageSize=1&sortBy=updatedAt&sortDirection=desc'
            ),
            requestJson<AssetsResponse>(
              '/api/tenant/assets?status=available&page=1&pageSize=1&sortBy=updatedAt&sortDirection=desc'
            ),
            requestJson<AssetsResponse>(
              '/api/tenant/assets?status=allocated&page=1&pageSize=1&sortBy=updatedAt&sortDirection=desc'
            ),
            requestJson<AssetsResponse>(
              '/api/tenant/assets?status=archived&page=1&pageSize=1&sortBy=updatedAt&sortDirection=desc'
            )
          ]);

        setSummary({
          total: allResponse.pageInfo.total,
          available: availableResponse.pageInfo.total,
          allocated: allocatedResponse.pageInfo.total,
          archived: archivedResponse.pageInfo.total
        });
      } catch {
        // Keep the current summary visible even if the stats refresh fails.
      }
    });
  }, [startTransition]);

  useEffect(() => {
    if (
      skipInitialLoad &&
      page === 1 &&
      filters.status === 'all' &&
      filters.sortBy === 'updatedAt' &&
      filters.sortDirection === 'desc' &&
      deferredSearch.trim().length === 0
    ) {
      setSkipInitialLoad(false);
      loadSummary();
      return;
    }

    loadAssets();
  }, [deferredSearch, filters.sortBy, filters.sortDirection, filters.status, loadAssets, loadSummary, page, skipInitialLoad]);

  useEffect(() => {
    const previews = newImages.map((file) => ({
      id: `${file.name}-${file.lastModified}-${file.size}`,
      url: URL.createObjectURL(file),
      name: file.name,
      size: file.size
    }));

    setNewImagePreviews(previews);

    return () => {
      previews.forEach((preview) => URL.revokeObjectURL(preview.url));
    };
  }, [newImages]);

  const resetForm = () => {
    setEditingAssetId(null);
    setAssetName('');
    setAssetCategory('');
    setAssetCode('');
    setSerialNumber('');
    setDescription('');
    setStatus('available');
    setProcuredOn('');
    setNewImages([]);
    setExistingImages([]);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    resetForm();
    setDrawerOpen(true);
  };

  const openEditDrawer = (asset: Asset) => {
    setStatusMessage(null);
    setError(null);
    setEditingAssetId(asset.id);
    setAssetName(asset.assetName);
    setAssetCategory(asset.assetCategory);
    setAssetCode(asset.assetCode);
    setSerialNumber(asset.serialNumber ?? '');
    setDescription(asset.description ?? '');
    setStatus(
      asset.status === 'archived' ? 'available' : asset.status
    );
    setProcuredOn(asset.procuredOn ? asset.procuredOn.slice(0, 10) : '');
    setNewImages([]);
    setExistingImages(asset.images.map((image) => ({ ...image, markedForRemoval: false })));
    setDrawerOpen(true);
  };

  const submitAsset = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('assetName', assetName);
        formData.set('assetCategory', assetCategory);
        formData.set('assetCode', assetCode);
        formData.set('serialNumber', serialNumber);
        formData.set('description', description);
        formData.set('status', status);
        if (procuredOn) {
          formData.set('procuredOn', procuredOn);
        }

        newImages.forEach((file) => formData.append('images', file));

        if (editingAssetId) {
          const removeImageIds = existingImages
            .filter((image) => image.markedForRemoval)
            .map((image) => image.id);
          const imageOrder = existingImages
            .filter((image) => !image.markedForRemoval)
            .map((image) => image.id);

          formData.set('removeImageIds', JSON.stringify(removeImageIds));
          formData.set('imageOrder', JSON.stringify(imageOrder));

          await requestForm<{ asset: Asset }>(
            `/api/tenant/assets/${editingAssetId}`,
            formData,
            'PATCH'
          );
          setStatusMessage('Asset updated.');
        } else {
          await requestForm<{ asset: Asset }>('/api/tenant/assets', formData, 'POST');
          setStatusMessage('Asset created.');
          setPage(1);
        }

        resetForm();
        loadAssets({ page: editingAssetId ? page : 1 });
        loadSummary();
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to save asset');
      }
    });
  };

  const archiveAsset = (assetId: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ asset: Asset }>(`/api/tenant/assets/${assetId}`, {
          method: 'DELETE'
        });
        setStatusMessage('Asset archived.');
        loadAssets();
        loadSummary();
      } catch (archiveError) {
        setError(archiveError instanceof Error ? archiveError.message : 'Unable to archive asset');
      }
    });
  };

  const restoreAsset = (assetId: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ asset: Asset }>(`/api/tenant/assets/${assetId}/restore`, {
          method: 'POST'
        });
        setStatusMessage('Asset restored.');
        loadAssets({ page: 1 });
        setPage(1);
        loadSummary();
      } catch (restoreError) {
        setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore asset');
      }
    });
  };

  const openHistoryDrawer = (asset: Asset) => {
    setStatusMessage(null);
    setError(null);
    setHistoryForAsset(asset);
    setHistoryLoading(true);
    startTransition(async () => {
      try {
        const response = await requestJson<{ allocations: AssetAllocationHistoryItem[] }>(
          `/api/tenant/assets/${asset.id}/history`
        );
        setHistoryItems(response.allocations);
      } catch (historyError) {
        setError(historyError instanceof Error ? historyError.message : 'Unable to load asset history');
      } finally {
        setHistoryLoading(false);
      }
    });
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    setExistingImages((current) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }
      const clone = [...current];
      const [item] = clone.splice(index, 1);
      clone.splice(targetIndex, 0, item);
      return clone;
    });
  };

  const applyFilters = () => {
    setStatusMessage(null);
    setPage(1);
    setFilters({
      status: draftFilters.status,
      search: draftFilters.search,
      sortBy: draftFilters.sortBy,
      sortDirection: draftFilters.sortDirection
    });
  };

  const resetFilters = () => {
    setStatusMessage(null);
    setDraftFilters(DEFAULT_ASSET_FILTERS);
    setPage(1);
    setFilters(DEFAULT_ASSET_FILTERS);
  };

  const downloadCsv = () => {
    const rows = [
      ['Asset', 'Category', 'Code', 'Serial', 'Status', 'Allocated To', 'Allocation Date', 'Images'].join(','),
      ...assets.map((asset) =>
        [
          `"${asset.assetName.replaceAll('"', '""')}"`,
          `"${asset.assetCategory.replaceAll('"', '""')}"`,
          `"${asset.assetCode.replaceAll('"', '""')}"`,
          `"${(asset.serialNumber ?? '').replaceAll('"', '""')}"`,
          `"${asset.status}"`,
          `"${(asset.currentAllocation?.employee.displayName ?? '').replaceAll('"', '""')}"`,
          `"${asset.currentAllocation?.allocationDate.slice(0, 10) ?? ''}"`,
          `"${String(asset.images.length)}"`
        ].join(',')
      )
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'assets.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Total assets"
          value={summary.total}
          hint="All asset records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Available"
          value={summary.available}
          hint="Assets ready to allocate."
          tone="success"
        />
        <StatCard
          label="Allocated"
          value={summary.allocated}
          hint="Assets currently assigned to employees."
          tone="warning"
        />
        <StatCard
          label="Archived"
          value={summary.archived}
          hint="Assets removed from active catalog."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Assets"
        description="Manage reusable company assets and keep inventory ready for employee allocation."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => loadAssets({ page })} className="btn-secondary">
              Refresh
            </button>
            <button type="button" onClick={downloadCsv} className="btn-secondary">
              Export
            </button>
            <button type="button" onClick={openCreateDrawer} className="btn-primary">
              Add asset
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((current) => !current)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-strong)] bg-white text-lg font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              aria-label="Toggle asset help"
              title="Assets help"
            >
              i
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {showHelp ? (
            <div className="surface-muted p-4 text-sm leading-7 text-[color:var(--text-muted)]">
              <strong className="text-slate-900">Asset statuses:</strong> Available assets can be allocated. Allocated assets are currently assigned. Archived assets are hidden from assignment until restored.
            </div>
          ) : null}

          <div className="filter-bar">
            <input
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, search: event.target.value }))
              }
              className="control-input"
              placeholder="Search assets"
            />
            <select
              value={draftFilters.status}
              onChange={(event) => {
                const nextFilter = event.target.value as
                  | 'all'
                  | 'available'
                  | 'allocated'
                  | 'under_maintenance'
                  | 'retired'
                  | 'archived';
                setDraftFilters((current) => ({ ...current, status: nextFilter }));
              }}
              className="control-input"
            >
              <option value="all">All statuses</option>
              <option value="available">Available</option>
              <option value="allocated">Allocated</option>
              <option value="under_maintenance">Under maintenance</option>
              <option value="retired">Retired</option>
              <option value="archived">Archived</option>
            </select>
            <select
              value={draftFilters.sortBy}
              onChange={(event) => {
                setDraftFilters((current) => ({
                  ...current,
                  sortBy: event.target.value as 'updatedAt' | 'assetName' | 'status'
                }));
              }}
              className="control-input"
            >
              <option value="updatedAt">Sort by updated date</option>
              <option value="assetName">Sort by asset name</option>
              <option value="status">Sort by status</option>
            </select>
            <select
              value={draftFilters.sortDirection}
              onChange={(event) => {
                setDraftFilters((current) => ({
                  ...current,
                  sortDirection: event.target.value as 'asc' | 'desc'
                }));
              }}
              className="control-input"
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={applyFilters} className="btn-primary">
              Apply filters
            </button>
            <button type="button" onClick={resetFilters} className="btn-secondary">
              Reset
            </button>
          </div>

          <div className="table-shell overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Asset</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Code / Serial</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Allocated to</th>
                  <th className="px-4 py-3 font-semibold">Images</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {assets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-[color:var(--text-muted)]">
                      No assets found.
                    </td>
                  </tr>
                ) : (
                  assets.map((asset) => (
                    <tr key={asset.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4">
                        <p className="font-medium text-slate-900">{asset.assetName}</p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          Updated {new Date(asset.updatedAt).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="px-4 py-4">{asset.assetCategory}</td>
                      <td className="px-4 py-4">
                        <p>{asset.assetCode}</p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {asset.serialNumber ?? 'No serial'}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={
                            asset.status === 'available'
                              ? 'status-pill-success'
                              : asset.status === 'allocated'
                                ? 'status-pill-brand'
                                : asset.status === 'under_maintenance'
                                  ? 'status-pill-warning'
                                  : 'status-pill-neutral'
                          }
                        >
                          {asset.status}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {asset.currentAllocation ? (
                          <>
                            <p className="font-medium text-slate-900">
                              {asset.currentAllocation.employee.displayName}
                            </p>
                            <p className="text-xs text-[color:var(--text-muted)]">
                              Since {asset.currentAllocation.allocationDate.slice(0, 10)}
                            </p>
                          </>
                        ) : (
                          <span className="text-[color:var(--text-muted)]">Not allocated</span>
                        )}
                      </td>
                      <td className="px-4 py-4">{asset.images.length}</td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(asset)}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                            disabled={asset.status === 'archived'}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openHistoryDrawer(asset)}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            History
                          </button>
                          {asset.status === 'archived' ? (
                            <button
                              type="button"
                              onClick={() => restoreAsset(asset.id)}
                              className="btn-primary !rounded-full !px-4 !py-2"
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => archiveAsset(asset.id)}
                              className="btn-accent !rounded-full !px-4 !py-2"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pageInfo ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--text-muted)]">
                Page {pageInfo.page} of {pageInfo.totalPages} - {pageInfo.total} assets
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={pending || pageInfo.page <= 1}
                  className="btn-secondary"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(pageInfo.totalPages, current + 1))
                  }
                  disabled={pending || pageInfo.page >= pageInfo.totalPages}
                  className="btn-secondary"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </SectionCard>

      {historyForAsset ? (
        <SectionCard
          title={`Allocation history - ${historyForAsset.assetName}`}
          description="Track who held this asset, when it was assigned, and when it was returned."
          actions={
            <button
              type="button"
              onClick={() => {
                setHistoryForAsset(null);
                setHistoryItems([]);
                setHistoryLoading(false);
              }}
              className="btn-secondary"
            >
              Close history
            </button>
          }
        >
          <div className="relative">
            {historyLoading ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-[1.25rem] bg-white/60 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-medium text-[color:var(--text-muted)] shadow-sm">
                  <span
                    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--brand)] border-r-transparent"
                    aria-hidden="true"
                  />
                  Loading history...
                </div>
              </div>
            ) : null}
            <div
              className={
                historyLoading
                  ? 'table-shell overflow-x-auto pointer-events-none opacity-45 transition-opacity duration-150'
                  : 'table-shell overflow-x-auto transition-opacity duration-150'
              }
            >
              <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Employee</th>
                  <th className="px-4 py-3 font-semibold">Allocated</th>
                  <th className="px-4 py-3 font-semibold">Returned</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody>
                {historyItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-[color:var(--text-muted)]">
                      No allocation history for this asset.
                    </td>
                  </tr>
                ) : (
                  historyItems.map((item) => (
                    <tr key={item.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4">
                        <p className="font-medium text-slate-900">
                          {item.employee?.displayName ?? '-'}
                        </p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {item.employee?.employeeCode ?? item.employee?.email ?? '-'}
                        </p>
                      </td>
                      <td className="px-4 py-4">{item.allocationDate.slice(0, 10)}</td>
                      <td className="px-4 py-4">
                        {item.actualReturnDate ? item.actualReturnDate.slice(0, 10) : '-'}
                      </td>
                      <td className="px-4 py-4">
                        <span className="status-pill-neutral">{item.status}</span>
                      </td>
                      <td className="px-4 py-4">{item.notes ?? '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
              </table>
            </div>
          </div>
        </SectionCard>
      ) : null}

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close asset drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Asset details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingAssetId ? 'Update asset' : 'Add asset'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Manage asset information and upload one or more images for identification.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Asset name</FormLabel>
                  <input
                    value={assetName}
                    onChange={(event) => setAssetName(event.target.value)}
                    className="control-input"
                    placeholder="MacBook Pro 14"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Category</FormLabel>
                  <input
                    value={assetCategory}
                    onChange={(event) => setAssetCategory(event.target.value)}
                    className="control-input"
                    placeholder="Laptop"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Asset code</FormLabel>
                  <input
                    value={assetCode}
                    onChange={(event) => setAssetCode(event.target.value)}
                    className="control-input"
                    placeholder="LAP-2026-014"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Serial number
                  <input
                    value={serialNumber}
                    onChange={(event) => setSerialNumber(event.target.value)}
                    className="control-input"
                    placeholder="SN123456789"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Status
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(
                        event.target.value as 'available' | 'allocated' | 'under_maintenance' | 'retired'
                      )
                    }
                    className="control-input"
                  >
                    <option value="available">Available</option>
                    <option value="allocated">Allocated</option>
                    <option value="under_maintenance">Under maintenance</option>
                    <option value="retired">Retired</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Procured on
                  <input
                    type="date"
                    value={procuredOn}
                    onChange={(event) => setProcuredOn(event.target.value)}
                    className="control-input"
                  />
                </label>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="control-input min-h-24"
                  placeholder="Optional notes for this asset."
                />
              </label>

              {editingAssetId ? (
                <div className="space-y-3 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                  <p className="text-sm font-semibold text-slate-900">Existing images</p>
                  {existingImages.length === 0 ? (
                    <p className="text-sm text-[color:var(--text-muted)]">No images uploaded yet.</p>
                  ) : (
                    <div className="grid gap-3">
                      {existingImages.map((image, index) => (
                        <div key={image.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white p-3">
                          <Image
                            src={image.fileUrl}
                            alt={image.fileName}
                            width={56}
                            height={56}
                            unoptimized
                            className="h-14 w-14 rounded-xl object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900">{image.fileName}</p>
                            <p className="text-xs text-[color:var(--text-muted)]">{formatFileSize(image.fileSizeBytes)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => moveImage(index, -1)}
                            className="btn-secondary !px-3 !py-1.5"
                            disabled={index === 0}
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            onClick={() => moveImage(index, 1)}
                            className="btn-secondary !px-3 !py-1.5"
                            disabled={index === existingImages.length - 1}
                          >
                            Down
                          </button>
                          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={image.markedForRemoval}
                              onChange={(event) =>
                                setExistingImages((current) =>
                                  current.map((item) =>
                                    item.id === image.id
                                      ? { ...item, markedForRemoval: event.target.checked }
                                      : item
                                  )
                                )
                              }
                            />
                            Remove
                          </label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel>Upload images (max 10)</FormLabel>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="control-input"
                  onChange={(event) => setNewImages(Array.from(event.target.files ?? []))}
                />
              </label>
              {newImages.length > 0 ? (
                <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    Selected new images (preview before submit)
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {newImagePreviews.map((preview, index) => (
                      <div
                        key={preview.id}
                        className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white p-3"
                      >
                        <Image
                          src={preview.url}
                          alt={preview.name}
                          width={56}
                          height={56}
                          unoptimized
                          className="h-14 w-14 rounded-xl object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {preview.name}
                          </p>
                          <p className="text-xs text-[color:var(--text-muted)]">
                            {formatFileSize(preview.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setNewImages((current) =>
                              current.filter((_, currentIndex) => currentIndex !== index)
                            )
                          }
                          className="btn-secondary !px-3 !py-1.5"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={submitAsset} disabled={pending} className="btn-primary">
                  {pending
                    ? 'Saving...'
                    : editingAssetId
                      ? 'Update asset'
                      : 'Create asset'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Cancel
                </button>
              </div>

              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
