'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';

type AssetImage = {
  id: string;
  fileName: string;
  fileUrl: string;
};

type EmployeeAssetEventImage = {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  sortOrder: number;
  createdAt: string;
};

type EmployeeAssetEvent = {
  id: string;
  tenantId: string;
  assetId: string;
  employeeId: string | null;
  allocationId: string | null;
  eventType: 'allocated' | 'returned' | 'replaced' | 'acknowledged' | 'status_changed' | 'updated' | 'created' | 'archived' | 'space_allocated' | 'space_released' | 'image_added' | 'image_removed' | 'image_reordered';
  eventAt: string;
  actorMembershipId: string;
  payloadJson: Record<string, unknown> | null;
  createdAt: string;
  images: EmployeeAssetEventImage[];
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
  employeeAcknowledgedAt: string | null;
  employeeAcknowledgedEventId: string | null;
  employeeAcknowledged: boolean;
  events: EmployeeAssetEvent[];
  asset: {
    id: string;
    assetName: string;
    assetCategory: string;
    assetCode: string;
    serialNumber: string | null;
    status:
      | 'available'
      | 'allocated'
      | 'under_maintenance'
      | 'retired'
      | 'disposed'
      | 'archived';
    latestMaintenanceEventType?:
      | 'repair'
      | 'inspection'
      | 'issue_logged'
      | 'audit'
      | 'issue_resolved'
      | 'sent_to_repair'
      | 'received_from_repair'
      | null;
    latestMaintenanceEventAt?: string | null;
    images: AssetImage[];
  } | null;
};

type AssetOption = {
  id: string;
  assetName: string;
  assetCategory: string;
  assetCode: string;
  status:
    | 'available'
    | 'allocated'
    | 'under_maintenance'
    | 'retired'
    | 'disposed'
    | 'archived';
  assignableToEmployee: boolean;
};

const ALLOCATION_READY_STATUSES = new Set(['available']);

const formatAssetOptionLabel = (asset: AssetOption) =>
  `${asset.assetName} - ${asset.assetCode} (${asset.assetCategory}, ${asset.status.replaceAll('_', ' ')})`;

const normalizeSearchValue = (value: string) => value.trim().toLowerCase();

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

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    body: formData,
    credentials: 'include'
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
  deallocateAllocationId: string | null;
  deallocateNotes: string;
  showAllocateForm: boolean;
};

const employeeAssetsTabCache = new Map<string, EmployeeAssetsTabCache>();

export function EmployeeAssetsTab({ employeeId }: EmployeeAssetsTabProps) {
  const { settings: dateDisplaySettings, dateHint } = useTenantDateTimeFormat();
  const EmployeeAssetDateCell = ({ value }: { value: string | null }) => (
    <div className="min-w-0">
      <p>{formatDisplayDate(value, '--', dateDisplaySettings)}</p>
      <p className="mt-1 text-xs text-[color:var(--text-muted)]">Format: {dateHint}</p>
    </div>
  );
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
  const [assetSearchQuery, setAssetSearchQuery] = useState('');
  const [isAssetPickerOpen, setIsAssetPickerOpen] = useState(false);
  const [allocationDate, setAllocationDate] = useState(
    () => cachedState?.allocationDate ?? new Date().toISOString().slice(0, 10)
  );
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    () => cachedState?.expectedReturnDate ?? ''
  );
  const [notes, setNotes] = useState(() => cachedState?.notes ?? '');
  const [allocationEvidenceFiles, setAllocationEvidenceFiles] = useState<File[]>([]);
  const [replaceAllocationId, setReplaceAllocationId] = useState<string | null>(
    () => cachedState?.replaceAllocationId ?? null
  );
  const [replaceAssetId, setReplaceAssetId] = useState(
    () => cachedState?.replaceAssetId ?? ''
  );
  const [replaceNotes, setReplaceNotes] = useState(() => cachedState?.replaceNotes ?? '');
  const [replaceReturnEvidenceFiles, setReplaceReturnEvidenceFiles] = useState<File[]>([]);
  const [replaceHandoverEvidenceFiles, setReplaceHandoverEvidenceFiles] = useState<File[]>([]);
  const [deallocateAllocationId, setDeallocateAllocationId] = useState<string | null>(
    () => cachedState?.deallocateAllocationId ?? null
  );
  const [deallocateNotes, setDeallocateNotes] = useState(
    () => cachedState?.deallocateNotes ?? ''
  );
  const [deallocateEvidenceFiles, setDeallocateEvidenceFiles] = useState<File[]>([]);
  const [showAllocateForm, setShowAllocateForm] = useState(
    () => cachedState?.showAllocateForm ?? false
  );
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [selectedEvidence, setSelectedEvidence] = useState<{
    allocation: EmployeeAssetAllocation;
    event: EmployeeAssetEvent;
    image: EmployeeAssetEventImage;
  } | null>(null);
  const assetPickerRef = useRef<HTMLDivElement | null>(null);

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

  const getEvidenceEvents = useCallback((allocation: EmployeeAssetAllocation) => {
    return allocation.events.filter((event) => event.images.length > 0);
  }, []);

  const getEvidenceImageCount = useCallback((allocation: EmployeeAssetAllocation) => {
    return allocation.events.reduce((total, event) => total + event.images.length, 0);
  }, []);

  const fileNamesLabel = (files: File[]) =>
    files.length ? files.map((file) => file.name).join(', ') : 'No files selected';

  const formatFileSize = (size: number) => {
    if (size < 1024) {
      return `${String(size)} B`;
    }
    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(1)} KB`;
    }
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getEventLabel = (eventType: EmployeeAssetEvent['eventType']) => {
    switch (eventType) {
      case 'allocated':
        return 'Handover evidence';
      case 'returned':
        return 'Return evidence';
      case 'replaced':
        return 'Replacement return evidence';
      default:
        return eventType.replaceAll('_', ' ');
    }
  };

  const getEvidenceButtonLabel = (event: EmployeeAssetEvent) => {
    const payloadJson = event.payloadJson;
    const isReplacementHandover =
      event.eventType === 'allocated' &&
      typeof payloadJson === 'object' &&
      payloadJson !== null &&
      !Array.isArray(payloadJson) &&
      'replacementOfAllocationId' in payloadJson;
    const acknowledgementContext =
      event.eventType === 'acknowledged' &&
      typeof payloadJson === 'object' &&
      payloadJson !== null &&
      !Array.isArray(payloadJson) &&
      typeof payloadJson.acknowledgementContext === 'string'
        ? payloadJson.acknowledgementContext
        : null;

    if (event.eventType === 'acknowledged') {
      if (acknowledgementContext === 'return') {
        return 'Return confirmation evidence';
      }
      if (acknowledgementContext === 'replacement') {
        return 'Replacement confirmation evidence';
      }
      if (acknowledgementContext === 'issue_logged') {
        return 'Issue logged confirmation evidence';
      }
      if (acknowledgementContext === 'issue_resolved') {
        return 'Issue resolved confirmation evidence';
      }
      if (acknowledgementContext === 'maintenance_handover') {
        return 'Issue logged confirmation evidence';
      }
      if (acknowledgementContext === 'repair_return') {
        return 'Issue resolved confirmation evidence';
      }
      return 'Receipt evidence';
    }
    if (event.eventType === 'replaced') {
      return 'Replacement return evidence';
    }
    if (event.eventType === 'returned') {
      return 'Return evidence';
    }
    if (isReplacementHandover) {
      return 'Replacement handover evidence';
    }
    if (event.eventType === 'allocated') {
      return 'Handover evidence';
    }

    return event.eventType.replaceAll('_', ' ');
  };

  const getAcknowledgementLabel = (allocation: EmployeeAssetAllocation) =>
    allocation.employeeAcknowledged ? 'Acknowledged' : 'Pending acknowledgement';

  const getLifecycleStatusLabel = (allocation: EmployeeAssetAllocation) => {
    if (allocation.asset?.status === 'under_maintenance') {
      return 'Under maintenance';
    }

    switch (allocation.status) {
      case 'active':
        return 'Allocated';
      case 'returned':
        return 'Returned';
      case 'replaced':
        return 'Replaced';
      case 'cancelled':
        return 'Cancelled';
      default:
        return allocation.status;
    }
  };

  const loadData = useCallback(() => {
    startTransition(async () => {
      setError(null);
      try {
        const [allocationResponse, historyResponse, availableResponse] = await Promise.all([
          requestJson<{ allocations: EmployeeAssetAllocation[] }>(
            `/api/tenant/employees/${employeeId}/assets`
          ),
          requestJson<{ allocations: EmployeeAssetAllocation[] }>(
            `/api/tenant/employees/${employeeId}/assets/history`
          ),
          requestJson<{ assets: AssetOption[] }>(
            '/api/tenant/assets?status=available&assignableToEmployee=true&page=1&pageSize=1000&sortBy=assetName&sortDirection=asc'
          )
        ]);

        setAllocations(allocationResponse.allocations);
        setHistory(historyResponse.allocations);
        setAssetOptions(availableResponse.assets);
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
      deallocateAllocationId,
      deallocateNotes,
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
    deallocateAllocationId,
    deallocateNotes,
    replaceAllocationId,
    replaceAssetId,
    replaceNotes,
    selectedAssetId,
    showAllocateForm
  ]);

  useEffect(() => {
    if (!isAssetPickerOpen) {
      return;
    }

    const handleDocumentMouseDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && assetPickerRef.current && !assetPickerRef.current.contains(target)) {
        setIsAssetPickerOpen(false);
      }
    };

    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleDocumentMouseDown);
    };
  }, [isAssetPickerOpen]);

  const allocateAsset = () => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('assetId', selectedAssetId);
        if (allocationDate) {
          formData.set('allocationDate', new Date(allocationDate).toISOString());
        }
        if (expectedReturnDate) {
          formData.set('expectedReturnDate', new Date(expectedReturnDate).toISOString());
        }
        if (notes.trim()) {
          formData.set('notes', notes.trim());
        }
        allocationEvidenceFiles.forEach((file) => {
          formData.append('evidence', file);
        });

        await requestForm<{ allocation: EmployeeAssetAllocation }>(
          `/api/tenant/employees/${employeeId}/assets/allocate`,
          formData
        );

        setShowAllocateForm(false);
        setSelectedAssetId('');
        setAssetSearchQuery('');
        setIsAssetPickerOpen(false);
        setAllocationDate(new Date().toISOString().slice(0, 10));
        setExpectedReturnDate('');
        setNotes('');
        setAllocationEvidenceFiles([]);
        setStatusMessage('Asset allocated.');
        loadData();
      } catch (allocateError) {
        setError(allocateError instanceof Error ? allocateError.message : 'Unable to allocate asset');
      }
    });
  };

  const deallocateAsset = (allocationId: string) => {
    setStatusMessage(null);
    setDrawerError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('allocationId', allocationId);
        if (deallocateNotes.trim()) {
          formData.set('notes', deallocateNotes.trim());
        }
        deallocateEvidenceFiles.forEach((file) => {
          formData.append('evidence', file);
        });

        await requestForm<{ allocation: EmployeeAssetAllocation }>(
          `/api/tenant/employees/${employeeId}/assets/deallocate`,
          formData
        );
        setStatusMessage('Asset deallocated.');
        setDeallocateAllocationId(null);
        setDeallocateNotes('');
        setDeallocateEvidenceFiles([]);
        loadData();
      } catch (deallocateError) {
        setDrawerError(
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
    setDrawerError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('allocationId', replaceAllocationId);
        formData.set('replacementAssetId', replaceAssetId);
        formData.set('allocationDate', new Date().toISOString());
        if (replaceNotes.trim()) {
          formData.set('notes', replaceNotes.trim());
        }
        replaceReturnEvidenceFiles.forEach((file) => {
          formData.append('returnEvidence', file);
        });
        replaceHandoverEvidenceFiles.forEach((file) => {
          formData.append('handoverEvidence', file);
        });

        await requestForm<{ allocation: EmployeeAssetAllocation }>(
          `/api/tenant/employees/${employeeId}/assets/replace`,
          formData
        );

        setReplaceAllocationId(null);
        setReplaceAssetId('');
        setReplaceNotes('');
        setReplaceReturnEvidenceFiles([]);
        setReplaceHandoverEvidenceFiles([]);
        setStatusMessage('Asset replaced.');
        loadData();
      } catch (replaceError) {
        setDrawerError(
          replaceError instanceof Error ? replaceError.message : 'Unable to replace asset'
        );
      }
    });
  };

  const activeCount = allocations.length;
  const historyCount = history.length;
  const allocatableOptions = useMemo(
    () =>
      assetOptions.filter(
        (asset) => ALLOCATION_READY_STATUSES.has(asset.status) && asset.assignableToEmployee
      ),
    [assetOptions]
  );
  const selectedAllocatableAsset = useMemo(
    () => assetOptions.find((asset) => asset.id === selectedAssetId) ?? null,
    [assetOptions, selectedAssetId]
  );
  const selectedAssetLabel = selectedAllocatableAsset
    ? formatAssetOptionLabel(selectedAllocatableAsset)
    : 'Select allocation-ready asset';
  const filteredAllocatableOptions = useMemo(() => {
    const query = normalizeSearchValue(assetSearchQuery);
    if (!query) {
      return allocatableOptions;
    }

    return allocatableOptions.filter((asset) => {
      const searchIndex = [
        asset.assetName,
        asset.assetCode,
        asset.assetCategory,
        asset.status
      ]
        .join(' ')
        .toLowerCase();

      return searchIndex.includes(query);
    });
  }, [allocatableOptions, assetSearchQuery]);
  const drawerMode = selectedEvidence
    ? 'evidence'
    : replaceAllocationId
      ? 'replace'
      : deallocateAllocationId
        ? 'deallocate'
        : null;
  const closeDrawer = () => {
    setSelectedEvidence(null);
    setReplaceAllocationId(null);
    setReplaceAssetId('');
    setReplaceNotes('');
    setReplaceReturnEvidenceFiles([]);
    setReplaceHandoverEvidenceFiles([]);
    setDeallocateAllocationId(null);
    setDeallocateNotes('');
    setDeallocateEvidenceFiles([]);
    setDrawerError(null);
  };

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
                setShowAllocateForm((current) => {
                  const next = !current;
                  if (!next) {
                    setAssetSearchQuery('');
                    setIsAssetPickerOpen(false);
                  }
                  return next;
                });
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
                <div className="relative grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2" ref={assetPickerRef}>
                  <span>Asset</span>
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={isAssetPickerOpen}
                    onClick={() => {
                      setAssetSearchQuery('');
                      setIsAssetPickerOpen((current) => !current);
                    }}
                    className="control-input flex items-center justify-between text-left"
                  >
                    <span
                      className={
                        selectedAllocatableAsset
                          ? 'truncate text-slate-900'
                          : 'truncate text-[color:var(--text-soft)]'
                      }
                    >
                      {selectedAssetLabel}
                    </span>
                    <span aria-hidden="true" className="ml-3 shrink-0 text-xs text-[color:var(--text-muted)]">
                      {isAssetPickerOpen ? '^' : 'v'}
                    </span>
                  </button>
                  {isAssetPickerOpen ? (
                    <div
                      className="absolute left-0 right-0 top-full z-40 mt-2 rounded-[1.1rem] border bg-white p-3 shadow-[0_16px_40px_rgba(15,23,42,0.12)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <input
                        autoFocus
                        className="control-input"
                        value={assetSearchQuery}
                        onChange={(event) => {
                          setAssetSearchQuery(event.target.value);
                        }}
                        placeholder="Search asset by name, code, or category"
                        aria-label="Search employee allocation asset"
                      />
                      <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border" style={{ borderColor: 'var(--border)' }}>
                        {filteredAllocatableOptions.length ? (
                          filteredAllocatableOptions.map((asset) => (
                            <button
                              key={asset.id}
                              type="button"
                              onClick={() => {
                                setSelectedAssetId(asset.id);
                                setAssetSearchQuery('');
                                setIsAssetPickerOpen(false);
                              }}
                              className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                                selectedAssetId === asset.id
                                  ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                                  : 'text-slate-700'
                              }`}
                            >
                              <span className="block font-medium">{asset.assetName}</span>
                              <span className="block text-xs text-[color:var(--text-muted)]">
                                {asset.assetCode} / {asset.assetCategory} / {asset.status.replaceAll('_', ' ')}
                              </span>
                            </button>
                          ))
                        ) : (
                          <p className="px-3 py-3 text-sm text-[color:var(--text-muted)]">
                            No allocation-ready assets found.
                          </p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Allocation date
                  <FormattedDateInput
                                        value={allocationDate}
                    onChange={(event) => {
                      setAllocationDate(event.target.value);
                    }}
                    className="control-input"
                  />
                  <DateInputAssist
                    mode="date"
                    value={allocationDate}
                    settings={dateDisplaySettings}
                    showValue={false}
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Expected return date
                  <FormattedDateInput
                                        value={expectedReturnDate}
                    onChange={(event) => {
                      setExpectedReturnDate(event.target.value);
                    }}
                    className="control-input"
                  />
                  <DateInputAssist
                    mode="date"
                    value={expectedReturnDate}
                    settings={dateDisplaySettings}
                    showValue={false}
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
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                  Evidence images
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(event) => {
                      setAllocationEvidenceFiles(Array.from(event.target.files ?? []));
                    }}
                    className="control-input"
                  />
                  <span className="text-xs text-[color:var(--text-muted)]">
                    {fileNamesLabel(allocationEvidenceFiles)}
                  </span>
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
                  <th className="px-4 py-3 font-semibold">Evidence</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {allocations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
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
                      <div className="space-y-3">
                        <EmployeeAssetDateCell value={allocation.allocationDate} />
                        <div className="min-w-0">
                          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[color:var(--text-muted)]">
                            Return
                          </p>
                          <EmployeeAssetDateCell value={allocation.expectedReturnDate} />
                        </div>
                      </div>
                    </td>
                      <td className="px-4 py-4">
                        <span
                          className={
                            allocation.asset?.status === 'under_maintenance'
                              ? 'status-pill-warning'
                              : allocation.status === 'active'
                                ? 'status-pill-brand'
                                : 'status-pill-neutral'
                          }
                        >
                          {getLifecycleStatusLabel(allocation)}
                        </span>
                        <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                          {getAcknowledgementLabel(allocation)}
                        </p>
                        <div className="text-xs text-[color:var(--text-soft)]">
                          {allocation.employeeAcknowledgedAt ? (
                            <>
                              <p>
                                Recorded{' '}
                                {formatDisplayDate(
                                  allocation.employeeAcknowledgedAt,
                                  '--',
                                  dateDisplaySettings
                                )}
                              </p>
                              <p className="mt-1 text-[color:var(--text-muted)]">
                                Format: {dateHint}
                              </p>
                            </>
                          ) : (
                            <p>Awaiting employee receipt confirmation</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {getEvidenceImageCount(allocation) > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {getEvidenceEvents(allocation).map((event) => (
                              <button
                                key={event.id}
                                type="button"
                                onClick={() => {
                                  if (!event.images.length) {
                                    return;
                                  }
                                  setSelectedEvidence({
                                    allocation,
                                    event,
                                    image: event.images[0]
                                  });
                                }}
                                className="btn-secondary !rounded-full !px-4 !py-2"
                              >
                                {getEvidenceButtonLabel(event)} ({event.images.length})
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-[color:var(--text-muted)]">No evidence</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerError(null);
                              setSelectedEvidence(null);
                              setReplaceAllocationId(allocation.id);
                              setReplaceAssetId('');
                              setReplaceNotes('');
                              setReplaceReturnEvidenceFiles([]);
                              setReplaceHandoverEvidenceFiles([]);
                              setDeallocateAllocationId(null);
                              setDeallocateNotes('');
                              setDeallocateEvidenceFiles([]);
                            }}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerError(null);
                              setSelectedEvidence(null);
                              setDeallocateAllocationId(allocation.id);
                              setDeallocateNotes(allocation.notes ?? '');
                              setDeallocateEvidenceFiles([]);
                              setReplaceAllocationId(null);
                              setReplaceAssetId('');
                              setReplaceNotes('');
                              setReplaceReturnEvidenceFiles([]);
                              setReplaceHandoverEvidenceFiles([]);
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
                <th className="px-4 py-3 font-semibold">Evidence</th>
                <th className="px-4 py-3 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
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
                    <td className="px-4 py-4">
                      <EmployeeAssetDateCell value={allocation.allocationDate} />
                    </td>
                    <td className="px-4 py-4">
                      <EmployeeAssetDateCell value={allocation.actualReturnDate} />
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={
                          allocation.asset?.status === 'under_maintenance'
                            ? 'status-pill-warning'
                            : allocation.status === 'active'
                              ? 'status-pill-brand'
                              : 'status-pill-neutral'
                        }
                      >
                        {getLifecycleStatusLabel(allocation)}
                      </span>
                      <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                        {getAcknowledgementLabel(allocation)}
                      </p>
                      <div className="text-xs text-[color:var(--text-soft)]">
                        {allocation.employeeAcknowledgedAt ? (
                          <>
                            <p>
                              Recorded{' '}
                              {formatDisplayDate(
                                allocation.employeeAcknowledgedAt,
                                '--',
                                dateDisplaySettings
                              )}
                            </p>
                            <p className="mt-1 text-[color:var(--text-muted)]">
                              Format: {dateHint}
                            </p>
                          </>
                        ) : (
                          <p>Awaiting employee receipt confirmation</p>
                        )}
                      </div>
                    </td>
                      <td className="px-4 py-4">
                        {getEvidenceImageCount(allocation) > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {getEvidenceEvents(allocation).map((event) => (
                              <button
                                key={event.id}
                                type="button"
                                onClick={() => {
                                  if (!event.images.length) {
                                    return;
                                  }
                                  setSelectedEvidence({
                                    allocation,
                                    event,
                                    image: event.images[0]
                                  });
                                }}
                                className="btn-secondary !rounded-full !px-4 !py-2"
                              >
                                {getEvidenceButtonLabel(event)} ({event.images.length})
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-[color:var(--text-muted)]">No evidence</span>
                        )}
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

      {drawerMode ? (
        <>
          <button
            type="button"
            aria-label="Close drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              closeDrawer();
            }}
          />
          <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-4xl overflow-y-auto border-l bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">
                  {drawerMode === 'evidence'
                    ? 'Allocation evidence'
                    : drawerMode === 'replace'
                      ? 'Replace asset'
                      : 'Return asset'}
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {drawerMode === 'evidence'
                    ? selectedEvidence?.allocation.asset?.assetName ?? 'Asset evidence'
                    : drawerMode === 'replace'
                      ? 'Swap the current asset with another available asset.'
                      : 'Capture the returned condition and attach optional return evidence.'}
                </h2>
                {drawerMode === 'evidence' && selectedEvidence ? (
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    {getEvidenceButtonLabel(selectedEvidence.event)} captured on{' '}
                    {formatDisplayDate(selectedEvidence.event.eventAt, '--', dateDisplaySettings)}
                  </p>
                ) : null}
                {drawerError ? <p className="feedback-error mt-4">{drawerError}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>
            <div className="mt-8 space-y-6">
              {drawerMode === 'evidence' && selectedEvidence ? (
                <>
                  <div className="overflow-hidden rounded-[1.5rem] border border-[color:var(--border-soft)] bg-slate-50 shadow-sm">
                    <Image
                      src={selectedEvidence.image.fileUrl}
                      alt={selectedEvidence.image.fileName}
                      width={1200}
                      height={900}
                      unoptimized
                      className="h-auto w-full object-contain"
                    />
                  </div>
                  <div className="grid gap-2 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4 text-sm text-[color:var(--text-muted)]">
                    <p>
                      <span className="font-medium text-slate-900">File:</span>{' '}
                      {selectedEvidence.image.fileName}
                    </p>
                    <p>
                      <span className="font-medium text-slate-900">Size:</span>{' '}
                      {formatFileSize(selectedEvidence.image.fileSizeBytes)}
                    </p>
                    <p>
                      <span className="font-medium text-slate-900">Stored at:</span>{' '}
                      {selectedEvidence.image.storagePath}
                    </p>
                  </div>
                  <div className="space-y-4">
                    {selectedEvidence.allocation.events
                      .filter((event) => event.images.length > 0)
                      .map((event) => (
                        <div
                          key={event.id}
                          className="rounded-[1.25rem] border border-[color:var(--border-soft)] p-4"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {getEventLabel(event.eventType)}
                              </p>
                              <p className="text-xs text-[color:var(--text-muted)]">
                                {formatDisplayDate(event.eventAt, '--', dateDisplaySettings)}
                              </p>
                            </div>
                            <span className="text-xs text-[color:var(--text-muted)]">
                              {event.images.length} image{event.images.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {event.images.map((image) => (
                              <button
                                key={image.id}
                                type="button"
                                onClick={() => {
                                  setSelectedEvidence({
                                    allocation: selectedEvidence.allocation,
                                    event,
                                    image
                                  });
                                }}
                                className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white text-left shadow-sm"
                                title={`Preview ${image.fileName}`}
                              >
                                <Image
                                  src={image.fileUrl}
                                  alt={image.fileName}
                                  width={640}
                                  height={288}
                                  unoptimized
                                  className="h-36 w-full object-cover"
                                />
                                <div className="p-3">
                                  <p className="truncate text-sm font-medium text-slate-900">
                                    {image.fileName}
                                  </p>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </>
              ) : null}

              {drawerMode === 'deallocate' ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                    Notes
                    <textarea
                      value={deallocateNotes}
                      onChange={(event) => {
                        setDeallocateNotes(event.target.value);
                      }}
                      className="control-input min-h-20"
                      placeholder="Optional return notes"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                    Return evidence images
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(event) => {
                        setDeallocateEvidenceFiles(Array.from(event.target.files ?? []));
                      }}
                      className="control-input"
                    />
                    <span className="text-xs text-[color:var(--text-muted)]">
                      {fileNamesLabel(deallocateEvidenceFiles)}
                    </span>
                  </label>
                </div>
              ) : null}

              {drawerMode === 'replace' ? (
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
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                    Return evidence images
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(event) => {
                        setReplaceReturnEvidenceFiles(Array.from(event.target.files ?? []));
                      }}
                      className="control-input"
                    />
                    <span className="text-xs text-[color:var(--text-muted)]">
                      {fileNamesLabel(replaceReturnEvidenceFiles)}
                    </span>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                    Replacement handover evidence images
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(event) => {
                        setReplaceHandoverEvidenceFiles(Array.from(event.target.files ?? []));
                      }}
                      className="control-input"
                    />
                    <span className="text-xs text-[color:var(--text-muted)]">
                      {fileNamesLabel(replaceHandoverEvidenceFiles)}
                    </span>
                  </label>
                </div>
              ) : null}

              {drawerMode === 'deallocate' ? (
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (deallocateAllocationId) {
                        deallocateAsset(deallocateAllocationId);
                      }
                    }}
                    disabled={pending}
                    className="btn-primary"
                  >
                    {pending ? 'Saving...' : 'Confirm return'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              ) : null}

              {drawerMode === 'replace' ? (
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
                      closeDrawer();
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
