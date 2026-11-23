'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import Image from 'next/image';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition
} from 'react';
import { AssetImportPanel } from '@/components/tenant/asset-import-panel';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  FormLabel,
  HeadingWithInfo,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { buildCsv, triggerCsvDownload } from '@/components/tenant/master-export-utils';
import { formatDisplayDate } from '@/shared/config/date-display';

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

type AssetStatus =
  | 'available'
  | 'allocated'
  | 'under_maintenance'
  | 'retired'
  | 'disposed'
  | 'archived';

type AssetConditionStatus = 'working' | 'repaired' | 'not_working' | 'unknown';
type CanonicalAssetStatus = 'available' | 'allocated' | 'under_maintenance' | 'retired' | 'disposed';

type Asset = {
  id: string;
  tenantId: string;
  assetTag: string | null;
  assetName: string;
  itemType: string | null;
  assetCategoryId: string | null;
  assetCategory: string;
  assetCode: string;
  serialNumber: string | null;
  currentUserDisplayName: string | null;
  previousUserDisplayName: string | null;
  manufacturer: string | null;
  model: string | null;
  color: string | null;
  vendorId: string | null;
  vendor: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  rentalVendorId?: string | null;
  rentalVendor?: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  amcVendorId?: string | null;
  amcVendor?: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  conditionStatus: AssetConditionStatus;
  contents: string | null;
  specifications: string | null;
  purchaseOrRentalPrice: number | null;
  warrantyCost?: number | null;
  isWarranty?: boolean;
  warrantyDueDate?: string | null;
  isRental: boolean;
  rentalStartDate?: string | null;
  rentalEndDate?: string | null;
  rentalBillingCycle?: 'monthly' | 'yearly' | null;
  rentalAmount?: number | null;
  isAmc?: boolean;
  amcStartDate?: string | null;
  amcEndDate?: string | null;
  amcBillingCycle?: 'monthly' | 'yearly' | null;
  amcAmount?: number | null;
  orderNumber: string | null;
  vendorDetails: string | null;
  remarks: string | null;
  assignableToEmployee: boolean;
  description: string | null;
  status: AssetStatus;
  disposedAt: string | null;
  disposalReason: string | null;
  procuredOn: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  rentalContracts?: Array<{
    id: string;
    tenantId: string;
    assetId: string;
    vendorId: string | null;
    vendor: {
      id: string;
      vendorName: string;
      vendorCode: string | null;
    } | null;
    startDate: string;
    endDate: string | null;
    billingCycle: 'monthly' | 'yearly';
    amount: number | null;
    isActive: boolean;
    endedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  amcContracts?: Array<{
    id: string;
    tenantId: string;
    assetId: string;
    vendorId: string | null;
    vendor: {
      id: string;
      vendorName: string;
      vendorCode: string | null;
    } | null;
    startDate: string;
    endDate: string | null;
    billingCycle: 'monthly' | 'yearly';
    amount: number | null;
    isActive: boolean;
    endedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  currentAllocation: {
    id: string;
    allocationDate: string;
    employeeAcknowledgedAt: string | null;
    employeeAcknowledgedEventId: string | null;
    employeeAcknowledged: boolean;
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
    latestMaintenanceEventId?: string | null;
    employee: {
      id: string;
      displayName: string;
      email: string;
      employeeCode: string | null;
    };
  } | null;
  currentSpaceAllocation: {
    id: string;
    allocationDate: string;
    assetSpace: {
      id: string;
      name: string;
      code: string;
    };
  } | null;
  images: AssetImage[];
};

type AssetCategory = {
  id: string;
  tenantId: string;
  categoryName: string;
  categoryCode: string;
  generationTemplate: string;
  counterNextValue: number;
  counterPadding: number;
  description: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  nextGeneratedAssetCode: string;
};

type Vendor = {
  id: string;
  tenantId: string;
  vendorName: string;
  vendorCode: string | null;
  isActive: boolean;
  archivedAt: string | null;
  usageCount: number;
};

type AssetAllocationHistoryItem = {
  id: string;
  allocationDate: string;
  actualReturnDate: string | null;
  status: 'active' | 'returned' | 'replaced' | 'cancelled';
  notes: string | null;
  employeeAcknowledgedAt: string | null;
  employeeAcknowledgedEventId: string | null;
  employeeAcknowledged: boolean;
  employee: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
  } | null;
  events: Array<{
    id: string;
    eventType: string;
    eventAt: string;
    payloadJson: Record<string, unknown> | null;
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  }>;
};

type AssetAllocationEvidencePreview = {
  allocation: AssetAllocationHistoryItem;
  event: {
    id: string;
    eventType: string;
    eventAt: string;
    payloadJson: Record<string, unknown> | null;
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  };
  image: {
    id: string;
    fileName: string;
    fileUrl: string;
  };
} | null;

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

type AssetImportIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

type AssetImportPreviewResponse = {
  summary: {
    totalRows: number;
    validRows: number;
    createRows: number;
    updateRows: number;
    skippedRows: number;
    errorCount: number;
  };
  issues: AssetImportIssue[];
};

type LifecycleImage = {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  sortOrder: number;
  createdAt: string;
};

type DraftLifecycleImagePreview = {
  id: string;
  fileName: string;
  previewUrl: string;
  fileSizeBytes: number;
};

type LifecycleEntryErrors = {
  status: {
    nextStatus?: string;
  };
  maintenance: {
    eventDate?: string;
    eventType?: string;
    vendorId?: string;
    costAmount?: string;
  };
  disposal: {
    disposalDate?: string;
    disposalMethod?: string;
    disposalReason?: string;
  };
};

type LifecycleDeleteTarget =
  | {
    type: 'status';
    eventId: string;
    label: string;
  }
  | {
    type: 'maintenance';
    eventId: string;
    label: string;
  }
  | {
    type: 'disposal';
    eventId: string;
    label: string;
  };

type AssetLifecycleEventType =
  | 'issue_logged'
  | 'audit'
  | 'sent_to_repair'
  | 'received_from_repair'
  | 'issue_resolved'
  | 'repair'
  | 'inspection';

type AssetMaintenanceEvent = {
  id: string;
  eventDate: string;
  eventType: AssetLifecycleEventType;
  notes: string | null;
  vendorId: string | null;
  vendor: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  vendorDetails: string | null;
  costAmount: number | null;
  images: LifecycleImage[];
  employeeAcknowledged: boolean;
  employeeAcknowledgedAt: string | null;
  employeeAcknowledgedEventId: string | null;
  employeeAcknowledgement: {
    id: string;
    eventAt: string;
    notes: string | null;
    payloadJson: Record<string, unknown> | null;
    employee: {
      id: string;
      displayName: string;
      email: string | null;
      employeeCode: string | null;
    } | null;
    images: LifecycleImage[];
  } | null;
  createdAt: string;
};

type AssetDisposalEvent = {
  id: string;
  disposalDate: string;
  disposalMethod: string;
  disposalReason: string;
  remarks: string | null;
  images: LifecycleImage[];
  createdAt: string;
};

type AssetStatusHistoryEvent = {
  id: string;
  previousStatus: string | null;
  nextStatus: string | null;
  notes: string | null;
  images: LifecycleImage[];
  createdAt: string;
};

type AssetSpace = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  activeAllocationCount: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type DrawerAssignmentTarget = 'individual' | 'common_space';
type AssetTriStateFilter = 'all' | 'yes' | 'no';
type AssetFilterState = {
  status: 'all' | AssetStatus;
  holder: 'all' | 'employee' | 'space' | 'unallocated';
  assetCategoryId: string;
  vendorId: string;
  hasWarranty: AssetTriStateFilter;
  hasRental: AssetTriStateFilter;
  hasAmc: AssetTriStateFilter;
  search: string;
  employeeName: string;
  sortBy: 'updatedAt' | 'assetName' | 'status';
  sortDirection: 'asc' | 'desc';
};

const DEFAULT_ASSET_FILTERS: AssetFilterState = {
  status: 'all',
  holder: 'all',
  assetCategoryId: 'all',
  vendorId: 'all',
  hasWarranty: 'all',
  hasRental: 'all',
  hasAmc: 'all',
  search: '',
  employeeName: '',
  sortBy: 'updatedAt',
  sortDirection: 'desc'
};

const areAssetFiltersEqual = (left: AssetFilterState, right: AssetFilterState) =>
  left.status === right.status &&
  left.holder === right.holder &&
  left.assetCategoryId === right.assetCategoryId &&
  left.vendorId === right.vendorId &&
  left.hasWarranty === right.hasWarranty &&
  left.hasRental === right.hasRental &&
  left.hasAmc === right.hasAmc &&
  left.search === right.search &&
  left.employeeName === right.employeeName &&
  left.sortBy === right.sortBy &&
  left.sortDirection === right.sortDirection;

const STATUS_CHANGE_OPTIONS: Array<{
  value: CanonicalAssetStatus;
  label: string;
}> = [
    { value: 'available', label: 'Available' },
    { value: 'allocated', label: 'Allocated' },
    { value: 'under_maintenance', label: 'Under maintenance' },
    { value: 'retired', label: 'Retired' },
    { value: 'disposed', label: 'Disposed' }
  ];

const normalizeDisplayStatus = (value: AssetStatus): AssetStatus => value;

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    cache: 'no-store',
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

const requestUpload = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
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

const formatFileSize = (size: number) => {
  if (size < 1024) {
    return String(size) + ' B';
  }
  if (size < 1024 * 1024) {
    return (size / 1024).toFixed(1) + ' KB';
  }
  return (size / (1024 * 1024)).toFixed(1) + ' MB';
};

const useFilePreviews = (files: File[]) => {
  const previews = useMemo<DraftLifecycleImagePreview[]>(
    () =>
      files.map((file, index) => ({
        id: [
          file.name,
          String(file.size),
          String(file.lastModified),
          String(index)
        ].join('-'),
        fileName: file.name,
        previewUrl: URL.createObjectURL(file),
        fileSizeBytes: file.size
      })),
    [files]
  );

  useEffect(() => {
    return () => {
      previews.forEach((preview) => {
        URL.revokeObjectURL(preview.previewUrl);
      });
    };
  }, [previews]);

  return previews;
};

export function AssetMasterManager({ initialResponse }: AssetMasterManagerProps) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const PAGE_SIZE_OPTIONS = [10, 30, 50] as const;
  const importInputRef = useRef<HTMLInputElement | null>(null);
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
  const [pageSize, setPageSize] = useState(initialResponse?.pageInfo.pageSize ?? 10);
  const [pageSizeMode, setPageSizeMode] = useState<'preset' | 'custom'>('preset');
  const [customPageSize, setCustomPageSize] = useState(
    String(initialResponse?.pageInfo.pageSize ?? 10)
  );
  const [skipInitialLoad, setSkipInitialLoad] = useState(Boolean(initialResponse));
  const [showHelp, setShowHelp] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [spaceDrawerOpen, setSpaceDrawerOpen] = useState(false);
  const [reopenAssetDrawerAfterSpace, setReopenAssetDrawerAfterSpace] = useState(false);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [editingHasEmployeeAllocation, setEditingHasEmployeeAllocation] = useState(false);
  const [editingSpaceAllocationId, setEditingSpaceAllocationId] = useState<string | null>(null);
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);
  const [assignmentTarget, setAssignmentTarget] = useState<DrawerAssignmentTarget>('individual');
  const [assignableToEmployee, setAssignableToEmployee] = useState(true);
  const [selectedDrawerSpaceId, setSelectedDrawerSpaceId] = useState('');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceCode, setNewSpaceCode] = useState('');
  const [newSpaceDescription, setNewSpaceDescription] = useState('');
  const [archiveSpaceTarget, setArchiveSpaceTarget] = useState<AssetSpace | null>(null);
  const [assetName, setAssetName] = useState('');
  const [assetTag, setAssetTag] = useState('');
  const [itemType, setItemType] = useState('');
  const [assetCategory, setAssetCategory] = useState('');
  const [assetCategoryId, setAssetCategoryId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [contents, setContents] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [purchaseOrRentalPrice, setPurchaseOrRentalPrice] = useState('');
  const [warrantyCost, setWarrantyCost] = useState('');
  const [isWarranty, setIsWarranty] = useState(false);
  const [warrantyDueDate, setWarrantyDueDate] = useState('');
  const [isRental, setIsRental] = useState(false);
  const [rentalVendorId, setRentalVendorId] = useState('');
  const [rentalStartDate, setRentalStartDate] = useState('');
  const [rentalEndDate, setRentalEndDate] = useState('');
  const [rentalBillingCycle, setRentalBillingCycle] = useState<'monthly' | 'yearly' | ''>('');
  const [rentalAmount, setRentalAmount] = useState('');
  const [isAmc, setIsAmc] = useState(false);
  const [amcVendorId, setAmcVendorId] = useState('');
  const [amcStartDate, setAmcStartDate] = useState('');
  const [amcEndDate, setAmcEndDate] = useState('');
  const [amcBillingCycle, setAmcBillingCycle] = useState<'monthly' | 'yearly' | ''>('');
  const [amcAmount, setAmcAmount] = useState('');
  const [conditionStatus, setConditionStatus] = useState<AssetConditionStatus>('unknown');
  const [orderNumber, setOrderNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<AssetStatus>('available');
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
  const deferredEmployeeName = useDeferredValue(filters.employeeName);
  const [editingAssetRecord, setEditingAssetRecord] = useState<Asset | null>(null);
  const [historyForAsset, setHistoryForAsset] = useState<Asset | null>(null);
  const [historyItems, setHistoryItems] = useState<AssetAllocationHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedAllocationEvidence, setSelectedAllocationEvidence] =
    useState<AssetAllocationEvidencePreview>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [lifecycleAsset, setLifecycleAsset] = useState<Asset | null>(null);
  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [lifecycleStatus, setLifecycleStatus] = useState<AssetStatus>('available');
  const [lifecycleStatusNotes, setLifecycleStatusNotes] = useState('');
  const [lifecycleStatusImages, setLifecycleStatusImages] = useState<File[]>([]);
  const [selectedDraftLifecycleImage, setSelectedDraftLifecycleImage] =
    useState<DraftLifecycleImagePreview | null>(null);
  const [maintenanceDate, setMaintenanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [maintenanceEventType, setMaintenanceEventType] = useState<
    AssetLifecycleEventType
  >('issue_logged');
  const [maintenanceNotes, setMaintenanceNotes] = useState('');
  const [maintenanceVendorId, setMaintenanceVendorId] = useState('');
  const [maintenanceCost, setMaintenanceCost] = useState('');
  const [maintenanceImages, setMaintenanceImages] = useState<File[]>([]);
  const [maintenanceEvents, setMaintenanceEvents] = useState<AssetMaintenanceEvent[]>([]);
  const [selectedMaintenanceAcknowledgement, setSelectedMaintenanceAcknowledgement] =
    useState<AssetMaintenanceEvent | null>(null);
  const [disposalDate, setDisposalDate] = useState(new Date().toISOString().slice(0, 10));
  const [disposalMethod, setDisposalMethod] = useState('');
  const [disposalReason, setDisposalReason] = useState('');
  const [disposalRemarks, setDisposalRemarks] = useState('');
  const [disposalImages, setDisposalImages] = useState<File[]>([]);
  const [disposalEvents, setDisposalEvents] = useState<AssetDisposalEvent[]>([]);
  const [statusHistoryEvents, setStatusHistoryEvents] = useState<AssetStatusHistoryEvent[]>([]);
  const [selectedLifecycleImage, setSelectedLifecycleImage] = useState<LifecycleImage | null>(null);
  const [lifecycleEntryDrawerMode, setLifecycleEntryDrawerMode] = useState<
    'status' | 'maintenance' | 'disposal' | null
  >(null);
  const [statusLifecycleSectionOpen, setStatusLifecycleSectionOpen] = useState(false);
  const [maintenanceLifecycleSectionOpen, setMaintenanceLifecycleSectionOpen] = useState(false);
  const [disposalLifecycleSectionOpen, setDisposalLifecycleSectionOpen] = useState(false);
  const [lifecycleEntryErrors, setLifecycleEntryErrors] = useState<LifecycleEntryErrors>({
    status: {},
    maintenance: {},
    disposal: {}
  });
  const [lifecycleDeleteTarget, setLifecycleDeleteTarget] = useState<LifecycleDeleteTarget | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assetSpaces, setAssetSpaces] = useState<AssetSpace[]>([]);
  const [assetCategories, setAssetCategories] = useState<AssetCategory[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const activeAssetSpaces = assetSpaces.filter((space) => !space.archivedAt && space.isActive);
  const archivedAssetSpacesCount = assetSpaces.filter((space) => Boolean(space.archivedAt)).length;
  const activeAssetCategories = assetCategories.filter(
    (category) => category.isActive && !category.archivedAt
  );
  const activeVendors = vendors.filter((vendor) => vendor.isActive && !vendor.archivedAt);
  const getVendorOptions = (selectedVendorId: string) => {
    const selectedArchivedVendor = vendors.find(
      (vendor) => vendor.id === selectedVendorId && (!vendor.isActive || Boolean(vendor.archivedAt))
    );
    return selectedArchivedVendor
      ? [
        ...activeVendors.filter((vendor) => vendor.id !== selectedArchivedVendor.id),
        selectedArchivedVendor
      ]
      : activeVendors;
  };
  const vendorOptions = getVendorOptions(vendorId);
  const rentalVendorOptions = getVendorOptions(rentalVendorId);
  const amcVendorOptions = getVendorOptions(amcVendorId);
  const maintenanceVendorOptions = getVendorOptions(maintenanceVendorId);
  const maintenanceEventRequiresVendor =
    maintenanceEventType === 'sent_to_repair' || maintenanceEventType === 'received_from_repair';
  const maintenanceEventAllowsVendor =
    maintenanceEventRequiresVendor || maintenanceEventType === 'issue_resolved';
  const maintenanceEventRequiresCost = maintenanceEventType === 'received_from_repair';
  const maintenanceEventAllowsCost =
    maintenanceEventType === 'sent_to_repair' ||
    maintenanceEventType === 'received_from_repair' ||
    maintenanceEventType === 'issue_resolved';
  const maintenanceEventNotesLabel =
    maintenanceEventType === 'issue_resolved'
      ? 'Resolution notes'
      : maintenanceEventType === 'audit'
        ? 'Audit notes'
        : maintenanceEventType === 'sent_to_repair'
          ? 'Repair handoff notes'
        : maintenanceEventType === 'received_from_repair'
            ? 'Repair receipt notes'
            : 'Notes';
  const maintenanceAcknowledgementWarning =
    maintenanceEventType === 'issue_logged' || maintenanceEventType === 'issue_resolved'
      ? 'Employee acknowledgement for this issue will be recorded in ESS and shown in maintenance history.'
      : null;
  const lifecycleStatusImagePreviews = useFilePreviews(lifecycleStatusImages);
  const maintenanceImagePreviews = useFilePreviews(maintenanceImages);
  const disposalImagePreviews = useFilePreviews(disposalImages);
  const selectedAssetCategory = assetCategories.find((category) => category.id === assetCategoryId) ?? null;
  const statusWorkflowSummary =
    statusHistoryEvents.length === 0
      ? 'No log entries'
      : String(statusHistoryEvents.length) +
        ' log ' +
        (statusHistoryEvents.length === 1 ? 'entry' : 'entries');
  const maintenanceWorkflowSummary =
    maintenanceEvents.length === 0
      ? 'No log entries'
      : String(maintenanceEvents.length) +
        ' log ' +
        (maintenanceEvents.length === 1 ? 'entry' : 'entries');
  const disposalWorkflowSummary =
    disposalEvents.length === 0
      ? 'No log entries'
      : String(disposalEvents.length) +
        ' log ' +
        (disposalEvents.length === 1 ? 'entry' : 'entries');
  const [assetsTableLoading, setAssetsTableLoading] = useState(false);
  const [toolbarActionLoading, setToolbarActionLoading] = useState<
    'refresh' | 'export' | 'import' | null
  >(null);
  const [filterActionLoading, setFilterActionLoading] = useState<'apply' | 'reset' | null>(null);
  const [pending, startTransition] = useTransition();
  const lastAssetsQueryRef = useRef<string>('');
  const assetsLoadRequestRef = useRef(0);
  const openLifecycleEntryDrawer = (mode: 'status' | 'maintenance' | 'disposal') => {
    setLifecycleEntryErrors({
      status: {},
      maintenance: {},
      disposal: {}
    });
    setLifecycleEntryDrawerMode(mode);
  };
  const closeLifecycleEntryDrawer = () => {
    setLifecycleEntryDrawerMode(null);
    setLifecycleEntryErrors({
      status: {},
      maintenance: {},
      disposal: {}
    });
  };
  const openLifecycleDeleteConfirm = (target: LifecycleDeleteTarget) => {
    setLifecycleDeleteTarget(target);
  };
  const closeLifecycleDeleteConfirm = () => {
    setLifecycleDeleteTarget(null);
  };
  const deleteLifecycleEntry = () => {
    if (!lifecycleAsset || !lifecycleDeleteTarget) {
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const endpoint =
          lifecycleDeleteTarget.type === 'status'
            ? `/api/tenant/assets/${lifecycleAsset.id}/status?eventId=${encodeURIComponent(lifecycleDeleteTarget.eventId)}`
            : lifecycleDeleteTarget.type === 'maintenance'
              ? `/api/tenant/assets/${lifecycleAsset.id}/maintenance?eventId=${encodeURIComponent(lifecycleDeleteTarget.eventId)}`
              : `/api/tenant/assets/${lifecycleAsset.id}/disposal?eventId=${encodeURIComponent(lifecycleDeleteTarget.eventId)}`;
        await requestJson<{ ok: true }>(endpoint, {
          method: 'DELETE'
        });
        setStatusMessage('Lifecycle record deleted permanently.');
        closeLifecycleDeleteConfirm();
        loadLifecycleData(lifecycleAsset.id);
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete record');
      }
    });
  };
  const clearLifecycleEntryError = (
    section: keyof LifecycleEntryErrors,
    field: string
  ) => {
    setLifecycleEntryErrors((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: undefined
      }
    }));
  };
  const validateStatusEntry = () => {
    setLifecycleEntryErrors((current) => ({
      ...current,
      status: {}
    }));
    return true;
  };
  const validateMaintenanceEntry = () => {
    const nextErrors: LifecycleEntryErrors = {
      status: lifecycleEntryErrors.status,
      maintenance: {
        eventDate: maintenanceDate ? undefined : 'Event date is required.',
        vendorId:
          maintenanceEventRequiresVendor && !maintenanceVendorId.trim()
            ? 'Vendor selection is required for this event.'
            : undefined,
        costAmount:
          maintenanceEventRequiresCost && !maintenanceCost.trim()
            ? 'Cost amount is required for this event.'
            : undefined
      },
      disposal: lifecycleEntryErrors.disposal
    };
    setLifecycleEntryErrors(nextErrors);
    return !(
      nextErrors.maintenance.eventDate ||
      nextErrors.maintenance.vendorId ||
      nextErrors.maintenance.costAmount
    );
  };
  const validateDisposalEntry = () => {
    const nextErrors: LifecycleEntryErrors = {
      status: lifecycleEntryErrors.status,
      maintenance: lifecycleEntryErrors.maintenance,
      disposal: {
        disposalDate: disposalDate ? undefined : 'Disposal date is required.',
        disposalMethod: disposalMethod.trim() ? undefined : 'Disposal method is required.',
        disposalReason: disposalReason.trim() ? undefined : 'Disposal reason is required.'
      }
    };
    setLifecycleEntryErrors(nextErrors);
    return !(
      nextErrors.disposal.disposalDate ||
      nextErrors.disposal.disposalMethod ||
      nextErrors.disposal.disposalReason
    );
  };
  const renderLifecycleEntryDrawerContent = () => {
    if (!lifecycleEntryDrawerMode) {
      return null;
    }

    const title =
      lifecycleEntryDrawerMode === 'status'
        ? 'Add status update'
        : lifecycleEntryDrawerMode === 'maintenance'
          ? 'Add maintenance entry'
          : 'Record disposal';
    const description =
      lifecycleEntryDrawerMode === 'status'
        ? 'Capture the operational status change and attach evidence images.'
        : lifecycleEntryDrawerMode === 'maintenance'
          ? 'Log repair, audit, and issue-handling events with supporting images.'
          : 'Capture end-of-life details and attach any evidence images.';

    return (
      <>
        <button
          type="button"
          aria-label="Close lifecycle entry drawer"
          className="fixed inset-0 z-[70] bg-slate-950/35"
          onClick={closeLifecycleEntryDrawer}
        />
        <aside className="fixed inset-y-0 right-0 z-[75] w-full max-w-2xl overflow-y-auto border-l border-[color:var(--border-soft)] bg-white px-6 py-6 shadow-2xl sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="section-label">Asset lifecycle entry</p>
              <HeadingWithInfo
                title={title}
                description={description}
                titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                infoLabel="Show asset lifecycle entry information"
              />
            </div>
            <button
              type="button"
              onClick={closeLifecycleEntryDrawer}
              className="btn-secondary !px-4 !py-2"
            >
              Close
            </button>
          </div>
          <div className="mt-8">
            {lifecycleEntryDrawerMode === 'status' ? (
              <div className="grid gap-6">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    Next status
                    <span className="text-red-600">*</span>
                  </span>
                  <select
                    value={lifecycleStatus}
                    onChange={(event) => {
                      setLifecycleStatus(event.target.value as AssetStatus);
                      clearLifecycleEntryError('status', 'nextStatus');
                    }}
                    className={`control-input ${lifecycleEntryErrors.status.nextStatus ? 'border-red-500 focus:border-red-500' : ''}`}
                    required
                  >
                    {STATUS_CHANGE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {lifecycleEntryErrors.status.nextStatus ? (
                    <span className="text-xs text-red-600">{lifecycleEntryErrors.status.nextStatus}</span>
                  ) : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Notes
                  <textarea
                    value={lifecycleStatusNotes}
                    onChange={(event) => {
                      setLifecycleStatusNotes(event.target.value);
                    }}
                    className="control-input min-h-20"
                    placeholder="e.g. Asset inspected and returned to available stock"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Evidence images
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="control-input"
                    onChange={(event) => {
                      const selectedFiles = Array.from(event.target.files ?? []);
                      if (selectedFiles.length > 0) {
                        setLifecycleStatusImages((current) => [...current, ...selectedFiles]);
                      }
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
                {renderDraftImageTray(lifecycleStatusImagePreviews, (index) => {
                  setLifecycleStatusImages((current) =>
                    current.filter((_, currentIndex) => currentIndex !== index)
                  );
                })}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (validateStatusEntry()) {
                        changeLifecycleStatus();
                      }
                    }}
                    disabled={pending}
                    className="btn-primary"
                  >
                    {pending ? 'Saving...' : 'Update status'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLifecycleStatusImages([]);
                    }}
                    disabled={pending || lifecycleStatusImages.length === 0}
                    className="btn-secondary"
                  >
                    Clear images
                  </button>
                </div>
              </div>
            ) : lifecycleEntryDrawerMode === 'maintenance' ? (
              <div className="grid gap-6">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    Event date
                    <span className="text-red-600">*</span>
                  </span>
                  <FormattedDateInput
                                        value={maintenanceDate}
                    onChange={(event) => {
                      setMaintenanceDate(event.target.value);
                      clearLifecycleEntryError('maintenance', 'eventDate');
                    }}
                    className={`control-input ${lifecycleEntryErrors.maintenance.eventDate ? 'border-red-500 focus:border-red-500' : ''}`}
                  />
                  {lifecycleEntryErrors.maintenance.eventDate ? (
                    <span className="text-xs text-red-600">{lifecycleEntryErrors.maintenance.eventDate}</span>
                  ) : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    Event type
                    <span className="text-red-600">*</span>
                  </span>
                  <select
                    value={maintenanceEventType}
                    onChange={(event) => {
                      setMaintenanceEventType(event.target.value as AssetLifecycleEventType);
                      clearLifecycleEntryError('maintenance', 'eventType');
                    }}
                    className={`control-input ${lifecycleEntryErrors.maintenance.eventType ? 'border-red-500 focus:border-red-500' : ''}`}
                    required
                  >
                    <option value="issue_logged">Issue logged</option>
                    <option value="audit">Audit</option>
                    <option value="sent_to_repair">Sent to repair</option>
                    <option value="received_from_repair">Received from repair</option>
                    <option value="issue_resolved">Issue resolved</option>
                  </select>
                  {lifecycleEntryErrors.maintenance.eventType ? (
                    <span className="text-xs text-red-600">{lifecycleEntryErrors.maintenance.eventType}</span>
                  ) : null}
                </label>
                {maintenanceEventAllowsVendor ? (
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <span className="flex items-center gap-1">
                      Vendor master
                      {maintenanceEventRequiresVendor ? <span className="text-red-600">*</span> : null}
                    </span>
                    <select
                      value={maintenanceVendorId}
                      onChange={(event) => {
                        setMaintenanceVendorId(event.target.value);
                        clearLifecycleEntryError('maintenance', 'vendorId');
                      }}
                      className={`control-input ${lifecycleEntryErrors.maintenance.vendorId ? 'border-red-500 focus:border-red-500' : ''}`}
                      required={maintenanceEventRequiresVendor}
                    >
                      <option value="">
                        {maintenanceEventRequiresVendor ? 'Select vendor' : 'Optional vendor'}
                      </option>
                      {maintenanceVendorOptions.map((vendor) => (
                        <option key={vendor.id} value={vendor.id}>
                          {vendor.vendorName}
                          {vendor.vendorCode ? ` (${vendor.vendorCode})` : ''}
                        </option>
                      ))}
                    </select>
                    {lifecycleEntryErrors.maintenance.vendorId ? (
                      <span className="text-xs text-red-600">{lifecycleEntryErrors.maintenance.vendorId}</span>
                    ) : maintenanceEventRequiresVendor ? (
                      <span className="text-xs text-[color:var(--text-muted)]">
                        Vendor selection is required for this lifecycle event.
                      </span>
                    ) : null}
                  </label>
                ) : null}
                {maintenanceEventAllowsCost ? (
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <span className="flex items-center gap-1">
                      Cost amount
                      {maintenanceEventRequiresCost ? <span className="text-red-600">*</span> : null}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={maintenanceCost}
                      onChange={(event) => {
                        setMaintenanceCost(event.target.value);
                        clearLifecycleEntryError('maintenance', 'costAmount');
                      }}
                      className={`control-input ${lifecycleEntryErrors.maintenance.costAmount ? 'border-red-500 focus:border-red-500' : ''}`}
                      placeholder={
                        maintenanceEventRequiresCost
                          ? 'Required repair cost'
                          : 'Optional repair cost'
                      }
                      required={maintenanceEventRequiresCost}
                    />
                    {lifecycleEntryErrors.maintenance.costAmount ? (
                      <span className="text-xs text-red-600">{lifecycleEntryErrors.maintenance.costAmount}</span>
                    ) : maintenanceEventRequiresCost ? (
                      <span className="text-xs text-[color:var(--text-muted)]">
                        Cost amount is required for this lifecycle event.
                      </span>
                    ) : null}
                  </label>
                ) : null}
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  {maintenanceEventNotesLabel}
                  <textarea
                    value={maintenanceNotes}
                    onChange={(event) => {
                      setMaintenanceNotes(event.target.value);
                    }}
                    className="control-input min-h-20"
                    placeholder={
                      maintenanceEventType === 'issue_resolved'
                        ? 'Resolution summary'
                        : maintenanceEventType === 'audit'
                          ? 'Audit findings'
                          : maintenanceEventType === 'sent_to_repair'
                            ? 'Handoff remarks'
                            : maintenanceEventType === 'received_from_repair'
                              ? 'Receipt remarks'
                      : 'Maintenance remarks'
                    }
                  />
                </label>
                {maintenanceAcknowledgementWarning ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <span className="font-semibold">Warning:</span>{' '}
                    {maintenanceAcknowledgementWarning}
                  </div>
                ) : null}
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Evidence images
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="control-input"
                    onChange={(event) => {
                      const selectedFiles = Array.from(event.target.files ?? []);
                      if (selectedFiles.length > 0) {
                        setMaintenanceImages((current) => [...current, ...selectedFiles]);
                      }
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
                {renderDraftImageTray(maintenanceImagePreviews, (index) => {
                  setMaintenanceImages((current) =>
                    current.filter((_, currentIndex) => currentIndex !== index)
                  );
                })}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (validateMaintenanceEntry()) {
                        addMaintenanceEvent();
                      }
                    }}
                    disabled={pending}
                    className="btn-primary"
                  >
                    {pending ? 'Saving...' : 'Add maintenance entry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMaintenanceImages([]);
                    }}
                    disabled={pending || maintenanceImages.length === 0}
                    className="btn-secondary"
                  >
                    Clear images
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-6">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    Disposal date
                    <span className="text-red-600">*</span>
                  </span>
                  <FormattedDateInput
                                        value={disposalDate}
                    onChange={(event) => {
                      setDisposalDate(event.target.value);
                      clearLifecycleEntryError('disposal', 'disposalDate');
                    }}
                    className={`control-input ${lifecycleEntryErrors.disposal.disposalDate ? 'border-red-500 focus:border-red-500' : ''}`}
                  />
                  {lifecycleEntryErrors.disposal.disposalDate ? (
                    <span className="text-xs text-red-600">{lifecycleEntryErrors.disposal.disposalDate}</span>
                  ) : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    Disposal method
                    <span className="text-red-600">*</span>
                  </span>
                  <input
                    value={disposalMethod}
                    onChange={(event) => {
                      setDisposalMethod(event.target.value);
                      clearLifecycleEntryError('disposal', 'disposalMethod');
                    }}
                    className={`control-input ${lifecycleEntryErrors.disposal.disposalMethod ? 'border-red-500 focus:border-red-500' : ''}`}
                      placeholder="e.g. Sale, scrap, recycling"
                  />
                  {lifecycleEntryErrors.disposal.disposalMethod ? (
                    <span className="text-xs text-red-600">{lifecycleEntryErrors.disposal.disposalMethod}</span>
                  ) : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    Disposal reason
                    <span className="text-red-600">*</span>
                  </span>
                  <input
                    value={disposalReason}
                    onChange={(event) => {
                      setDisposalReason(event.target.value);
                      clearLifecycleEntryError('disposal', 'disposalReason');
                    }}
                    className={`control-input ${lifecycleEntryErrors.disposal.disposalReason ? 'border-red-500 focus:border-red-500' : ''}`}
                  placeholder="e.g. Beyond economical repair"
                  />
                  {lifecycleEntryErrors.disposal.disposalReason ? (
                    <span className="text-xs text-red-600">{lifecycleEntryErrors.disposal.disposalReason}</span>
                  ) : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Remarks
                  <textarea
                    value={disposalRemarks}
                    onChange={(event) => {
                      setDisposalRemarks(event.target.value);
                    }}
                    className="control-input min-h-20"
                  placeholder="e.g. Approved for disposal by Finance"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Evidence images
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="control-input"
                    onChange={(event) => {
                      const selectedFiles = Array.from(event.target.files ?? []);
                      if (selectedFiles.length > 0) {
                        setDisposalImages((current) => [...current, ...selectedFiles]);
                      }
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
                {renderDraftImageTray(disposalImagePreviews, (index) => {
                  setDisposalImages((current) =>
                    current.filter((_, currentIndex) => currentIndex !== index)
                  );
                })}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (validateDisposalEntry()) {
                        addDisposalEvent();
                      }
                    }}
                    disabled={pending}
                    className="btn-accent"
                  >
                    {pending ? 'Saving...' : 'Record disposal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDisposalImages([]);
                    }}
                    disabled={pending || disposalImages.length === 0}
                    className="btn-secondary"
                  >
                    Clear images
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </>
    );
  };

  const handleImportFile = (file: File) => {
    setStatusMessage(null);
    setError(null);
    setToolbarActionLoading('import');
    startTransition(async () => {
      try {
        const previewData = new FormData();
        previewData.set('mode', 'preview');
        previewData.set('file', file);
        const preview = await requestUpload<AssetImportPreviewResponse>(
          '/api/tenant/assets/import',
          previewData
        );

        if (preview.summary.errorCount > 0) {
          const firstIssue = preview.issues[0];
          setError(
            'Import preview found ' +
            String(preview.summary.errorCount) +
            ' issue(s). First: row ' +
            String(firstIssue.rowNumber) +
            ' ' +
            firstIssue.field +
            ' - ' +
            firstIssue.message
          );
          return;
        }

        const proceed = window.confirm(
          'Import preview ready: ' +
            String(preview.summary.createRows) +
            ' create, ' +
            String(preview.summary.updateRows) +
            ' update. Apply now?'
        );
        if (!proceed) {
          setStatusMessage('Import preview completed. Apply skipped.');
          return;
        }

        const applyData = new FormData();
        applyData.set('mode', 'apply');
        applyData.set('file', file);
        const result = await requestUpload<{ appliedRows: number }>(
          '/api/tenant/assets/import',
          applyData
        );
        setStatusMessage('Import applied for ' + String(result.appliedRows) + ' rows.');
        setPage(1);
        loadAssets({ page: 1 });
        loadSummary();
      } catch (importError) {
        setError(importError instanceof Error ? importError.message : 'Unable to import assets');
      } finally {
        setToolbarActionLoading((current) => (current === 'import' ? null : current));
      }
    });
  };

  const loadAssets = useCallback((overrides?: {
    page?: number;
    status?: 'all' | AssetStatus;
    holder?: 'all' | 'employee' | 'space' | 'unallocated';
    assetCategoryId?: string;
    vendorId?: string;
    hasWarranty?: AssetTriStateFilter;
    hasRental?: AssetTriStateFilter;
    hasAmc?: AssetTriStateFilter;
    search?: string;
    employeeName?: string;
    sortBy?: 'updatedAt' | 'assetName' | 'status';
    sortDirection?: 'asc' | 'desc';
  }) => {
    const requestId = assetsLoadRequestRef.current + 1;
    assetsLoadRequestRef.current = requestId;
    const nextPage = overrides?.page ?? page;
    const nextStatus = overrides?.status ?? filters.status;
    const nextHolder = overrides?.holder ?? filters.holder;
    const nextAssetCategoryId = overrides?.assetCategoryId ?? filters.assetCategoryId;
    const nextVendorId = overrides?.vendorId ?? filters.vendorId;
    const nextHasWarranty = overrides?.hasWarranty ?? filters.hasWarranty;
    const nextHasRental = overrides?.hasRental ?? filters.hasRental;
    const nextHasAmc = overrides?.hasAmc ?? filters.hasAmc;
    const nextSearch = overrides?.search ?? deferredSearch;
    const nextEmployeeName = overrides?.employeeName ?? deferredEmployeeName;
    const nextSortBy = overrides?.sortBy ?? filters.sortBy;
    const nextSortDirection = overrides?.sortDirection ?? filters.sortDirection;
    setError(null);
    setAssetsTableLoading(true);

    void (async () => {
      try {
        const query = new URLSearchParams({
          status: nextStatus,
          holder: nextHolder,
          assetCategoryId: nextAssetCategoryId,
          vendorId: nextVendorId,
          hasWarranty: nextHasWarranty,
          hasRental: nextHasRental,
          hasAmc: nextHasAmc,
          page: String(nextPage),
          pageSize: String(pageSize),
          sortBy: nextSortBy,
          sortDirection: nextSortDirection
        });
        if (nextSearch.trim()) {
          query.set('search', nextSearch.trim());
        }
        if (nextEmployeeName.trim()) {
          query.set('employeeName', nextEmployeeName.trim());
        }

        const response = await requestJson<AssetsResponse>(`/api/tenant/assets?${query.toString()}`);
        if (requestId !== assetsLoadRequestRef.current) {
          return;
        }
        setAssets(response.assets);
        setPageInfo(response.pageInfo);
      } catch (loadError) {
        if (requestId !== assetsLoadRequestRef.current) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : 'Unable to load assets');
      } finally {
        if (requestId !== assetsLoadRequestRef.current) {
          return;
        }
        setAssetsTableLoading(false);
        setToolbarActionLoading((current) => (current === 'refresh' ? null : current));
        setFilterActionLoading(null);
      }
    })();
  }, [
    deferredSearch,
    deferredEmployeeName,
    filters.holder,
    filters.assetCategoryId,
    filters.hasAmc,
    filters.hasRental,
    filters.hasWarranty,
    filters.sortBy,
    filters.sortDirection,
    filters.status,
    filters.vendorId,
    page,
    pageSize
  ]);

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

  const loadAssetSpaces = useCallback(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ assetSpaces: AssetSpace[] }>(
          '/api/tenant/asset-spaces?includeArchived=1'
        );
        setAssetSpaces(response.assetSpaces);
      } catch {
        // Keep the current space list visible even if refresh fails.
      }
    });
  }, [startTransition]);

  const loadAssetCategories = useCallback(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ assetCategories: AssetCategory[] }>(
          '/api/tenant/asset-categories?includeArchived=1'
        );
        setAssetCategories(response.assetCategories);
      } catch {
        // Keep current category list visible if refresh fails.
      }
    });
  }, [startTransition]);

  const loadVendors = useCallback(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ vendors: Vendor[] }>('/api/tenant/vendors?includeArchived=1');
        setVendors(response.vendors);
      } catch {
        // Keep the current vendor list visible if refresh fails.
      }
    });
  }, [startTransition]);

  const selectAssetCategory = (
    nextCategoryId: string,
    options?: {
      preserveAssetTag?: boolean;
    }
  ) => {
    setAssetCategoryId(nextCategoryId);
    const nextCategory = assetCategories.find((category) => category.id === nextCategoryId) ?? null;
    if (nextCategory) {
      setAssetCategory(nextCategory.categoryName);
      if (!options?.preserveAssetTag) {
        setAssetTag(nextCategory.nextGeneratedAssetCode);
      }
    } else {
      setAssetCategory('');
      setAssetTag('');
    }
  };

  const loadLifecycleData = useCallback((assetId: string) => {
    startTransition(async () => {
      setLifecycleLoading(true);
      try {
        const [statusResponse, maintenanceResponse, disposalResponse] = await Promise.all([
          requestJson<{ events: AssetStatusHistoryEvent[] }>(
            `/api/tenant/assets/${assetId}/status`
          ),
          requestJson<{ events: AssetMaintenanceEvent[] }>(
            `/api/tenant/assets/${assetId}/maintenance`
          ),
          requestJson<{ disposals: AssetDisposalEvent[] }>(
            `/api/tenant/assets/${assetId}/disposal`
          )
        ]);
        setStatusHistoryEvents(statusResponse.events);
        setMaintenanceEvents(maintenanceResponse.events);
        setDisposalEvents(disposalResponse.disposals);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load lifecycle history'
        );
      } finally {
        setLifecycleLoading(false);
      }
    });
  }, [startTransition]);

  useEffect(() => {
    if (!lifecycleAsset) {
      return undefined;
    }

    const assetId = lifecycleAsset.id;

    const refreshLifecycleData = () => {
      loadLifecycleData(assetId);
    };

    const intervalId = window.setInterval(refreshLifecycleData, 15000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshLifecycleData();
      }
    };
    const handleWindowFocus = () => {
      refreshLifecycleData();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [lifecycleAsset, loadLifecycleData]);

  useEffect(() => {
    const currentQuerySignature = JSON.stringify({
      page,
      status: filters.status,
      holder: filters.holder,
      assetCategoryId: filters.assetCategoryId,
      vendorId: filters.vendorId,
      hasWarranty: filters.hasWarranty,
      hasRental: filters.hasRental,
      hasAmc: filters.hasAmc,
      search: deferredSearch.trim(),
      employeeName: deferredEmployeeName.trim(),
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection
    });

    if (currentQuerySignature === lastAssetsQueryRef.current) {
      setFilterActionLoading(null);
      return;
    }
    lastAssetsQueryRef.current = currentQuerySignature;

    if (
      skipInitialLoad &&
      page === 1 &&
      filters.status === 'all' &&
      filters.holder === 'all' &&
      filters.assetCategoryId === 'all' &&
      filters.vendorId === 'all' &&
      filters.hasWarranty === 'all' &&
      filters.hasRental === 'all' &&
      filters.hasAmc === 'all' &&
      filters.sortBy === 'updatedAt' &&
      filters.sortDirection === 'desc' &&
      deferredSearch.trim().length === 0 &&
      deferredEmployeeName.trim().length === 0
    ) {
      setSkipInitialLoad(false);
      loadSummary();
      return;
    }

    loadAssets();
  }, [
    deferredSearch,
    deferredEmployeeName,
    filters.holder,
    filters.assetCategoryId,
    filters.hasAmc,
    filters.hasRental,
    filters.hasWarranty,
    filters.sortBy,
    filters.sortDirection,
    filters.status,
    filters.vendorId,
    loadAssets,
    loadSummary,
    page,
    skipInitialLoad
  ]);

  useEffect(() => {
    loadAssetSpaces();
  }, [loadAssetSpaces]);

  useEffect(() => {
    loadAssetCategories();
  }, [loadAssetCategories]);

  useEffect(() => {
    loadVendors();
  }, [loadVendors]);

  useEffect(() => {
    const previews = newImages.map((file) => ({
      id: file.name + '-' + String(file.lastModified) + '-' + String(file.size),
      url: URL.createObjectURL(file),
      name: file.name,
      size: file.size
    }));

    setNewImagePreviews(previews);

    return () => {
      previews.forEach((preview) => {
        URL.revokeObjectURL(preview.url);
      });
    };
  }, [newImages]);

  const resetForm = () => {
    setEditingAssetId(null);
    setEditingHasEmployeeAllocation(false);
    setEditingSpaceAllocationId(null);
    setEditingSpaceId(null);
    setAssignmentTarget('individual');
    setAssignableToEmployee(true);
    setSelectedDrawerSpaceId('');
    setAssetName('');
    setAssetTag('');
    setItemType('');
    setAssetCategory('');
    setAssetCategoryId('');
    setSerialNumber('');
    setManufacturer('');
    setModel('');
    setColor('');
    setVendorId('');
    setContents('');
    setSpecifications('');
    setPurchaseOrRentalPrice('');
    setWarrantyCost('');
    setIsWarranty(false);
    setWarrantyDueDate('');
    setIsRental(false);
    setRentalVendorId('');
    setRentalStartDate('');
    setRentalEndDate('');
    setRentalBillingCycle('');
    setRentalAmount('');
    setIsAmc(false);
    setAmcVendorId('');
    setAmcStartDate('');
    setAmcEndDate('');
    setAmcBillingCycle('');
    setAmcAmount('');
    setConditionStatus('unknown');
    setOrderNumber('');
    setRemarks('');
    setDescription('');
    setStatus('available');
    setProcuredOn('');
    setNewImages([]);
    setExistingImages([]);
    setEditingAssetRecord(null);
    setDrawerLoading(false);
    setDrawerOpen(false);
  };

  const resetSpaceDrawer = () => {
    setNewSpaceName('');
    setNewSpaceCode('');
    setNewSpaceDescription('');
    setArchiveSpaceTarget(null);
    setSpaceDrawerOpen(false);
    if (reopenAssetDrawerAfterSpace) {
      setDrawerOpen(true);
      setReopenAssetDrawerAfterSpace(false);
    }
  };

  const closeHistoryDrawer = () => {
    setHistoryForAsset(null);
    setHistoryItems([]);
    setHistoryLoading(false);
    setSelectedAllocationEvidence(null);
  };

  const closeLifecycleDrawer = () => {
    setLifecycleAsset(null);
    setStatusHistoryEvents([]);
    setMaintenanceEvents([]);
    setDisposalEvents([]);
    setLifecycleLoading(false);
    setSelectedDraftLifecycleImage(null);
    setLifecycleEntryDrawerMode(null);
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setSpaceDrawerOpen(false);
    closeHistoryDrawer();
    closeLifecycleDrawer();
    resetForm();
    if (activeAssetCategories.length > 0) {
      selectAssetCategory(activeAssetCategories[0].id);
    }
    setDrawerOpen(true);
  };

  const openEditDrawer = async (assetId: string) => {
    setStatusMessage(null);
    setError(null);
    setSpaceDrawerOpen(false);
    closeHistoryDrawer();
    closeLifecycleDrawer();
    setDrawerOpen(true);
    setEditingAssetRecord(null);
    setDrawerLoading(true);

    try {
      const response = await requestJson<{ asset: Asset }>(`/api/tenant/assets/${assetId}`);
      const asset = response.asset;
      setEditingAssetRecord(asset);
      setEditingAssetId(asset.id);
      setEditingHasEmployeeAllocation(Boolean(asset.currentAllocation));
      setEditingSpaceAllocationId(asset.currentSpaceAllocation?.id ?? null);
      setEditingSpaceId(asset.currentSpaceAllocation?.assetSpace.id ?? null);
      setAssignmentTarget(asset.currentSpaceAllocation ? 'common_space' : 'individual');
      setAssignableToEmployee(asset.assignableToEmployee);
      setSelectedDrawerSpaceId(asset.currentSpaceAllocation?.assetSpace.id ?? '');
      setAssetName(asset.assetName);
      setAssetTag(asset.assetTag ?? asset.assetCode);
      setItemType(asset.itemType ?? '');
      setAssetCategory(asset.assetCategory);
      const matchedCategory =
        assetCategories.find(
          (category) =>
            category.id === asset.assetCategoryId ||
            category.categoryName.toLowerCase() === asset.assetCategory.toLowerCase()
        ) ?? null;
      if (matchedCategory) {
        selectAssetCategory(matchedCategory.id, { preserveAssetTag: true });
      } else {
        setAssetCategoryId(asset.assetCategoryId ?? '');
      }
      setSerialNumber(asset.serialNumber ?? '');
      setManufacturer(asset.manufacturer ?? '');
      setModel(asset.model ?? '');
      setColor(asset.color ?? '');
      setVendorId(asset.vendorId ?? '');
      setContents(asset.contents ?? '');
      setSpecifications(asset.specifications ?? '');
      setPurchaseOrRentalPrice(asset.purchaseOrRentalPrice == null ? '' : String(asset.purchaseOrRentalPrice));
      setWarrantyCost(asset.warrantyCost == null ? '' : String(asset.warrantyCost));
      setIsWarranty(asset.isWarranty ?? false);
      setWarrantyDueDate(asset.warrantyDueDate ? asset.warrantyDueDate.slice(0, 10) : '');
      setIsRental(asset.isRental);
      setRentalVendorId(asset.rentalVendorId ?? '');
      setRentalStartDate(asset.rentalStartDate ? asset.rentalStartDate.slice(0, 10) : '');
      setRentalEndDate(asset.rentalEndDate ? asset.rentalEndDate.slice(0, 10) : '');
      setRentalBillingCycle(asset.rentalBillingCycle ?? '');
      setRentalAmount(
        asset.rentalAmount === null || asset.rentalAmount === undefined ? '' : String(asset.rentalAmount)
      );
      setIsAmc(Boolean(asset.isAmc));
      setAmcVendorId(asset.amcVendorId ?? '');
      setAmcStartDate(asset.amcStartDate ? asset.amcStartDate.slice(0, 10) : '');
      setAmcEndDate(asset.amcEndDate ? asset.amcEndDate.slice(0, 10) : '');
      setAmcBillingCycle(asset.amcBillingCycle ?? '');
      setAmcAmount(
        asset.amcAmount === null || asset.amcAmount === undefined ? '' : String(asset.amcAmount)
      );
      setConditionStatus(asset.conditionStatus);
      setOrderNumber(asset.orderNumber ?? '');
      setRemarks(asset.remarks ?? '');
      setDescription(asset.description || '');
      setStatus(asset.status === 'archived' ? 'available' : normalizeDisplayStatus(asset.status));
      setProcuredOn(asset.procuredOn ? asset.procuredOn.slice(0, 10) : '');
      setNewImages([]);
      setExistingImages(asset.images.map((image) => ({ ...image, markedForRemoval: false })));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load asset details');
      setDrawerOpen(false);
    } finally {
      setDrawerLoading(false);
    }
  };

  const submitAsset = () => {
    setStatusMessage(null);
    setError(null);
    const wantsCommonSpace = assignmentTarget === 'common_space';
    const hasCurrentSpaceAllocation = Boolean(editingSpaceAllocationId);

    if (wantsCommonSpace && !selectedDrawerSpaceId) {
      setError('Select a common space to continue.');
      return;
    }

    if (wantsCommonSpace && editingHasEmployeeAllocation) {
      setError('This asset is currently assigned to an employee. Release that assignment first.');
      return;
    }

    if (wantsCommonSpace && !hasCurrentSpaceAllocation && status !== 'available') {
      setError('For common space assignment, keep asset status as Available. It will be updated after assignment.');
      return;
    }

    if (!assetCategoryId) {
      setError('Select an asset category master to continue.');
      return;
    }
    if (!assetTag.trim()) {
      setError('Asset tag is required.');
      return;
    }
    if (isWarranty && !warrantyDueDate) {
      setError('Warranty due date is required when warranty is enabled.');
      return;
    }
    if (isRental && isAmc) {
      setError('Rental and AMC cannot both be enabled at the same time.');
      return;
    }
    if (
      isRental &&
      (!rentalVendorId ||
        !rentalStartDate ||
        !rentalEndDate ||
        !rentalBillingCycle ||
        !rentalAmount.trim())
    ) {
      setError('Rental requires vendor, start date, end date, billing cycle, and amount.');
      return;
    }
    if (
      isAmc &&
      (!amcVendorId || !amcStartDate || !amcEndDate || !amcBillingCycle || !amcAmount.trim())
    ) {
      setError('AMC requires vendor, start date, end date, billing cycle, and amount.');
      return;
    }

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('assetName', assetName);
        formData.set('assetTag', assetTag);
        formData.set('itemType', itemType);
        formData.set('assetCode', assetTag);
        formData.set('assetCategoryId', assetCategoryId);
        formData.set('assetCategory', selectedAssetCategory?.categoryName ?? assetCategory);
        formData.set('serialNumber', serialNumber);
        formData.set('manufacturer', manufacturer);
        formData.set('model', model);
        formData.set('color', color);
        formData.set('vendorId', vendorId);
        formData.set('contents', contents);
        formData.set('specifications', specifications);
        formData.set('purchaseOrRentalPrice', purchaseOrRentalPrice);
        formData.set('warrantyCost', warrantyCost);
        formData.set('isWarranty', String(isWarranty));
        formData.set('warrantyDueDate', warrantyDueDate);
        formData.set('isRental', String(isRental));
        formData.set('rentalVendorId', rentalVendorId);
        formData.set('rentalStartDate', rentalStartDate);
        formData.set('rentalEndDate', rentalEndDate);
        formData.set('rentalBillingCycle', rentalBillingCycle);
        formData.set('rentalAmount', rentalAmount);
        formData.set('isAmc', String(isAmc));
        formData.set('amcVendorId', amcVendorId);
        formData.set('amcStartDate', amcStartDate);
        formData.set('amcEndDate', amcEndDate);
        formData.set('amcBillingCycle', amcBillingCycle);
        formData.set('amcAmount', amcAmount);
        formData.set('conditionStatus', conditionStatus);
        formData.set('orderNumber', orderNumber);
        formData.set('remarks', remarks);
        formData.set('assignableToEmployee', String(assignableToEmployee));
        formData.set('description', description);
        formData.set('status', status);
        if (procuredOn) {
          formData.set('procuredOn', procuredOn);
        }

        newImages.forEach((file) => {
          formData.append('images', file);
        });
        let persistedAssetId = editingAssetId;

        if (editingAssetId) {
          const removeImageIds = existingImages
            .filter((image) => image.markedForRemoval)
            .map((image) => image.id);
          const imageOrder = existingImages
            .filter((image) => !image.markedForRemoval)
            .map((image) => image.id);

          formData.set('removeImageIds', JSON.stringify(removeImageIds));
          formData.set('imageOrder', JSON.stringify(imageOrder));

          const response = await requestForm<{ asset: Asset }>(
            `/api/tenant/assets/${editingAssetId}`,
            formData,
            'PATCH'
          );
          persistedAssetId = response.asset.id;
        } else {
          const response = await requestForm<{ asset: Asset }>('/api/tenant/assets', formData, 'POST');
          persistedAssetId = response.asset.id;
          setPage(1);
        }

        if (persistedAssetId && wantsCommonSpace) {
          if (hasCurrentSpaceAllocation) {
            if (editingSpaceId && editingSpaceId !== selectedDrawerSpaceId) {
              await requestJson<{ allocation: { id: string } }>(
                `/api/tenant/assets/${persistedAssetId}/space-release`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    nextAssetStatus: 'available'
                  })
                }
              );
              await requestJson<{ allocation: { id: string } }>(
                `/api/tenant/assets/${persistedAssetId}/space-allocate`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    assetSpaceId: selectedDrawerSpaceId
                  })
                }
              );
            }
          } else {
            await requestJson<{ allocation: { id: string } }>(
              `/api/tenant/assets/${persistedAssetId}/space-allocate`,
              {
                method: 'POST',
                body: JSON.stringify({
                  assetSpaceId: selectedDrawerSpaceId
                })
              }
            );
          }
        }

        if (persistedAssetId && !wantsCommonSpace && hasCurrentSpaceAllocation) {
          await requestJson<{ allocation: { id: string } }>(
            `/api/tenant/assets/${persistedAssetId}/space-release`,
            {
              method: 'POST',
              body: JSON.stringify({
                nextAssetStatus: 'available'
              })
            }
          );
        }

        if (editingAssetId) {
          setStatusMessage(
            wantsCommonSpace ? 'Asset updated and linked to common space.' : 'Asset updated.'
          );
        } else {
          setStatusMessage(
            wantsCommonSpace ? 'Asset created and linked to common space.' : 'Asset created.'
          );
        }

        resetForm();
        loadAssets({ page: editingAssetId ? page : 1 });
        loadSummary();
        if (!editingAssetId) {
          loadAssetCategories();
        }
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

  const submitCommonSpace = () => {
    const name = newSpaceName.trim();
    if (!name) {
      setError('Common space name is required.');
      return;
    }

    const code = newSpaceCode.trim() || null;
    const description = newSpaceDescription.trim() || null;
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<{ assetSpace: AssetSpace }>('/api/tenant/asset-spaces', {
          method: 'POST',
          body: JSON.stringify({
            name,
            code,
            description
          })
        });
        setStatusMessage('Common space created.');
        loadAssetSpaces();
        if (assignmentTarget === 'common_space' && !selectedDrawerSpaceId) {
          setSelectedDrawerSpaceId(response.assetSpace.id);
        }
        resetSpaceDrawer();
      } catch (spaceError) {
        setError(spaceError instanceof Error ? spaceError.message : 'Unable to create common space');
      }
    });
  };

  const selectCommonSpaceFromDrawer = (assetSpaceId: string) => {
    const selectedSpace = assetSpaces.find((space) => space.id === assetSpaceId);
    if (!selectedSpace || selectedSpace.archivedAt || !selectedSpace.isActive) {
      setError('Archived common spaces cannot be selected.');
      return;
    }
    setError(null);
    setSelectedDrawerSpaceId(assetSpaceId);
    setStatusMessage('Common space selected.');
    resetSpaceDrawer();
  };

  const openArchiveCommonSpaceModal = (space: AssetSpace) => {
    setStatusMessage(null);
    setError(null);
    if (space.archivedAt || !space.isActive) {
      setError('This common space is already archived.');
      return;
    }

    if (space.activeAllocationCount > 0) {
      setError(
        'Cannot archive "' +
        space.name +
        '" because ' +
        String(space.activeAllocationCount) +
        ' asset(s) are still assigned.'
      );
      return;
    }

    setArchiveSpaceTarget(space);
  };

  const closeArchiveCommonSpaceModal = () => {
    setArchiveSpaceTarget(null);
  };

  const archiveCommonSpaceFromDrawer = () => {
    if (!archiveSpaceTarget) {
      return;
    }

    const space = archiveSpaceTarget;
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ assetSpace: AssetSpace }>(`/api/tenant/asset-spaces/${space.id}`, {
          method: 'DELETE'
        });
        if (selectedDrawerSpaceId === space.id) {
          setSelectedDrawerSpaceId('');
        }
        setStatusMessage('Common space archived.');
        closeArchiveCommonSpaceModal();
        loadAssetSpaces();
      } catch (archiveError) {
        setError(
          archiveError instanceof Error ? archiveError.message : 'Unable to archive common space'
        );
      }
    });
  };

  const releaseFromSpace = (asset: Asset) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ allocation: { id: string } }>(
          `/api/tenant/assets/${asset.id}/space-release`,
          {
            method: 'POST',
            body: JSON.stringify({
              nextAssetStatus: 'available'
            })
          }
        );
        setStatusMessage('Asset released from common space.');
        loadAssets({ page });
        loadSummary();
      } catch (releaseError) {
        setError(
          releaseError instanceof Error
            ? releaseError.message
            : 'Unable to release asset from common space'
        );
      }
    });
  };

  const openHistoryDrawer = (asset: Asset) => {
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(false);
    setSpaceDrawerOpen(false);
    closeLifecycleDrawer();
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

  const getAllocationEvidenceLabel = (event: AssetAllocationHistoryItem['events'][number]) => {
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
      typeof (payloadJson as { acknowledgementContext?: unknown }).acknowledgementContext === 'string'
        ? (payloadJson as { acknowledgementContext?: string }).acknowledgementContext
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

  const openLifecycleSection = (asset: Asset) => {
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(false);
    setSpaceDrawerOpen(false);
    closeHistoryDrawer();
    setSelectedLifecycleImage(null);
    setSelectedDraftLifecycleImage(null);
    setLifecycleAsset(asset);
    setLifecycleStatus(normalizeDisplayStatus(asset.status));
    setLifecycleStatusNotes('');
    setLifecycleStatusImages([]);
    setMaintenanceDate(new Date().toISOString().slice(0, 10));
    setMaintenanceEventType('issue_logged');
    setMaintenanceNotes('');
    setMaintenanceVendorId('');
    setMaintenanceCost('');
    setMaintenanceImages([]);
    setDisposalDate(new Date().toISOString().slice(0, 10));
    setDisposalMethod('');
    setDisposalReason('');
    setDisposalRemarks('');
    setDisposalImages([]);
    setLifecycleEntryDrawerMode(null);
    loadLifecycleData(asset.id);
  };

  const refreshLifecycleAsset = async (assetId: string) => {
    const response = await requestJson<{ asset: Asset }>(`/api/tenant/assets/${assetId}`);
    setLifecycleAsset(response.asset);
    setLifecycleStatus(normalizeDisplayStatus(response.asset.status));
  };

  const changeLifecycleStatus = () => {
    if (!lifecycleAsset) {
      return;
    }
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('status', lifecycleStatus);
        if (lifecycleStatusNotes.trim()) {
          formData.set('notes', lifecycleStatusNotes.trim());
        }
        lifecycleStatusImages.forEach((file) => {
          formData.append('images', file);
        });

        const response = await requestForm<{ asset: Asset }>(
          `/api/tenant/assets/${lifecycleAsset.id}/status`,
          formData,
          'POST'
        );
        setLifecycleAsset(response.asset);
        setLifecycleStatus(normalizeDisplayStatus(response.asset.status));
        setLifecycleStatusNotes('');
        setLifecycleStatusImages([]);
        setSelectedDraftLifecycleImage(null);
        setStatusMessage('Asset status updated.');
        loadAssets();
        loadSummary();
      } catch (statusChangeError) {
        setError(
          statusChangeError instanceof Error
            ? statusChangeError.message
            : 'Unable to update asset status'
        );
      }
    });
  };

  const addMaintenanceEvent = () => {
    if (!lifecycleAsset) {
      return;
    }
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        if (maintenanceDate) {
          formData.set('eventDate', new Date(maintenanceDate).toISOString());
        }
        formData.set('eventType', maintenanceEventType);
        if (maintenanceNotes.trim()) {
          formData.set('notes', maintenanceNotes.trim());
        }
        if (maintenanceEventAllowsVendor && maintenanceVendorId.trim()) {
          formData.set('vendorId', maintenanceVendorId.trim());
        }
        if (maintenanceEventAllowsCost && maintenanceCost.trim()) {
          formData.set('costAmount', maintenanceCost.trim());
        }
        maintenanceImages.forEach((file) => {
          formData.append('images', file);
        });

        await requestForm<{ event: AssetMaintenanceEvent }>(
          `/api/tenant/assets/${lifecycleAsset.id}/maintenance`,
          formData,
          'POST'
        );
        setMaintenanceNotes('');
        setMaintenanceVendorId('');
        setMaintenanceCost('');
        setMaintenanceImages([]);
        setSelectedDraftLifecycleImage(null);
        await refreshLifecycleAsset(lifecycleAsset.id);
        loadLifecycleData(lifecycleAsset.id);
        loadAssets();
        loadSummary();
        setStatusMessage('Maintenance event added.');
      } catch (maintenanceError) {
        setError(
          maintenanceError instanceof Error ? maintenanceError.message : 'Unable to add maintenance event'
        );
      }
    });
  };

  const addDisposalEvent = () => {
    if (!lifecycleAsset) {
      return;
    }
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        if (disposalDate) {
          formData.set('disposalDate', new Date(disposalDate).toISOString());
        }
        formData.set('disposalMethod', disposalMethod.trim());
        formData.set('disposalReason', disposalReason.trim());
        if (disposalRemarks.trim()) {
          formData.set('remarks', disposalRemarks.trim());
        }
        disposalImages.forEach((file) => {
          formData.append('images', file);
        });

        const response = await requestForm<{ disposal: AssetDisposalEvent; asset: Asset }>(
          `/api/tenant/assets/${lifecycleAsset.id}/disposal`,
          formData,
          'POST'
        );
        setLifecycleAsset(response.asset);
        setLifecycleStatus(normalizeDisplayStatus(response.asset.status));
        setDisposalMethod('');
        setDisposalReason('');
        setDisposalRemarks('');
        setDisposalImages([]);
        setSelectedDraftLifecycleImage(null);
        loadLifecycleData(lifecycleAsset.id);
        loadAssets();
        loadSummary();
        setStatusMessage('Asset disposal recorded.');
      } catch (disposalError) {
        setError(disposalError instanceof Error ? disposalError.message : 'Unable to dispose asset');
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
    if (page === 1 && areAssetFiltersEqual(filters, draftFilters)) {
      return;
    }
    setStatusMessage(null);
    setFilterActionLoading('apply');
    setPage(1);
    setFilters({
      status: draftFilters.status,
      holder: draftFilters.holder,
      assetCategoryId: draftFilters.assetCategoryId,
      vendorId: draftFilters.vendorId,
      hasWarranty: draftFilters.hasWarranty,
      hasRental: draftFilters.hasRental,
      hasAmc: draftFilters.hasAmc,
      search: draftFilters.search,
      employeeName: draftFilters.employeeName,
      sortBy: draftFilters.sortBy,
      sortDirection: draftFilters.sortDirection
    });
  };

  const resetFilters = () => {
    setStatusMessage(null);
    setFilterActionLoading('reset');
    setDraftFilters(DEFAULT_ASSET_FILTERS);
    setPage(1);
    setFilters(DEFAULT_ASSET_FILTERS);
  };

  const applyPageSize = (nextSize: number) => {
    const sanitized = Math.min(1000, Math.max(1, Number.isFinite(nextSize) ? nextSize : 10));
    setPageSize(sanitized);
    setCustomPageSize(String(sanitized));
    setPage(1);
  };

  const buildCsvRows = (rowsSource: Asset[]) => {
    return rowsSource.map((asset) => [
      asset.assetName,
      asset.assetCategory,
      asset.vendor
        ? asset.vendor.vendorName + (asset.vendor.vendorCode ? ' (' + asset.vendor.vendorCode + ')' : '')
        : '',
      asset.assetTag ?? asset.assetCode,
      asset.serialNumber ?? '',
      asset.status,
      asset.currentAllocation?.employee.displayName ?? asset.currentUserDisplayName ?? '',
      asset.currentAllocation?.employee.employeeCode ?? '',
      asset.currentAllocation?.employee.email ?? '',
      formatDisplayDate(asset.currentAllocation?.allocationDate, '', dateDisplaySettings),
      String(asset.images.length)
    ]);
  };

  const downloadCsv = () => {
    setToolbarActionLoading('export');
    startTransition(async () => {
      try {
        const filteredAssets: Asset[] = [];
        let nextPage = 1;
        let totalPages = 1;

        while (nextPage <= totalPages) {
          const query = new URLSearchParams({
            status: filters.status,
            holder: filters.holder,
            assetCategoryId: filters.assetCategoryId,
            vendorId: filters.vendorId,
            hasWarranty: filters.hasWarranty,
            hasRental: filters.hasRental,
            hasAmc: filters.hasAmc,
            page: String(nextPage),
            pageSize: '1000',
            sortBy: filters.sortBy,
            sortDirection: filters.sortDirection
          });
          if (filters.search.trim()) {
            query.set('search', filters.search.trim());
          }
          const response = await requestJson<AssetsResponse>(`/api/tenant/assets?${query.toString()}`);
          filteredAssets.push(...response.assets);
          totalPages = response.pageInfo.totalPages;
          nextPage += 1;
        }

        triggerCsvDownload(
          'assets.csv',
          buildCsv(
            [
              'Asset',
              'Category',
              'Vendor',
              'Asset Tag',
              'Serial',
              'Status',
              'Allocated To',
              'Allocated Employee Code',
              'Allocated Email',
              'Allocation Date',
              'Images'
            ],
            buildCsvRows(filteredAssets)
          )
        );
      } catch (exportError) {
        setError(exportError instanceof Error ? exportError.message : 'Unable to export assets');
      } finally {
        setToolbarActionLoading(null);
      }
    });
  };

  const renderLifecycleImages = (images: LifecycleImage[]) => {
    if (images.length === 0) {
      return <span className="text-[color:var(--text-muted)]">-</span>;
    }

    return (
      <div className="flex flex-wrap items-center gap-2">
        {images.slice(0, 3).map((image) => (
          <button
            key={image.id}
            type="button"
            onClick={() => {
              setSelectedLifecycleImage(image);
            }}
            className="group overflow-hidden rounded-xl border border-[color:var(--border)] bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[color:var(--brand)]"
            title={image.fileName}
          >
            <Image
              src={image.fileUrl}
              alt={image.fileName}
              width={56}
              height={56}
              unoptimized
              className="h-14 w-14 object-cover"
            />
          </button>
        ))}
        {images.length > 3 ? (
          <span className="rounded-full border border-[color:var(--border)] bg-slate-50 px-2.5 py-1 text-xs font-medium text-[color:var(--text-muted)]">
            +{images.length - 3} more
          </span>
        ) : null}
      </div>
    );
  };

  const renderDraftImageTray = (
    previews: DraftLifecycleImagePreview[],
    onRemove: (index: number) => void
  ) => {
    if (previews.length === 0) {
      return null;
    }

    return (
      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-slate-50 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-900">Selected images preview</p>
          <p className="text-xs text-[color:var(--text-muted)]">
            {previews.length} selected
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {previews.map((preview, index) => (
            <div
              key={preview.id}
              className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white shadow-sm"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedDraftLifecycleImage(preview);
                }}
                className="block w-full text-left"
                title={`Preview ${preview.fileName}`}
              >
                <Image
                  src={preview.previewUrl}
                  alt={preview.fileName}
                  width={640}
                  height={288}
                  unoptimized
                  className="h-36 w-full object-cover"
                />
              </button>
              <div className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {preview.fileName}
                  </p>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    {formatFileSize(preview.fileSizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRemove(index);
                  }}
                  className="btn-secondary !px-3 !py-1.5"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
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
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setToolbarActionLoading('refresh');
                loadAssets({ page });
              }}
              className="btn-secondary"
              disabled={toolbarActionLoading !== null || assetsTableLoading}
            >
              {toolbarActionLoading === 'refresh' ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={() => {
                downloadCsv();
              }}
              className="btn-secondary"
              disabled={toolbarActionLoading !== null || assetsTableLoading}
            >
              {toolbarActionLoading === 'export' ? 'Exporting...' : 'Export'}
            </button>
            <button
              type="button"
              onClick={() => {
                importInputRef.current?.click();
              }}
              className="btn-secondary"
              disabled={toolbarActionLoading !== null || assetsTableLoading}
            >
              {toolbarActionLoading === 'import' ? 'Importing...' : 'Import CSV'}
            </button>
            <button
              type="button"
              onClick={() => {
                openCreateDrawer();
              }}
              className="btn-primary"
            >
              Add asset
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  handleImportFile(file);
                }
                event.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => {
                setShowHelp((current) => !current);
              }}
              className="ml-auto flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-strong)] bg-white text-lg font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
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
            <AssetImportPanel
              onImported={() => {
                setPage(1);
                loadAssets({ page: 1 });
                loadSummary();
              }}
            />
          ) : null}

          <div className="filter-bar">
            <label className="space-y-1">
              <FormLabel>Search</FormLabel>
              <input
                value={draftFilters.search}
                onChange={(event) => {
                  const nextSearch = event.target.value;
                  setDraftFilters((current) => ({ ...current, search: nextSearch }));
                  setPage(1);
                  setFilters((current) => ({ ...current, search: nextSearch }));
                }}
                className="control-input"
                placeholder="Search assets"
              />
            </label>
            <label className="space-y-1">
              <FormLabel>Employee Name</FormLabel>
              <input
                value={draftFilters.employeeName}
                onChange={(event) => {
                  const nextEmployee = event.target.value;
                  setDraftFilters((current) => ({ ...current, employeeName: nextEmployee }));
                  setPage(1);
                  setFilters((current) => ({ ...current, employeeName: nextEmployee }));
                }}
                className="control-input"
                placeholder="Search by employee"
              />
            </label>
            <label className="space-y-1">
              <FormLabel>Asset Category</FormLabel>
              <select
                value={draftFilters.assetCategoryId}
                onChange={(event) => {
                  const nextAssetCategoryId = event.target.value;
                  setDraftFilters((current) => ({
                    ...current,
                    assetCategoryId: nextAssetCategoryId
                  }));
                }}
                className="control-input"
              >
                <option value="all">All categories</option>
                {assetCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.categoryName}
                    {category.categoryCode ? ' (' + category.categoryCode + ')' : ''}
                    {category.archivedAt || !category.isActive ? ' [Archived]' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <FormLabel>Vendor</FormLabel>
              <select
                value={draftFilters.vendorId}
                onChange={(event) => {
                  const nextVendorId = event.target.value;
                  setDraftFilters((current) => ({ ...current, vendorId: nextVendorId }));
                }}
                className="control-input"
              >
                <option value="all">All vendors</option>
                {vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.vendorName}
                    {vendor.vendorCode ? ' (' + vendor.vendorCode + ')' : ''}
                    {vendor.archivedAt || !vendor.isActive ? ' [Archived]' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <FormLabel>Status</FormLabel>
              <select
                value={draftFilters.status}
                onChange={(event) => {
                  const nextFilter = event.target.value as 'all' | AssetStatus;
                  setDraftFilters((current) => ({ ...current, status: nextFilter }));
                }}
                className="control-input"
              >
                <option value="all">All statuses</option>
                <option value="available">Available</option>
                <option value="allocated">Allocated</option>
                <option value="under_maintenance">Under maintenance</option>
                <option value="retired">Retired</option>
                <option value="disposed">Disposed</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="space-y-1">
              <FormLabel>Warranty</FormLabel>
              <select
                value={draftFilters.hasWarranty}
                onChange={(event) => {
                  setDraftFilters((current) => ({
                    ...current,
                    hasWarranty: event.target.value as AssetTriStateFilter
                  }));
                }}
                className="control-input"
              >
                <option value="all">All assets</option>
                <option value="yes">Warranty only</option>
                <option value="no">No warranty</option>
              </select>
            </label>
            <label className="space-y-1">
              <FormLabel>Rental</FormLabel>
              <select
                value={draftFilters.hasRental}
                onChange={(event) => {
                  setDraftFilters((current) => ({
                    ...current,
                    hasRental: event.target.value as AssetTriStateFilter
                  }));
                }}
                className="control-input"
              >
                <option value="all">All assets</option>
                <option value="yes">Rental only</option>
                <option value="no">No rental</option>
              </select>
            </label>
            <label className="space-y-1">
              <FormLabel>AMC</FormLabel>
              <select
                value={draftFilters.hasAmc}
                onChange={(event) => {
                  setDraftFilters((current) => ({
                    ...current,
                    hasAmc: event.target.value as AssetTriStateFilter
                  }));
                }}
                className="control-input"
              >
                <option value="all">All assets</option>
                <option value="yes">AMC only</option>
                <option value="no">No AMC</option>
              </select>
            </label>
            <label className="space-y-1">
              <FormLabel>Rows per page</FormLabel>
              <select
                value={pageSizeMode === 'custom' ? 'custom' : String(pageSize)}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === 'custom') {
                    setPageSizeMode('custom');
                    return;
                  }
                  setPageSizeMode('preset');
                  applyPageSize(Number(value));
                }}
                className="control-input min-w-[10rem]"
                title="Rows per page"
              >
                {PAGE_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    Show {option}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </label>
            {pageSizeMode === 'custom' ? (
              <label className="space-y-1">
                <FormLabel>Custom rows</FormLabel>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={customPageSize}
                  onChange={(event) => {
                    setCustomPageSize(event.target.value);
                  }}
                  onBlur={() => {
                    applyPageSize(Number(customPageSize));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      applyPageSize(Number(customPageSize));
                    }
                  }}
                  className="control-input w-28"
                  placeholder="1-1000"
                  title="Custom rows per page"
                />
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                applyFilters();
              }}
              className="btn-primary"
              disabled={filterActionLoading === 'apply'}
            >
              {filterActionLoading === 'apply' ? 'Applying...' : 'Apply filters'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetFilters();
              }}
              className="btn-secondary"
              disabled={filterActionLoading === 'reset'}
            >
              Reset
            </button>
          </div>

          <div className="table-shell max-h-[600px] overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Sr</th>
                  <th className="px-4 py-3 font-semibold">Asset</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Vendor</th>
                  <th className="px-4 py-3 font-semibold">Asset Tag / Serial</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Badges</th>
                  <th className="px-4 py-3 font-semibold">Allocated to</th>
                  <th className="px-4 py-3 font-semibold">Receipt</th>
                  <th className="px-4 py-3 font-semibold">Images</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {assetsTableLoading ? (
                  Array.from({ length: 8 }).map((_, index) => (
                    <tr
                      key={'skeleton-row-' + String(index)}
                      className="border-t border-[color:var(--border)]"
                    >
                      <td className="px-4 py-4">
                        <div className="h-4 w-8 animate-pulse rounded bg-slate-200" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                        <div className="mt-2 h-3 w-24 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                        <div className="mt-2 h-3 w-16 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                        <div className="mt-2 h-3 w-20 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-7 w-24 animate-pulse rounded-full bg-slate-200" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                        <div className="mt-2 h-3 w-16 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-6 animate-pulse rounded bg-slate-200" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                        <div className="mt-2 h-3 w-24 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex gap-2">
                          <div className="h-8 w-16 animate-pulse rounded-full bg-slate-200" />
                          <div className="h-8 w-16 animate-pulse rounded-full bg-slate-200" />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : assets.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-6 text-[color:var(--text-muted)]">
                      No assets found.
                    </td>
                  </tr>
                ) : (
                  assets.map((asset, index) => {
                    const rowStatus = normalizeDisplayStatus(asset.status);
                    const receiptLabel = asset.currentAllocation
                      ? asset.currentAllocation.employeeAcknowledged
                        ? 'Receipt acknowledged'
                        : 'Receipt acknowledgement pending'
                      : 'Not allocated';
                    return (
                      <tr key={asset.id} className="border-t border-[color:var(--border)]">
                        <td className="px-4 py-4 text-slate-700">
                          {(page - 1) * pageSize + index + 1}
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-medium text-slate-900">{asset.assetName}</p>
                          <p className="text-xs text-[color:var(--text-muted)]">
                            Updated {formatDisplayDate(asset.updatedAt, '--', dateDisplaySettings)}
                          </p>
                        </td>
                        <td className="px-4 py-4">{asset.assetCategory}</td>
                        <td className="px-4 py-4">
                          {asset.vendor ? (
                            <>
                              <p className="font-medium text-slate-900">{asset.vendor.vendorName}</p>
                              <p className="text-xs text-[color:var(--text-muted)]">
                                {asset.vendor.vendorCode ?? 'No vendor code'}
                              </p>
                            </>
                          ) : (
                            <span className="text-[color:var(--text-muted)]">No vendor</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <p>{asset.assetTag ?? asset.assetCode}</p>
                          <p className="text-xs text-[color:var(--text-muted)]">
                            {asset.serialNumber ?? 'No serial'}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={
                              rowStatus === 'available'
                                ? 'status-pill-success'
                                : rowStatus === 'allocated'
                                  ? 'status-pill-brand'
                                  : rowStatus === 'under_maintenance'
                                    ? 'status-pill-warning'
                                    : 'status-pill-neutral'
                            }
                          >
                            {rowStatus.replaceAll('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            {asset.isWarranty ? (
                              <span className="status-pill-success">Warranty</span>
                            ) : null}
                            {asset.isRental ? (
                              <span className="status-pill-brand">Rental</span>
                            ) : null}
                            {asset.isAmc ? <span className="status-pill-warning">AMC</span> : null}
                            {!asset.isWarranty && !asset.isRental && !asset.isAmc ? (
                              <span className="text-[color:var(--text-muted)]">None</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          {asset.currentAllocation ? (
                            <>
                              <p className="font-medium text-slate-900">
                                Employee: {asset.currentAllocation.employee.displayName}
                              </p>
                              <p className="text-xs text-[color:var(--text-muted)]">
                                Since {formatDisplayDate(asset.currentAllocation.allocationDate, '--', dateDisplaySettings)}
                              </p>
                            </>
                          ) : asset.currentSpaceAllocation ? (
                            <>
                              <p className="font-medium text-slate-900">
                                Space: {asset.currentSpaceAllocation.assetSpace.name}
                              </p>
                              <p className="text-xs text-[color:var(--text-muted)]">
                                Since {formatDisplayDate(asset.currentSpaceAllocation.allocationDate, '--', dateDisplaySettings)}
                              </p>
                            </>
                          ) : (
                            <span className="text-[color:var(--text-muted)]">Not allocated</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          {asset.currentAllocation ? (
                            <div className="space-y-2">
                              <span
                                className={
                                  asset.currentAllocation.employeeAcknowledged
                                    ? 'status-pill-success'
                                    : 'status-pill-warning'
                                }
                              >
                                {receiptLabel}
                              </span>
                              <p className="text-xs text-[color:var(--text-muted)]">
                                {asset.currentAllocation.employeeAcknowledgedAt
                                  ? `Recorded ${formatDisplayDate(asset.currentAllocation.employeeAcknowledgedAt, '--', dateDisplaySettings)}`
                                  : 'Awaiting employee receipt acknowledgement'}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[color:var(--text-muted)]">-</span>
                          )}
                        </td>
                        <td className="px-4 py-4">{asset.images.length}</td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            {!asset.currentAllocation && asset.currentSpaceAllocation ? (
                              <button
                                type="button"
                                onClick={() => {
                                  releaseFromSpace(asset);
                                }}
                                className="btn-secondary !rounded-full !px-4 !py-2"
                              >
                                Release space
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                void openEditDrawer(asset.id);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                              disabled={asset.status === 'archived'}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                openHistoryDrawer(asset);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                            >
                              History
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                openLifecycleSection(asset);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                              disabled={asset.status === 'archived'}
                            >
                              Lifecycle
                            </button>
                            {asset.status === 'archived' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  restoreAsset(asset.id);
                                }}
                                className="btn-primary !rounded-full !px-4 !py-2"
                              >
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  archiveAsset(asset.id);
                                }}
                                className="btn-accent !rounded-full !px-4 !py-2"
                              >
                                Archive
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pageInfo ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--text-muted)]">
                Page {pageInfo.page} of {pageInfo.totalPages} - {pageInfo.total} assets
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPage((current) => Math.max(1, current - 1));
                  }}
                  disabled={pending || pageInfo.page <= 1}
                  className="btn-secondary"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPage((current) => Math.min(pageInfo.totalPages, current + 1));
                  }}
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
        <>
          <button
            type="button"
            aria-label="Close history drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              closeHistoryDrawer();
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Asset history</p>
                <HeadingWithInfo
                  title={historyForAsset.assetName}
                  description="Track who held this asset, when it was assigned, and when it was returned."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show asset history information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  closeHistoryDrawer();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>
            <div className="relative mt-8">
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
                  <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Employee</th>
                      <th className="px-4 py-3 font-semibold">Allocated</th>
                      <th className="px-4 py-3 font-semibold">Returned</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Receipt</th>
                      <th className="px-4 py-3 font-semibold">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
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
                          <td className="px-4 py-4">{formatDisplayDate(item.allocationDate, '--', dateDisplaySettings)}</td>
                          <td className="px-4 py-4">
                            {item.actualReturnDate ? formatDisplayDate(item.actualReturnDate, '-', dateDisplaySettings) : '-'}
                          </td>
                          <td className="px-4 py-4">
                            <span className="status-pill-neutral">{item.status}</span>
                            <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                              {item.employeeAcknowledged
                                ? 'Receipt acknowledged'
                                : 'Receipt acknowledgement pending'}
                            </p>
                            <p className="text-xs text-[color:var(--text-soft)]">
                              {item.employeeAcknowledgedAt
                                ? `Recorded ${formatDisplayDate(item.employeeAcknowledgedAt, '--', dateDisplaySettings)}`
                                : 'Awaiting employee receipt acknowledgement'}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            {(() => {
                              const evidenceEvents = item.events.filter(
                                (event) => event.images.length > 0
                              );

                              if (!evidenceEvents.length) {
                                return (
                                  <span className="text-xs text-[color:var(--text-muted)]">
                                    No evidence
                                  </span>
                                );
                              }

                              return (
                                <div className="flex flex-wrap gap-2">
                                  {evidenceEvents.map((event) => (
                                    <button
                                      key={event.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedAllocationEvidence({
                                          allocation: item,
                                          event,
                                          image: event.images[0]
                                        });
                                      }}
                                      className="btn-secondary !rounded-full !px-4 !py-2"
                                    >
                                      {getAllocationEvidenceLabel(event)} ({event.images.length})
                                    </button>
                                  ))}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-4">{item.notes ?? '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {lifecycleAsset ? (
        <>
          <button
            type="button"
            aria-label="Close lifecycle drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              closeLifecycleDrawer();
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Asset lifecycle</p>
                <HeadingWithInfo
                  title={lifecycleAsset.assetName}
                  description="Change status, record maintenance, and capture disposal records for this asset."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show asset lifecycle information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  closeLifecycleDrawer();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>
            {statusMessage ? <p className="mt-4 feedback-success">{statusMessage}</p> : null}
            {error ? <p className="mt-4 feedback-error">{error}</p> : null}
            <div className="mt-8 space-y-6">

              <section className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <p className="text-sm font-semibold text-slate-900">Current Lifecycle Snapshot</p>
                <div className="mt-3 grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <p>
                    <span className="font-medium text-slate-900">Status:</span>{' '}
                    {normalizeDisplayStatus(lifecycleAsset.status).replaceAll('_', ' ')}
                  </p>
                  <p>
                    <span className="font-medium text-slate-900">Disposed at:</span>{' '}
                    {lifecycleAsset.disposedAt ? formatDisplayDate(lifecycleAsset.disposedAt, '-', dateDisplaySettings) : '-'}
                  </p>
                  <p>
                    <span className="font-medium text-slate-900">Disposal reason:</span>{' '}
                    {lifecycleAsset.disposalReason ?? '-'}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        loadLifecycleData(lifecycleAsset.id);
                      }}
                      disabled={pending}
                      className="btn-secondary"
                    >
                      Refresh lifecycle logs
                    </button>
                  </div>
                </div>
              </section>
              <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-white">
                <div className="flex flex-wrap items-start justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Status Update</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Capture the operational status change and attach evidence images.
                    </p>
                    <p className="mt-2 text-xs text-[color:var(--text-muted)]">{statusWorkflowSummary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusLifecycleSectionOpen((current) => !current);
                    }}
                    className="btn-secondary"
                  >
                    {statusLifecycleSectionOpen ? 'Collapse' : 'Expand'}
                  </button>
                </div>
                {statusLifecycleSectionOpen ? (
                  <div className="border-t border-[color:var(--border-soft)] p-4">
                    <div className="space-y-3">
                      <div>
                        <p className="section-label">Status Update Log</p>
                        <h3 className="text-xl font-semibold text-slate-900">Status Update Log</h3>
                      </div>
                      <div className="table-shell overflow-x-auto">
                        <table className="min-w-full text-sm">
                          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Changed on</th>
                              <th className="px-4 py-3 font-semibold">From</th>
                              <th className="px-4 py-3 font-semibold">To</th>
                              <th className="px-4 py-3 font-semibold">Notes</th>
                              <th className="px-4 py-3 font-semibold">Images</th>
                              <th className="px-4 py-3 font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {statusHistoryEvents.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
                                  {lifecycleLoading ? 'Loading status history...' : 'No status changes yet.'}
                                </td>
                              </tr>
                            ) : (
                              statusHistoryEvents.map((event) => (
                                <tr key={event.id} className="border-t border-[color:var(--border)]">
                                  <td className="px-4 py-4">{formatDisplayDate(event.createdAt, '--', dateDisplaySettings)}</td>
                                  <td className="px-4 py-4">{event.previousStatus?.replaceAll('_', ' ') ?? '-'}</td>
                                  <td className="px-4 py-4">{event.nextStatus?.replaceAll('_', ' ') ?? '-'}</td>
                                  <td className="px-4 py-4">{event.notes ?? '-'}</td>
                                  <td className="px-4 py-4">{renderLifecycleImages(event.images)}</td>
                                  <td className="px-4 py-4">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        openLifecycleDeleteConfirm({
                                          type: 'status',
                                          eventId: event.id,
                                          label: `status update on ${formatDisplayDate(event.createdAt, '--', dateDisplaySettings)}`
                                        });
                                      }}
                                      className="btn-danger"
                                    >
                                      Delete
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border-soft)] pt-4">
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Open the form to add a new status update.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            openLifecycleEntryDrawer('status');
                          }}
                          className="btn-secondary"
                        >
                          Add entry
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-white">
                <div className="flex flex-wrap items-start justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Maintenance Entry</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Log repair, audit, and issue-handling events with supporting images.
                    </p>
                    <p className="mt-2 text-xs text-[color:var(--text-muted)]">{maintenanceWorkflowSummary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMaintenanceLifecycleSectionOpen((current) => !current);
                    }}
                    className="btn-secondary"
                  >
                    {maintenanceLifecycleSectionOpen ? 'Collapse' : 'Expand'}
                  </button>
                </div>
                {maintenanceLifecycleSectionOpen ? (
                  <div className="border-t border-[color:var(--border-soft)] p-4">
                    <div className="space-y-3">
                      <div>
                        <p className="section-label">Lifecycle Event Log</p>
                        <h3 className="text-xl font-semibold text-slate-900">Maintenance Log</h3>
                      </div>
                      <div className="table-shell overflow-x-auto">
                        <table className="min-w-full text-sm">
                          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Maintenance date</th>
                              <th className="px-4 py-3 font-semibold">Type</th>
                              <th className="px-4 py-3 font-semibold">Acknowledgement</th>
                              <th className="px-4 py-3 font-semibold">Vendor</th>
                              <th className="px-4 py-3 font-semibold">Cost</th>
                              <th className="px-4 py-3 font-semibold">Notes</th>
                              <th className="px-4 py-3 font-semibold">Images</th>
                              <th className="px-4 py-3 font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {maintenanceEvents.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="px-4 py-6 text-[color:var(--text-muted)]">
                                  {lifecycleLoading ? 'Loading maintenance entries...' : 'No maintenance entries yet.'}
                                </td>
                              </tr>
                            ) : (
                              maintenanceEvents.map((event) => (
                                <tr key={event.id} className="border-t border-[color:var(--border)]">
                                  <td className="px-4 py-4">{formatDisplayDate(event.eventDate, '--', dateDisplaySettings)}</td>
                                  <td className="px-4 py-4">{event.eventType.replaceAll('_', ' ')}</td>
                                  <td className="px-4 py-4">
                                    <span
                                      className={
                                        event.eventType === 'issue_logged' ||
                                        event.eventType === 'issue_resolved'
                                          ? event.employeeAcknowledged
                                            ? 'status-pill-success'
                                            : 'status-pill-warning'
                                          : 'status-pill-neutral'
                                      }
                                    >
                                      {event.eventType === 'issue_logged' ||
                                      event.eventType === 'issue_resolved'
                                        ? event.employeeAcknowledged
                                          ? event.eventType === 'issue_logged'
                                            ? 'Issue logged acknowledged'
                                            : 'Issue resolved acknowledged'
                                          : event.eventType === 'issue_logged'
                                            ? 'Issue logged acknowledgement pending'
                                            : 'Issue resolved acknowledgement pending'
                                        : 'Not required'}
                                    </span>
                                    <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                                      {event.eventType === 'issue_logged' ||
                                      event.eventType === 'issue_resolved'
                                        ? event.employeeAcknowledgedAt
                                          ? `Recorded ${formatDisplayDate(event.employeeAcknowledgedAt, '--', dateDisplaySettings)}`
                                          : 'Employee confirmation required'
                                        : 'Log-only maintenance event'}
                                    </p>
                                    {event.employeeAcknowledgement ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedMaintenanceAcknowledgement(event);
                                        }}
                                        className="btn-secondary mt-3 !rounded-full !px-4 !py-2"
                                      >
                                        View confirmation
                                      </button>
                                    ) : null}
                                  </td>
                                  <td className="px-4 py-4">
                                    {event.vendor?.vendorName
                                      ? event.vendor.vendorName +
                                      (event.vendor.vendorCode ? ` (${event.vendor.vendorCode})` : '')
                                      : '-'}
                                  </td>
                                  <td className="px-4 py-4">
                                    {event.costAmount !== null ? String(event.costAmount) : '-'}
                                  </td>
                                  <td className="px-4 py-4">{event.notes ?? '-'}</td>
                                  <td className="px-4 py-4">{renderLifecycleImages(event.images)}</td>
                                  <td className="px-4 py-4">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        openLifecycleDeleteConfirm({
                                          type: 'maintenance',
                                          eventId: event.id,
                                          label: `${event.eventType.replaceAll('_', ' ')} on ${formatDisplayDate(event.eventDate, '--', dateDisplaySettings)}`
                                        });
                                      }}
                                      className="btn-danger"
                                    >
                                      Delete
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border-soft)] pt-4">
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Open the form to add a new maintenance record.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            openLifecycleEntryDrawer('maintenance');
                          }}
                          className="btn-secondary"
                        >
                          Add entry
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-white">
                <div className="flex flex-wrap items-start justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Record Disposal</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Capture end-of-life details and attach any evidence images.
                    </p>
                    <p className="mt-2 text-xs text-[color:var(--text-muted)]">{disposalWorkflowSummary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDisposalLifecycleSectionOpen((current) => !current);
                    }}
                    className="btn-secondary"
                  >
                    {disposalLifecycleSectionOpen ? 'Collapse' : 'Expand'}
                  </button>
                </div>
                {disposalLifecycleSectionOpen ? (
                  <div className="border-t border-[color:var(--border-soft)] p-4">
                    <div className="space-y-3">
                      <div>
                        <p className="section-label">Disposal Log</p>
                        <h3 className="text-xl font-semibold text-slate-900">Disposal Log</h3>
                      </div>
                      <div className="table-shell overflow-x-auto">
                        <table className="min-w-full text-sm">
                          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Disposal date</th>
                              <th className="px-4 py-3 font-semibold">Method</th>
                              <th className="px-4 py-3 font-semibold">Reason</th>
                              <th className="px-4 py-3 font-semibold">Remarks</th>
                              <th className="px-4 py-3 font-semibold">Images</th>
                              <th className="px-4 py-3 font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {disposalEvents.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
                                  {lifecycleLoading ? 'Loading disposal entries...' : 'No disposal records yet.'}
                                </td>
                              </tr>
                            ) : (
                              disposalEvents.map((event) => (
                                <tr key={event.id} className="border-t border-[color:var(--border)]">
                                  <td className="px-4 py-4">{formatDisplayDate(event.disposalDate, '--', dateDisplaySettings)}</td>
                                  <td className="px-4 py-4">{event.disposalMethod}</td>
                                  <td className="px-4 py-4">{event.disposalReason}</td>
                                  <td className="px-4 py-4">{event.remarks ?? '-'}</td>
                                  <td className="px-4 py-4">{renderLifecycleImages(event.images)}</td>
                                  <td className="px-4 py-4">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        openLifecycleDeleteConfirm({
                                          type: 'disposal',
                                          eventId: event.id,
                                          label: `disposal record on ${formatDisplayDate(event.disposalDate, '--', dateDisplaySettings)}`
                                        });
                                      }}
                                      className="btn-danger"
                                    >
                                      Delete
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border-soft)] pt-4">
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Open the form to add a new disposal record.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            openLifecycleEntryDrawer('disposal');
                          }}
                          className="btn-secondary"
                        >
                          Add entry
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>
            </div>
          </aside>
        </>
      ) : null}

      {renderLifecycleEntryDrawerContent()}

      <ConfirmModal
        open={Boolean(lifecycleDeleteTarget)}
        title="Delete lifecycle record"
        message={
          lifecycleDeleteTarget ? (
            <>
              This will permanently delete{' '}
              <strong className="text-slate-900">{lifecycleDeleteTarget.label}</strong> and remove its
              uploaded images from storage.
            </>
          ) : (
            ''
          )
        }
        confirmLabel={pending ? 'Deleting...' : 'Delete permanently'}
        confirmButtonClassName="btn-danger"
        pending={pending}
        onConfirm={deleteLifecycleEntry}
        onCancel={closeLifecycleDeleteConfirm}
      />

      {selectedAllocationEvidence ? (
        <>
          <button
            type="button"
            aria-label="Close receipt evidence preview"
            className="app-drawer-backdrop"
            onClick={() => {
              setSelectedAllocationEvidence(null);
            }}
          />
          <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-4xl overflow-y-auto border-l bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Allocation evidence</p>
                <HeadingWithInfo
                  title={getAllocationEvidenceLabel(selectedAllocationEvidence.event)}
                  description={
                    (selectedAllocationEvidence.allocation.employee?.displayName ?? 'Employee') +
                    ' on ' +
                    formatDisplayDate(selectedAllocationEvidence.event.eventAt, '--', dateDisplaySettings)
                  }
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show allocation evidence information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAllocationEvidence(null);
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>
            <div className="mt-8 space-y-4">
              <div className="overflow-hidden rounded-[1.5rem] border border-[color:var(--border-soft)] bg-slate-50 shadow-sm">
                <Image
                  src={selectedAllocationEvidence.image.fileUrl}
                  alt={selectedAllocationEvidence.image.fileName}
                  width={1200}
                  height={900}
                  unoptimized
                  className="h-auto w-full object-contain"
                />
              </div>
              <div className="grid gap-2 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4 text-sm text-[color:var(--text-muted)]">
                <p>
                  <span className="font-medium text-slate-900">File:</span>{' '}
                  {selectedAllocationEvidence.image.fileName}
                </p>
                <p>
                  <span className="font-medium text-slate-900">Event:</span>{' '}
                  {getAllocationEvidenceLabel(selectedAllocationEvidence.event)}
                </p>
                <p>
                  <span className="font-medium text-slate-900">Captured:</span>{' '}
                  {formatDisplayDate(selectedAllocationEvidence.event.eventAt, '--', dateDisplaySettings)}
                </p>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {selectedMaintenanceAcknowledgement?.employeeAcknowledgement ? (
        <>
          <button
            type="button"
            aria-label="Close employee confirmation details"
            className="app-drawer-backdrop"
            onClick={() => {
              setSelectedMaintenanceAcknowledgement(null);
            }}
          />
          <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-3xl overflow-y-auto border-l bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Employee confirmation</p>
                <HeadingWithInfo
                  title={selectedMaintenanceAcknowledgement.eventType.replaceAll('_', ' ')}
                  description={
                    'Recorded on ' +
                    formatDisplayDate(selectedMaintenanceAcknowledgement.employeeAcknowledgement.eventAt, '--', dateDisplaySettings)
                  }
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show employee confirmation information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMaintenanceAcknowledgement(null);
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 grid gap-4 text-sm text-[color:var(--text-muted)]">
              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <p>
                  <span className="font-medium text-slate-900">Employee:</span>{' '}
                  {selectedMaintenanceAcknowledgement.employeeAcknowledgement.employee?.displayName ?? 'Employee'}
                </p>
                {selectedMaintenanceAcknowledgement.employeeAcknowledgement.employee?.employeeCode ? (
                  <p className="mt-2">
                    <span className="font-medium text-slate-900">Employee code:</span>{' '}
                    {selectedMaintenanceAcknowledgement.employeeAcknowledgement.employee.employeeCode}
                  </p>
                ) : null}
                {selectedMaintenanceAcknowledgement.employeeAcknowledgement.employee?.email ? (
                  <p className="mt-2">
                    <span className="font-medium text-slate-900">Email:</span>{' '}
                    {selectedMaintenanceAcknowledgement.employeeAcknowledgement.employee.email}
                  </p>
                ) : null}
                <p className="mt-2">
                  <span className="font-medium text-slate-900">Maintenance date:</span>{' '}
                  {formatDisplayDate(selectedMaintenanceAcknowledgement.eventDate, '--', dateDisplaySettings)}
                </p>
              </div>

              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <p className="font-medium text-slate-900">Employee note</p>
                <p className="mt-2 whitespace-pre-wrap">
                  {selectedMaintenanceAcknowledgement.employeeAcknowledgement.notes ?? 'No note provided.'}
                </p>
              </div>

              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <p className="font-medium text-slate-900">Evidence</p>
                {selectedMaintenanceAcknowledgement.employeeAcknowledgement.images.length ? (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selectedMaintenanceAcknowledgement.employeeAcknowledgement.images.map((image) => (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => {
                          setSelectedLifecycleImage(image);
                        }}
                        className="overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border-soft)] bg-slate-50 text-left"
                      >
                        <Image
                          src={image.fileUrl}
                          alt={image.fileName}
                          width={320}
                          height={220}
                          unoptimized
                          className="aspect-[4/3] w-full object-cover"
                        />
                        <span className="block truncate px-3 py-2 text-xs text-[color:var(--text-muted)]">
                          {image.fileName}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2">No evidence images attached.</p>
                )}
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {selectedLifecycleImage ? (
        <>
          <button
            type="button"
            aria-label="Close lifecycle image preview"
            className="app-drawer-backdrop"
            onClick={() => {
              setSelectedLifecycleImage(null);
            }}
          />
          <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-3xl overflow-y-auto border-l bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Lifecycle image</p>
                <HeadingWithInfo
                  title={selectedLifecycleImage.fileName}
                  description="Open the evidence image in a larger preview."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show lifecycle image information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedLifecycleImage(null);
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>
            <div className="mt-8 space-y-4">
              <div className="overflow-hidden rounded-[1.5rem] border border-[color:var(--border-soft)] bg-slate-50 shadow-sm">
                <Image
                  src={selectedLifecycleImage.fileUrl}
                  alt={selectedLifecycleImage.fileName}
                  width={1200}
                  height={900}
                  unoptimized
                  className="h-auto w-full object-contain"
                />
              </div>
              <div className="grid gap-2 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4 text-sm text-[color:var(--text-muted)]">
                <p>
                  <span className="font-medium text-slate-900">File:</span>{' '}
                  {selectedLifecycleImage.fileName}
                </p>
                <p>
                  <span className="font-medium text-slate-900">Size:</span>{' '}
                  {formatFileSize(selectedLifecycleImage.fileSizeBytes)}
                </p>
                <p>
                  <span className="font-medium text-slate-900">Stored at:</span>{' '}
                  {selectedLifecycleImage.storagePath}
                </p>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {selectedDraftLifecycleImage ? (
        <>
          <button
            type="button"
            aria-label="Close draft image preview"
            className="app-drawer-backdrop"
            onClick={() => {
              setSelectedDraftLifecycleImage(null);
            }}
          />
          <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-3xl overflow-y-auto border-l bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Selected image preview</p>
                <HeadingWithInfo
                  title={selectedDraftLifecycleImage.fileName}
                  description="Preview the image before saving the lifecycle event."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show draft image preview information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDraftLifecycleImage(null);
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>
            <div className="mt-8 space-y-4">
              <div className="overflow-hidden rounded-[1.5rem] border border-[color:var(--border-soft)] bg-slate-50 shadow-sm">
                <Image
                  src={selectedDraftLifecycleImage.previewUrl}
                  alt={selectedDraftLifecycleImage.fileName}
                  width={1200}
                  height={900}
                  unoptimized
                  className="h-auto w-full object-contain"
                />
              </div>
              <div className="grid gap-2 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4 text-sm text-[color:var(--text-muted)]">
                <p>
                  <span className="font-medium text-slate-900">File:</span>{' '}
                  {selectedDraftLifecycleImage.fileName}
                </p>
                <p>
                  <span className="font-medium text-slate-900">Size:</span>{' '}
                  {formatFileSize(selectedDraftLifecycleImage.fileSizeBytes)}
                </p>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {spaceDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close common space drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              resetSpaceDrawer();
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Common space</p>
                <HeadingWithInfo
                  title="Manage common spaces"
                  description="View existing spaces and create new shared locations for assets."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show common space management information"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  resetSpaceDrawer();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-900">Existing common spaces</p>
                {archivedAssetSpacesCount > 0 ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Warning: {archivedAssetSpacesCount} archived common space(s) are read-only and
                    cannot be selected for assignment.
                  </div>
                ) : null}
                <div className="table-shell overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Name</th>
                        <th className="px-4 py-3 font-semibold">Code</th>
                        <th className="px-4 py-3 font-semibold">Active assets</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Description</th>
                        <th className="px-4 py-3 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assetSpaces.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
                            No common spaces available.
                          </td>
                        </tr>
                      ) : (
                        assetSpaces.map((space) => (
                          <tr key={space.id} className="border-t border-[color:var(--border)]">
                            <td className="px-4 py-4 font-medium text-slate-900">{space.name}</td>
                            <td className="px-4 py-4 text-[color:var(--text-muted)]">{space.code}</td>
                            <td className="px-4 py-4 text-[color:var(--text-muted)]">
                              {space.activeAllocationCount}
                            </td>
                            <td className="px-4 py-4">
                              {space.archivedAt ? (
                                <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
                                  Archived
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                                  Active
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-4 text-[color:var(--text-muted)]">
                              {space.description ?? '-'}
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    selectCommonSpaceFromDrawer(space.id);
                                  }}
                                  className="btn-secondary !px-3 !py-1.5"
                                  disabled={Boolean(space.archivedAt) || !space.isActive}
                                >
                                  {selectedDrawerSpaceId === space.id ? 'Selected' : 'Use this space'}
                                </button>
                                {!space.archivedAt ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      openArchiveCommonSpaceModal(space);
                                    }}
                                    className="btn-secondary !px-3 !py-1.5"
                                  >
                                    Archive
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="h-px bg-[color:var(--border)]" />

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Space name</FormLabel>
                <input
                  value={newSpaceName}
                  onChange={(event) => {
                    setNewSpaceName(event.target.value);
                  }}
                  className="control-input"
                placeholder="e.g. Meeting Room"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Space code
                <input
                  value={newSpaceCode}
                  onChange={(event) => {
                    setNewSpaceCode(event.target.value);
                  }}
                  className="control-input"
                placeholder="e.g. MEETING_ROOM"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={newSpaceDescription}
                  onChange={(event) => {
                    setNewSpaceDescription(event.target.value);
                  }}
                  className="control-input min-h-24"
                placeholder="e.g. Shared equipment for the meeting room"
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    submitCommonSpace();
                  }}
                  disabled={pending || !newSpaceName.trim()}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Create common space'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetSpaceDrawer();
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      <ConfirmModal
        open={Boolean(archiveSpaceTarget)}
        title="Archive common space"
        message={
          archiveSpaceTarget
            ? (
              <>
                This will archive{' '}
                <strong className="text-slate-900">{archiveSpaceTarget.name}</strong>. Archived
                spaces cannot be used for new assignments.
              </>
            )
            : ''
        }
        confirmLabel={pending ? 'Archiving...' : 'Archive common space'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={archiveCommonSpaceFromDrawer}
        onCancel={closeArchiveCommonSpaceModal}
      />

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close asset drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              resetForm();
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Asset details</p>
                <HeadingWithInfo
                  title={editingAssetId ? 'Update asset' : 'Add asset'}
                  description="Manage asset information and upload one or more images for identification."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show asset form information"
                />
                {drawerLoading ? (
                  <p className="mt-3 text-sm font-medium text-slate-700">Loading asset details...</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4">
                <label className="grid gap-2 self-start text-sm text-[color:var(--text-muted)] min-w-0">
                  <FormLabel required>Asset name</FormLabel>
                  <input
                    value={assetName}
                    onChange={(event) => {
                      setAssetName(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. MacBook Pro 14"
                  />
                </label>
                <div className="grid gap-4 min-w-0">
                  {editingAssetId && assetCategoryId ? (
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                      <FormLabel required>Asset category master</FormLabel>
                      <div className="control-input cursor-not-allowed truncate bg-slate-50">
                        {selectedAssetCategory?.categoryName ?? assetCategory}
                      </div>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        The category master is locked for this asset so the generated identifier
                        stays stable.
                      </p>
                    </label>
                  ) : (
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                      <FormLabel required>Asset category master</FormLabel>
                      <select
                        value={assetCategoryId}
                        onChange={(event) => {
                          selectAssetCategory(event.target.value);
                        }}
                        className="control-input"
                      >
                        <option value="">Select a category</option>
                        {activeAssetCategories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.categoryName} ({category.categoryCode})
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        The asset tag will be generated from the selected category master.
                      </p>
                    </label>
                  )}
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                    <FormLabel>Generated asset tag</FormLabel>
                    <input
                      value={assetTag}
                      className="control-input cursor-not-allowed bg-slate-50"
                      disabled
                      placeholder="e.g. Mouse"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Allocation readiness</p>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Decide whether this asset can be issued to an employee or held in a common space.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Assignment flow</FormLabel>
                    <select
                      value={assignmentTarget}
                      onChange={(event) => {
                        const nextTarget = event.target.value as DrawerAssignmentTarget;
                        setAssignmentTarget(nextTarget);
                        if (nextTarget === 'common_space' && !editingSpaceAllocationId) {
                          setStatus('available');
                        }
                      }}
                      className="control-input"
                    >
                      <option value="individual">Individual allocation</option>
                      <option value="common_space">Common space allocation</option>
                    </select>
                  </label>
                  {assignmentTarget === 'common_space' ? (
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Common space
                      <select
                        value={selectedDrawerSpaceId}
                        onChange={(event) => {
                          setSelectedDrawerSpaceId(event.target.value);
                        }}
                        className="control-input"
                      >
                        <option value="">Select common space</option>
                        {activeAssetSpaces.map((space) => (
                          <option key={space.id} value={space.id}>
                            {space.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                      Asset will stay ready for employee-level allocation flow.
                    </div>
                  )}
                </div>
                <label className="flex items-start gap-3 rounded-xl border border-[color:var(--border-soft)] p-4 text-sm">
                  <input
                    type="checkbox"
                    checked={assignableToEmployee}
                    onChange={(event) => {
                      setAssignableToEmployee(event.target.checked);
                    }}
                    className="mt-0.5 h-4 w-4 accent-[color:var(--brand)]"
                  />
                  <span>
                    <span className="block font-medium text-slate-900">
                      Eligible for employee allocation
                    </span>
                    <span className="mt-1 block text-xs text-[color:var(--text-muted)]">
                      Allow this asset to appear in the employee allocation picker.
                    </span>
                  </span>
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Status
                    <select
                      value={status}
                      onChange={(event) => {
                        setStatus(event.target.value as AssetStatus);
                      }}
                      className="control-input"
                    >
                      <option value="available">Available</option>
                      <option value="allocated">Allocated</option>
                      <option value="under_maintenance">Under maintenance</option>
                      <option value="retired">Retired</option>
                      <option value="disposed">Disposed</option>
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Procured on
                    <FormattedDateInput
                      value={procuredOn}
                      onChange={(event) => {
                        setProcuredOn(event.target.value);
                      }}
                      className="control-input mt-4"
                      placeholder={
                        dateDisplaySettings.dateFormat === 'mm-dd-yyyy'
                          ? 'e.g. 03-24-2026'
                          : 'e.g. 24-03-2026'
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Item type
                  <input
                    value={itemType}
                    onChange={(event) => {
                      setItemType(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. Electronic Item"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Serial number
                  <input
                    value={serialNumber}
                    onChange={(event) => {
                      setSerialNumber(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. SN123456789"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Condition
                  <select
                    value={conditionStatus}
                    onChange={(event) => {
                      setConditionStatus(event.target.value as AssetConditionStatus);
                    }}
                    className="control-input"
                  >
                    <option value="unknown">Unknown</option>
                    <option value="working">Working</option>
                    <option value="repaired">Repaired</option>
                    <option value="not_working">Not working</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Manufacturer
                  <input
                    value={manufacturer}
                    onChange={(event) => {
                      setManufacturer(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. Dell"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Model
                  <input
                    value={model}
                    onChange={(event) => {
                      setModel(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. Latitude"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Colour
                  <input
                    value={color}
                    onChange={(event) => {
                      setColor(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. Silver"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Vendor
                  <select
                    value={vendorId}
                    onChange={(event) => {
                      setVendorId(event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No vendor selected</option>
                    {vendorOptions.map((vendor) => (
                      <option key={vendor.id} value={vendor.id}>
                        {vendor.vendorName}
                        {vendor.vendorCode ? ` (${vendor.vendorCode})` : ''}
                        {vendor.archivedAt || !vendor.isActive ? ' [Archived]' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Contents
                  <input
                    value={contents}
                    onChange={(event) => {
                      setContents(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. Power cable, adapter, sleeve"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Order Number
                  <input
                    value={orderNumber}
                    onChange={(event) => {
                      setOrderNumber(event.target.value);
                    }}
                    className="control-input"
                    placeholder="e.g. PO-2026-0142"
                  />
                </label>
                <div className="rounded-xl border border-dashed border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                  <p className="font-medium text-slate-900">Vendor rules</p>
                  <p className="mt-2">
                    Select the canonical vendor record for this asset. Active vendors can be
                    assigned to new assets. Archived vendors remain visible for historical edits
                    only.
                  </p>
                </div>
              </div>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Financial <span className="text-[color:var(--danger)]">*</span>
                    </p>
                    <p className="text-xs text-[color:var(--text-muted)]">
                      Keep the asset cost and warranty amount visible in one place.
                    </p>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Cost</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={purchaseOrRentalPrice}
                      onChange={(event) => {
                        setPurchaseOrRentalPrice(event.target.value);
                      }}
                      className="control-input"
                      placeholder="e.g. 0.00"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Warranty Cost</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={warrantyCost}
                      onChange={(event) => {
                        setWarrantyCost(event.target.value);
                      }}
                      className="control-input"
                      placeholder="e.g. 0.00"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Warranty <span className="text-[color:var(--danger)]">*</span>
                  </p>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Show warranty details only when the asset is covered.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Is Warranty</FormLabel>
                    <select
                      value={isWarranty ? 'yes' : 'no'}
                      onChange={(event) => {
                        setIsWarranty(event.target.value === 'yes');
                      }}
                      className="control-input"
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </label>
                  {isWarranty ? (
                    <div className="rounded-xl border border-dashed border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                      Warranty date becomes required below.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                      Warranty date stays hidden until warranty is enabled.
                    </div>
                  )}
                </div>
                {isWarranty ? (
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Warranty Due Date</FormLabel>
                    <FormattedDateInput
                                            value={warrantyDueDate}
                      onChange={(event) => {
                        setWarrantyDueDate(event.target.value);
                      }}
                      className="control-input"
                    />
                  </label>
                ) : null}
              </div>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Rental <span className="text-[color:var(--danger)]">*</span>
                  </p>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Track rental vendors and active contract history separately.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Is Rental</FormLabel>
                    <select
                      value={isRental ? 'yes' : 'no'}
                      onChange={(event) => {
                        setIsRental(event.target.value === 'yes');
                      }}
                      className="control-input"
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </label>
                  <div className="rounded-xl border border-dashed border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                    Rental and AMC can only be active one at a time.
                  </div>
                </div>
                {isRental ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Vendor</FormLabel>
                      <select
                        value={rentalVendorId}
                        onChange={(event) => {
                          setRentalVendorId(event.target.value);
                        }}
                        className="control-input"
                      >
                        <option value="">Select a vendor</option>
                        {rentalVendorOptions.map((vendor) => (
                          <option key={vendor.id} value={vendor.id}>
                            {vendor.vendorName}
                            {vendor.vendorCode ? ` (${vendor.vendorCode})` : ''}
                            {vendor.archivedAt || !vendor.isActive ? ' [Archived]' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Billing Cycle</FormLabel>
                      <select
                        value={rentalBillingCycle}
                        onChange={(event) => {
                          setRentalBillingCycle(event.target.value as 'monthly' | 'yearly' | '');
                        }}
                        className="control-input"
                      >
                        <option value="">Select cycle</option>
                        <option value="monthly">Monthly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Start Date</FormLabel>
                      <FormattedDateInput
                                                value={rentalStartDate}
                        onChange={(event) => {
                          setRentalStartDate(event.target.value);
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>End Date</FormLabel>
                      <FormattedDateInput
                                                value={rentalEndDate}
                        onChange={(event) => {
                          setRentalEndDate(event.target.value);
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                      <FormLabel required>Rental Amount</FormLabel>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rentalAmount}
                        onChange={(event) => {
                          setRentalAmount(event.target.value);
                        }}
                        className="control-input"
                        placeholder="e.g. 0.00"
                      />
                    </label>
                  </div>
                ) : null}
                {editingAssetRecord?.rentalContracts?.length ? (
                  <div className="table-shell overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Vendor</th>
                          <th className="px-4 py-3 font-semibold">Start</th>
                          <th className="px-4 py-3 font-semibold">End</th>
                          <th className="px-4 py-3 font-semibold">Cycle</th>
                          <th className="px-4 py-3 font-semibold">Amount</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editingAssetRecord.rentalContracts.map((contract) => (
                          <tr key={contract.id} className="border-t border-[color:var(--border)]">
                            <td className="px-4 py-4">
                              {contract.vendor?.vendorName ?? contract.vendorId}
                            </td>
                            <td className="px-4 py-4">{formatDisplayDate(contract.startDate, '--', dateDisplaySettings)}</td>
                            <td className="px-4 py-4">
                              {contract.endDate ? formatDisplayDate(contract.endDate, '-', dateDisplaySettings) : '-'}
                            </td>
                            <td className="px-4 py-4">{contract.billingCycle}</td>
                            <td className="px-4 py-4">
                              {contract.amount === null ? '-' : String(contract.amount)}
                            </td>
                            <td className="px-4 py-4">
                              {contract.isActive ? 'Active' : 'Expired'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    AMC <span className="text-[color:var(--danger)]">*</span>
                  </p>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Keep AMC contracts separate from rentals for cleaner history tracking.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Is AMC</FormLabel>
                    <select
                      value={isAmc ? 'yes' : 'no'}
                      onChange={(event) => {
                        setIsAmc(event.target.value === 'yes');
                      }}
                      className="control-input"
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </label>
                  <div className="rounded-xl border border-dashed border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                    AMC and rental are mutually exclusive active modes.
                  </div>
                </div>
                {isAmc ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Vendor</FormLabel>
                      <select
                        value={amcVendorId}
                        onChange={(event) => {
                          setAmcVendorId(event.target.value);
                        }}
                        className="control-input"
                      >
                        <option value="">Select a vendor</option>
                        {amcVendorOptions.map((vendor) => (
                          <option key={vendor.id} value={vendor.id}>
                            {vendor.vendorName}
                            {vendor.vendorCode ? ` (${vendor.vendorCode})` : ''}
                            {vendor.archivedAt || !vendor.isActive ? ' [Archived]' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Billing Cycle</FormLabel>
                      <select
                        value={amcBillingCycle}
                        onChange={(event) => {
                          setAmcBillingCycle(event.target.value as 'monthly' | 'yearly' | '');
                        }}
                        className="control-input"
                      >
                        <option value="">Select cycle</option>
                        <option value="monthly">Monthly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Start Date</FormLabel>
                      <FormattedDateInput
                                                value={amcStartDate}
                        onChange={(event) => {
                          setAmcStartDate(event.target.value);
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>End Date</FormLabel>
                      <FormattedDateInput
                                                value={amcEndDate}
                        onChange={(event) => {
                          setAmcEndDate(event.target.value);
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                      <FormLabel required>AMC Amount</FormLabel>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={amcAmount}
                        onChange={(event) => {
                          setAmcAmount(event.target.value);
                        }}
                        className="control-input"
                        placeholder="e.g. 0.00"
                      />
                    </label>
                  </div>
                ) : null}
                {editingAssetRecord?.amcContracts?.length ? (
                  <div className="table-shell overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Vendor</th>
                          <th className="px-4 py-3 font-semibold">Start</th>
                          <th className="px-4 py-3 font-semibold">End</th>
                          <th className="px-4 py-3 font-semibold">Cycle</th>
                          <th className="px-4 py-3 font-semibold">Amount</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editingAssetRecord.amcContracts.map((contract) => (
                          <tr key={contract.id} className="border-t border-[color:var(--border)]">
                            <td className="px-4 py-4">
                              {contract.vendor?.vendorName ?? contract.vendorId}
                            </td>
                            <td className="px-4 py-4">{formatDisplayDate(contract.startDate, '--', dateDisplaySettings)}</td>
                            <td className="px-4 py-4">
                              {contract.endDate ? formatDisplayDate(contract.endDate, '-', dateDisplaySettings) : '-'}
                            </td>
                            <td className="px-4 py-4">{contract.billingCycle}</td>
                            <td className="px-4 py-4">
                              {contract.amount === null ? '-' : String(contract.amount)}
                            </td>
                            <td className="px-4 py-4">
                              {contract.isActive ? 'Active' : 'Expired'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Asset Specifications
                <textarea
                  value={specifications}
                  onChange={(event) => {
                    setSpecifications(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="e.g. 16GB RAM, 512GB SSD, wireless keyboard"
                />
              </label>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Remarks
                <textarea
                  value={remarks}
                  onChange={(event) => {
                    setRemarks(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="e.g. Purchased for the design team"
                />
              </label>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="e.g. Keep the original adapter with the asset"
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
                            onClick={() => {
                              moveImage(index, -1);
                            }}
                            className="btn-secondary !px-3 !py-1.5"
                            disabled={index === 0}
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              moveImage(index, 1);
                            }}
                            className="btn-secondary !px-3 !py-1.5"
                            disabled={index === existingImages.length - 1}
                          >
                            Down
                          </button>
                          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={image.markedForRemoval}
                              onChange={(event) => {
                                setExistingImages((current) =>
                                  current.map((item) =>
                                    item.id === image.id
                                      ? { ...item, markedForRemoval: event.target.checked }
                                      : item
                                  )
                                );
                              }}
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
                  onChange={(event) => {
                    setNewImages(Array.from(event.target.files ?? []));
                  }}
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
                          onClick={() => {
                            setNewImages((current) =>
                              current.filter((_, currentIndex) => currentIndex !== index)
                            );
                          }}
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
                <button
                  type="button"
                  onClick={() => {
                    submitAsset();
                  }}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending
                    ? 'Saving...'
                    : editingAssetId
                      ? 'Update asset'
                      : 'Create asset'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                  }}
                  className="btn-secondary"
                >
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
