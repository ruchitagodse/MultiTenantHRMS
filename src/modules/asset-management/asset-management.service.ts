import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import {
  reserveNextAssetCategoryIdentifier,
  assetCategoryUtils
} from '@/modules/asset-categories';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { notifyEmployeeAssetLifecycle } from '@/modules/notifications';
import { prisma } from '@/shared/db/prisma';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const assetStatusSchema = z.enum([
  'available',
  'allocated',
  'under_maintenance',
  'retired',
  'disposed',
  'archived'
]);

const allocationStatusSchema = z.enum(['active', 'returned', 'replaced', 'cancelled']);
const assetConditionStatusSchema = z.enum(['working', 'repaired', 'not_working', 'unknown']);
const assetBillingCycleSchema = z.enum(['monthly', 'yearly']);
const assetMaintenanceEventTypeSchema = z.enum([
  'repair',
  'inspection',
  'issue_logged',
  'audit',
  'sent_to_repair',
  'received_from_repair',
  'issue_resolved'
]);

const assetLifecycleImageSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileUrl: z.string().url(),
  storagePath: z.string().trim().min(1).max(360),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.coerce.number().int().min(1).max(10_000_000)
});

const employeeAssetEvidenceImageSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileUrl: z.string().url(),
  storagePath: z.string().trim().min(1).max(360),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.coerce.number().int().min(1).max(10_000_000)
});

type MaintenanceEventType = z.infer<typeof assetMaintenanceEventTypeSchema>;

const maintenanceEventVendorRequiredTypes = new Set<MaintenanceEventType>([
  'sent_to_repair',
  'received_from_repair'
]);
const maintenanceEventCostRequiredTypes = new Set<MaintenanceEventType>(['received_from_repair']);
const maintenanceEventVendorAllowedTypes = new Set<MaintenanceEventType>([
  'sent_to_repair',
  'received_from_repair',
  'issue_resolved'
]);
const maintenanceEventCostAllowedTypes = new Set<MaintenanceEventType>([
  'sent_to_repair',
  'received_from_repair',
  'issue_resolved'
]);

type EmployeeAssetEvidenceImage = z.infer<typeof employeeAssetEvidenceImageSchema>;

const createAssetSchema = z.object({
  tenantId: z.string().min(1),
  assetName: z.string().trim().min(2).max(160),
  assetTag: z.string().trim().min(2).max(80).optional().nullable(),
  itemType: z.string().trim().min(2).max(120).optional().nullable(),
  assetCategoryId: assetCategoryUtils.assetCategoryIdSchema.optional().nullable(),
  assetCategory: z.string().trim().min(2).max(120).optional().nullable(),
  assetCode: z.string().trim().min(2).max(80).optional().nullable(),
  serialNumber: z.string().trim().max(120).optional().nullable(),
  currentUserDisplayName: z.string().trim().max(160).optional().nullable(),
  previousUserDisplayName: z.string().trim().max(160).optional().nullable(),
  manufacturer: z.string().trim().max(160).optional().nullable(),
  model: z.string().trim().max(160).optional().nullable(),
  color: z.string().trim().max(80).optional().nullable(),
  vendorId: z.string().trim().min(1).optional().nullable(),
  conditionStatus: assetConditionStatusSchema.optional().default('unknown'),
  contents: z.string().trim().max(400).optional().nullable(),
  specifications: z.string().trim().max(1500).optional().nullable(),
  purchaseOrRentalPrice: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  warrantyCost: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  isWarranty: z.boolean().optional().default(false),
  warrantyDueDate: z.string().datetime().optional().nullable(),
  isRental: z.boolean().optional().default(false),
  rentalVendorId: z.string().trim().min(1).optional().nullable(),
  rentalStartDate: z.string().datetime().optional().nullable(),
  rentalEndDate: z.string().datetime().optional().nullable(),
  rentalBillingCycle: assetBillingCycleSchema.optional().nullable(),
  rentalAmount: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  isAmc: z.boolean().optional().default(false),
  amcVendorId: z.string().trim().min(1).optional().nullable(),
  amcStartDate: z.string().datetime().optional().nullable(),
  amcEndDate: z.string().datetime().optional().nullable(),
  amcBillingCycle: assetBillingCycleSchema.optional().nullable(),
  amcAmount: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  orderNumber: z.string().trim().max(120).optional().nullable(),
  vendorDetails: z.string().trim().max(400).optional().nullable(),
  remarks: z.string().trim().max(600).optional().nullable(),
  assignableToEmployee: z.boolean().optional().default(true),
  description: z.string().trim().max(400).optional().nullable(),
  status: assetStatusSchema.default('available'),
  procuredOn: z.string().datetime().optional().nullable(),
  images: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(200),
        fileUrl: z.string().url(),
        storagePath: z.string().trim().min(1).max(360),
        mimeType: z.string().trim().max(120).optional().nullable(),
        fileSizeBytes: z.coerce.number().int().min(1).max(10_000_000)
      })
    )
    .max(10)
    .optional()
    .default([])
});

const updateAssetSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  assetName: z.string().trim().min(2).max(160).optional(),
  assetTag: z.string().trim().min(2).max(80).optional().nullable(),
  itemType: z.string().trim().min(2).max(120).optional().nullable(),
  assetCategoryId: assetCategoryUtils.assetCategoryIdSchema.optional().nullable(),
  assetCategory: z.string().trim().min(2).max(120).optional().nullable(),
  assetCode: z.string().trim().min(2).max(80).optional().nullable(),
  serialNumber: z.string().trim().max(120).optional().nullable(),
  currentUserDisplayName: z.string().trim().max(160).optional().nullable(),
  previousUserDisplayName: z.string().trim().max(160).optional().nullable(),
  manufacturer: z.string().trim().max(160).optional().nullable(),
  model: z.string().trim().max(160).optional().nullable(),
  color: z.string().trim().max(80).optional().nullable(),
  vendorId: z.string().trim().min(1).optional().nullable(),
  conditionStatus: assetConditionStatusSchema.optional(),
  contents: z.string().trim().max(400).optional().nullable(),
  specifications: z.string().trim().max(1500).optional().nullable(),
  purchaseOrRentalPrice: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  warrantyCost: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  isWarranty: z.boolean().optional(),
  warrantyDueDate: z.string().datetime().optional().nullable(),
  isRental: z.boolean().optional(),
  rentalVendorId: z.string().trim().min(1).optional().nullable(),
  rentalStartDate: z.string().datetime().optional().nullable(),
  rentalEndDate: z.string().datetime().optional().nullable(),
  rentalBillingCycle: assetBillingCycleSchema.optional().nullable(),
  rentalAmount: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  isAmc: z.boolean().optional(),
  amcVendorId: z.string().trim().min(1).optional().nullable(),
  amcStartDate: z.string().datetime().optional().nullable(),
  amcEndDate: z.string().datetime().optional().nullable(),
  amcBillingCycle: assetBillingCycleSchema.optional().nullable(),
  amcAmount: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  orderNumber: z.string().trim().max(120).optional().nullable(),
  vendorDetails: z.string().trim().max(400).optional().nullable(),
  remarks: z.string().trim().max(600).optional().nullable(),
  assignableToEmployee: z.boolean().optional(),
  description: z.string().trim().max(400).optional().nullable(),
  status: assetStatusSchema.optional(),
  procuredOn: z.string().datetime().optional().nullable(),
  removeImageIds: z.array(z.string().min(1)).optional(),
  imageOrder: z.array(z.string().min(1)).optional(),
  images: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(200),
        fileUrl: z.string().url(),
        storagePath: z.string().trim().min(1).max(360),
        mimeType: z.string().trim().max(120).optional().nullable(),
        fileSizeBytes: z.coerce.number().int().min(1).max(10_000_000)
      })
    )
    .max(10)
    .optional()
    .default([])
});

const allocateAssetSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  assetId: z.string().min(1),
  allocationDate: z.string().datetime().optional().nullable(),
  expectedReturnDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(120).optional().nullable(),
  evidence: z.array(employeeAssetEvidenceImageSchema).max(10).optional().default([])
});

const replaceAssetSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  allocationId: z.string().min(1),
  replacementAssetId: z.string().min(1),
  allocationDate: z.string().datetime().optional().nullable(),
  expectedReturnDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(120).optional().nullable(),
  returnEvidence: z.array(employeeAssetEvidenceImageSchema).max(10).optional().default([]),
  handoverEvidence: z.array(employeeAssetEvidenceImageSchema).max(10).optional().default([]),
  previousAssetNextStatus: z
    .enum(['available', 'under_maintenance'])
    .default('available')
});

const deallocateAssetSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  allocationId: z.string().min(1),
  returnDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(120).optional().nullable(),
  evidence: z.array(employeeAssetEvidenceImageSchema).max(10).optional().default([]),
  nextAssetStatus: z
    .enum(['available', 'under_maintenance'])
    .default('available')
});

const acknowledgeEmployeeAssetSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  allocationId: z.string().min(1),
  notes: z.string().trim().min(1, 'Notes are required').max(400),
  acknowledgementContext: z
    .enum(['receipt', 'return', 'replacement', 'issue_logged', 'issue_resolved'])
    .default('receipt'),
  evidence: z
    .array(employeeAssetEvidenceImageSchema)
    .min(1, 'At least one evidence image is required')
    .max(10)
});

const assetSpaceAllocationStatusSchema = z.enum(['active', 'released', 'cancelled']);

const createAssetSpaceSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(80).optional().nullable(),
  description: z.string().trim().max(400).optional().nullable(),
  isActive: z.boolean().optional().default(true)
});

const allocateAssetToSpaceSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  assetSpaceId: z.string().min(1),
  allocationDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable()
});

const releaseAssetFromSpaceSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  releaseDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  nextAssetStatus: z
    .enum(['available', 'under_maintenance'])
    .default('available')
});

const changeAssetStatusSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  status: assetStatusSchema,
  notes: z.string().trim().max(400).optional().nullable(),
  images: z.array(assetLifecycleImageSchema).max(10).optional().default([])
});

const createMaintenanceEventSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  eventDate: z.string().datetime().optional().nullable(),
  eventType: assetMaintenanceEventTypeSchema,
  notes: z.string().trim().max(2000).optional().nullable(),
  vendorId: z.string().trim().min(1).optional().nullable(),
  vendorDetails: z.string().trim().max(400).optional().nullable(),
  costAmount: z.coerce.number().min(0).max(999_999_999).optional().nullable(),
  images: z.array(assetLifecycleImageSchema).max(10).optional().default([])
});

const createAssetDisposalSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  disposalDate: z.string().datetime().optional().nullable(),
  disposalMethod: z.string().trim().min(2).max(160),
  disposalReason: z.string().trim().min(2).max(400),
  remarks: z.string().trim().max(600).optional().nullable(),
  images: z.array(assetLifecycleImageSchema).max(10).optional().default([])
});

const deleteLifecycleEventSchema = z.object({
  tenantId: z.string().min(1),
  assetId: z.string().min(1),
  eventId: z.string().min(1)
});

type AssetImportRow = {
  rowNumber: number;
  values: Record<string, string | null | undefined>;
};

type AssetImportPreviewRow = {
  rowNumber: number;
  action: 'create' | 'update' | 'skip';
  assetTag: string | null;
  assetName: string | null;
  status: z.infer<typeof assetStatusSchema>;
  itemType: string | null;
  assetCategory: string | null;
  conditionStatus: z.infer<typeof assetConditionStatusSchema>;
};

type AssetImportIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

type AssetImportPreview = {
  summary: {
    totalRows: number;
    validRows: number;
    createRows: number;
    updateRows: number;
    skippedRows: number;
    errorCount: number;
  };
  issues: AssetImportIssue[];
  rows: AssetImportPreviewRow[];
};

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeCode = (value: string) => value.trim().toUpperCase();
const normalizeSpaceCode = (value: string) =>
  value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
const normalizeLegacyCell = (value: string | null | undefined) => {
  const normalized = normalizeValue(value);
  if (!normalized) {
    return null;
  }
  const lower = normalized.toLowerCase();
  if (lower === 'na' || lower === 'n/a' || lower === 'nil' || lower === 'null' || lower === '-') {
    return null;
  }
  return normalized;
};

const resolveVendorReference = async (
  tenantId: string,
  vendorId: string | null | undefined,
  existingVendorId?: string | null
) => {
  if (vendorId === undefined) {
    return existingVendorId ?? null;
  }

  if (vendorId === null) {
    return null;
  }

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: vendorId,
      tenantId
    },
    select: {
      id: true,
      isActive: true,
      archivedAt: true
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', vendorId);
  }

  if (!vendor.isActive || vendor.archivedAt) {
    throw new ValidationError('Selected vendor is archived and cannot be assigned');
  }

  return vendor.id;
};

const parseVendorDisplay = (value: string | null | undefined) => {
  const normalized = normalizeLegacyCell(value);
  if (!normalized) {
    return {
      vendorName: null,
      vendorCode: null
    };
  }

  const compact = normalized.match(/^(.*)\s+\(([^()]+)\)$/);
  if (compact) {
    const vendorName = normalizeValue(compact[1]);
    const vendorCode = normalizeValue(compact[2]);
    if (vendorName && vendorCode) {
      return {
        vendorName,
        vendorCode
      };
    }
  }

  return {
    vendorName: normalized,
    vendorCode: null
  };
};

const extractImportedVendorReference = (values: Record<string, string | null | undefined>) => {
  const hasVendorFields =
    Object.prototype.hasOwnProperty.call(values, 'vendorId') ||
    Object.prototype.hasOwnProperty.call(values, 'Vendor ID') ||
    Object.prototype.hasOwnProperty.call(values, 'vendorCode') ||
    Object.prototype.hasOwnProperty.call(values, 'Vendor Code') ||
    Object.prototype.hasOwnProperty.call(values, 'vendorName') ||
    Object.prototype.hasOwnProperty.call(values, 'Vendor Name') ||
    Object.prototype.hasOwnProperty.call(values, 'Vendor') ||
    Object.prototype.hasOwnProperty.call(values, 'vendor');
  const vendorId =
    normalizeLegacyCell(values.vendorId) ??
    normalizeLegacyCell(values['Vendor ID']);
  const vendorCodeValue =
    normalizeLegacyCell(values.vendorCode) ??
    normalizeLegacyCell(values['Vendor Code']);
  const vendorNameValue =
    normalizeLegacyCell(values.vendorName) ??
    normalizeLegacyCell(values['Vendor Name']);
  const vendorDisplayValue =
    normalizeLegacyCell(values.Vendor) ??
    normalizeLegacyCell(values.vendor);
  const parsedDisplay = parseVendorDisplay(vendorDisplayValue);

  return {
    hasVendorFields,
    vendorId,
    vendorCode: vendorCodeValue ?? parsedDisplay.vendorCode,
    vendorName: vendorNameValue ?? parsedDisplay.vendorName
  };
};

const deleteLifecycleStoragePaths = async (storagePaths: string[]) => {
  if (storagePaths.length === 0) {
    return;
  }

  const bucket = getFirebaseAdminStorage().bucket();
  await Promise.all(
    storagePaths.map(async (storagePath) => {
      await bucket.file(storagePath).delete({
        ignoreNotFound: true
      });
    })
  );
};

const resolveImportedVendorReference = async (
  db: Prisma.TransactionClient | typeof prisma,
  tenantId: string,
  values: Record<string, string | null | undefined>,
  existingVendorId?: string | null
) => {
  const reference = extractImportedVendorReference(values);

  if (
    !reference.hasVendorFields &&
    !reference.vendorId &&
    !reference.vendorCode &&
    !reference.vendorName
  ) {
    return existingVendorId;
  }

  if (
    reference.hasVendorFields &&
    !reference.vendorId &&
    !reference.vendorCode &&
    !reference.vendorName
  ) {
    return null;
  }

  let vendor = null as
    | {
        id: string;
        vendorName: string;
        vendorCode: string | null;
        isActive: boolean;
        archivedAt: Date | null;
      }
    | null;

  if (reference.vendorId) {
    vendor = await db.vendor.findFirst({
      where: {
        id: reference.vendorId,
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
  } else if (reference.vendorCode) {
    vendor = await db.vendor.findFirst({
      where: {
        tenantId,
        vendorCode: {
          equals: reference.vendorCode,
          mode: 'insensitive'
        }
      },
      select: {
        id: true,
        vendorName: true,
        vendorCode: true,
        isActive: true,
        archivedAt: true
      }
    });
  } else if (reference.vendorName) {
    const matches = await db.vendor.findMany({
      where: {
        tenantId,
        vendorName: {
          equals: reference.vendorName,
          mode: 'insensitive'
        }
      },
      select: {
        id: true,
        vendorName: true,
        vendorCode: true,
        isActive: true,
        archivedAt: true
      }
    });

    if (matches.length > 1) {
      throw new ValidationError(
        `Vendor name "${reference.vendorName}" is ambiguous. Use Vendor Code or Vendor ID.`
      );
    }

    vendor = matches[0] ?? null;
  }

  if (!vendor) {
    const label = reference.vendorCode ?? reference.vendorName ?? reference.vendorId ?? 'vendor';
    throw new NotFoundError('Vendor', label);
  }

  if (!vendor.isActive || vendor.archivedAt) {
    throw new ValidationError('Selected vendor is archived and cannot be assigned');
  }

  if (
    reference.vendorId &&
    reference.vendorName &&
    vendor.vendorName.toLowerCase() !== reference.vendorName.toLowerCase()
  ) {
    throw new ValidationError('Vendor name does not match the selected vendor id');
  }

  if (
    reference.vendorId &&
    reference.vendorCode &&
    vendor.vendorCode?.toLowerCase() !== reference.vendorCode.toLowerCase()
  ) {
    throw new ValidationError('Vendor code does not match the selected vendor id');
  }

  return vendor.id;
};

const normalizeLegacyStatus = (value: string | null | undefined): z.infer<typeof assetStatusSchema> => {
  const normalized = normalizeLegacyCell(value)?.toLowerCase();
  if (!normalized) {
    return 'available';
  }
  if (
    normalized === 'returned' ||
    normalized === 'in storage' ||
    normalized === 'not in use' ||
    normalized === 'inventory'
  ) {
    return 'available';
  }
  if (normalized === 'in use') {
    return 'allocated';
  }
  if (normalized === 'faulty') {
    return 'under_maintenance';
  }
  if (normalized === 'available') {
    return 'available';
  }
  if (normalized === 'allocated') {
    return 'allocated';
  }
  if (normalized === 'under maintenance' || normalized === 'under_maintenance') {
    return 'under_maintenance';
  }
  if (normalized === 'retired') {
    return 'retired';
  }
  if (normalized === 'disposed') {
    return 'disposed';
  }
  if (normalized === 'archived') {
    return 'archived';
  }
  return 'available';
};

const normalizeLegacyConditionStatus = (
  value: string | null | undefined
): z.infer<typeof assetConditionStatusSchema> => {
  const normalized = normalizeLegacyCell(value)?.toLowerCase();
  if (!normalized) {
    return 'unknown';
  }
  if (normalized === 'working') {
    return 'working';
  }
  if (normalized === 'repaired') {
    return 'repaired';
  }
  if (normalized === 'not working' || normalized === 'not_working') {
    return 'not_working';
  }
  return 'unknown';
};

const parseLegacyPrice = (value: string | null | undefined) => {
  const normalized = normalizeLegacyCell(value);
  if (!normalized) {
    return null;
  }
  const numericText = normalized.replace(/[^\d.-]/g, '');
  if (!numericText) {
    return null;
  }
  const amount = Number(numericText);
  if (!Number.isFinite(amount)) {
    return null;
  }
  return amount;
};

const parseLooseDateOrNull = (value: string | null | undefined) => {
  const normalized = normalizeLegacyCell(value);
  if (!normalized) {
    return null;
  }
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
};
const normalizeAssetStatus = (value: z.infer<typeof assetStatusSchema>) => value;

const isAllocatedLikeStatus = (value: z.infer<typeof assetStatusSchema>) => value === 'allocated';

const canAllocateAssetStatus = (value: z.infer<typeof assetStatusSchema>) => {
  const normalized = normalizeAssetStatus(value);
  return normalized === 'available';
};

const ensureTenantAdmin = (tenantId: string, session: TenantScopedSession) => {
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const ensureEmployeeRole = (session: TenantScopedSession) => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }
};

const assertImageLimit = (count: number) => {
  if (count > 10) {
    throw new ValidationError('Asset supports a maximum of 10 images');
  }
};

const parseDateOrNull = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Invalid date value');
  }
  return parsed;
};

const normalizeMaybeDate = (value: string | Date | null | undefined) => {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  return typeof value === 'string' ? parseDateOrNull(value) : value;
};

const normalizeCommercialSnapshot = (input: {
  enabled: boolean;
  vendorId: string | null;
  startDate: Date | null;
  endDate: Date | null;
  billingCycle: z.infer<typeof assetBillingCycleSchema> | null;
  amount: number | null;
}) => ({
  enabled: input.enabled,
  vendorId: input.enabled ? input.vendorId : null,
  startDate: input.enabled ? input.startDate : null,
  endDate: input.enabled ? input.endDate : null,
  billingCycle: input.enabled ? input.billingCycle : null,
  amount: input.enabled ? input.amount : null
});

const commercialSnapshotEquals = (
  left: ReturnType<typeof normalizeCommercialSnapshot>,
  right: ReturnType<typeof normalizeCommercialSnapshot>
) =>
  left.enabled === right.enabled &&
  left.vendorId === right.vendorId &&
  left.startDate?.toISOString() === right.startDate?.toISOString() &&
  left.endDate?.toISOString() === right.endDate?.toISOString() &&
  left.billingCycle === right.billingCycle &&
  left.amount === right.amount;

const syncCommercialContractHistory = async (
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    assetId: string;
    contractType: 'rental' | 'amc';
    next: ReturnType<typeof normalizeCommercialSnapshot>;
    currentContract?: AssetCommercialContract | null;
  }
) => {
  const activeContract = params.currentContract ?? null;
  const snapshotChanged = !activeContract
    ? params.next.enabled
    : !commercialSnapshotEquals(
        normalizeCommercialSnapshot({
          enabled: activeContract.isActive,
          vendorId: activeContract.vendorId,
          startDate: activeContract.startDate,
          endDate: activeContract.endDate,
          billingCycle: activeContract.billingCycle,
          amount: activeContract.amount === null ? null : Number(activeContract.amount.toString())
        }),
        params.next
      );

  if (!params.next.enabled) {
    if (activeContract?.isActive) {
      if (params.contractType === 'rental') {
        await tx.assetRentalContract.update({
          where: { id: activeContract.id },
          data: {
            isActive: false,
            endedAt: new Date()
          }
        });
      } else {
        await tx.assetAmcContract.update({
          where: { id: activeContract.id },
          data: {
            isActive: false,
            endedAt: new Date()
          }
        });
      }
    }
    return;
  }

  if (activeContract?.isActive && !snapshotChanged) {
    return;
  }

  if (activeContract?.isActive) {
    if (params.contractType === 'rental') {
      await tx.assetRentalContract.update({
        where: { id: activeContract.id },
        data: {
          isActive: false,
          endedAt: new Date()
        }
      });
    } else {
      await tx.assetAmcContract.update({
        where: { id: activeContract.id },
        data: {
          isActive: false,
          endedAt: new Date()
        }
      });
    }
  }

  const startDate = params.next.startDate ?? new Date();
  const endDate = params.next.endDate ?? startDate;

  const createData = {
    tenantId: params.tenantId,
    assetId: params.assetId,
    vendorId: params.next.vendorId,
    startDate,
    endDate,
    billingCycle: params.next.billingCycle ?? 'monthly',
    amount: params.next.amount,
    isActive: true,
    endedAt: null
  };

  if (params.contractType === 'rental') {
    await tx.assetRentalContract.create({
      data: createData
    });
  } else {
    await tx.assetAmcContract.create({
      data: createData
    });
  }
};

const validateCommercialSelections = (params: {
  isRental: boolean;
  isAmc: boolean;
  rentalVendorId: string | null;
  rentalStartDate: Date | null;
  rentalEndDate: Date | null;
  rentalBillingCycle: z.infer<typeof assetBillingCycleSchema> | null;
  rentalAmount: number | null;
  amcVendorId: string | null;
  amcStartDate: Date | null;
  amcEndDate: Date | null;
  amcBillingCycle: z.infer<typeof assetBillingCycleSchema> | null;
  amcAmount: number | null;
  warrantyDueDate: Date | null;
  isWarranty: boolean;
}) => {
  if (params.isRental && params.isAmc) {
    throw new ValidationError('Rental and AMC cannot both be active at the same time');
  }

  if (params.isWarranty && !params.warrantyDueDate) {
    throw new ValidationError('Warranty due date is required when warranty is enabled');
  }

  if (params.isRental) {
    if (!params.rentalVendorId || !params.rentalStartDate || !params.rentalEndDate || !params.rentalBillingCycle || params.rentalAmount === null) {
      throw new ValidationError('Rental vendor, start date, end date, billing cycle, and amount are required when rental is enabled');
    }
  }

  if (params.isAmc) {
    if (!params.amcVendorId || !params.amcStartDate || !params.amcEndDate || !params.amcBillingCycle || params.amcAmount === null) {
      throw new ValidationError('AMC vendor, start date, end date, billing cycle, and amount are required when AMC is enabled');
    }
  }
};

const formatAssetImage = (image: {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: image.id,
  fileName: image.fileName,
  fileUrl: image.fileUrl,
  storagePath: image.storagePath,
  mimeType: image.mimeType,
  fileSizeBytes: image.fileSizeBytes,
  sortOrder: image.sortOrder,
  isPrimary: image.isPrimary,
  createdAt: image.createdAt.toISOString(),
  updatedAt: image.updatedAt.toISOString()
});

const formatLifecycleImage = (image: {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  sortOrder: number;
  createdAt: Date;
}) => ({
  id: image.id,
  fileName: image.fileName,
  fileUrl: image.fileUrl,
  storagePath: image.storagePath,
  mimeType: image.mimeType,
  fileSizeBytes: image.fileSizeBytes,
  sortOrder: image.sortOrder,
  createdAt: image.createdAt.toISOString()
});

const formatEmployeeAssetEvidenceImage = (image: {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  sortOrder: number;
  createdAt: Date;
}) => ({
  id: image.id,
  fileName: image.fileName,
  fileUrl: image.fileUrl,
  storagePath: image.storagePath,
  mimeType: image.mimeType,
  fileSizeBytes: image.fileSizeBytes,
  sortOrder: image.sortOrder,
  createdAt: image.createdAt.toISOString()
});

const formatEmployeeAssetEvent = (event: {
  id: string;
  tenantId: string;
  assetId: string;
  employeeId: string | null;
  allocationId: string | null;
  eventType: 'created' | 'updated' | 'archived' | 'allocated' | 'space_allocated' | 'replaced' | 'returned' | 'acknowledged' | 'space_released' | 'status_changed' | 'image_added' | 'image_removed' | 'image_reordered';
  eventAt: Date;
  actorMembershipId: string;
  payloadJson: Prisma.JsonValue | null;
  createdAt: Date;
  images?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    sortOrder: number;
    createdAt: Date;
  }>;
}) => ({
  id: event.id,
  tenantId: event.tenantId,
  assetId: event.assetId,
  employeeId: event.employeeId,
  allocationId: event.allocationId,
  eventType: event.eventType,
  eventAt: event.eventAt.toISOString(),
  actorMembershipId: event.actorMembershipId,
  payloadJson: event.payloadJson,
  createdAt: event.createdAt.toISOString(),
  images: (event.images ?? []).map(formatEmployeeAssetEvidenceImage)
});

const getAcknowledgementContextFromPayload = (payloadJson: Prisma.JsonValue | null) => {
  if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
    return 'receipt' as const;
  }

  const acknowledgementContext = (payloadJson as { acknowledgementContext?: unknown })
    .acknowledgementContext;
  if (
    acknowledgementContext === 'receipt' ||
    acknowledgementContext === 'return' ||
    acknowledgementContext === 'replacement' ||
    acknowledgementContext === 'issue_logged' ||
    acknowledgementContext === 'issue_resolved' ||
    acknowledgementContext === 'maintenance_handover' ||
    acknowledgementContext === 'repair_return'
  ) {
    if (acknowledgementContext === 'maintenance_handover') {
      return 'issue_logged';
    }

    if (acknowledgementContext === 'repair_return') {
      return 'issue_resolved';
    }

    return acknowledgementContext;
  }

  return 'receipt' as const;
};

type MaintenanceAcknowledgementEvent = {
  eventType: string;
  payloadJson: Prisma.JsonValue | null;
  eventAt: Date;
  id: string;
  employee?: {
    id: string;
    displayName: string;
    email: string | null;
    employeeCode: string | null;
  } | null;
  images?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    sortOrder: number;
    createdAt: Date;
  }>;
};

const getMaintenanceAcknowledgementEvent = (
  events: MaintenanceAcknowledgementEvent[],
  maintenanceEventId: string
) =>
  [...events]
    .reverse()
    .find((event) => {
      if (event.eventType !== 'acknowledged') {
        return false;
      }

      const payloadJson = event.payloadJson;
      if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
        return false;
      }

      const payload = payloadJson as {
        acknowledgementContext?: unknown;
        maintenanceEventId?: unknown;
      };

      const acknowledgementContext =
        payload.acknowledgementContext === 'maintenance_handover'
          ? 'issue_logged'
          : payload.acknowledgementContext === 'repair_return'
            ? 'issue_resolved'
            : payload.acknowledgementContext;

      return (
        payload.maintenanceEventId === maintenanceEventId &&
        (acknowledgementContext === 'issue_logged' ||
          acknowledgementContext === 'issue_resolved')
      );
    }) ?? null;

const getMaintenanceAcknowledgementEventMap = (
  events: MaintenanceAcknowledgementEvent[]
) => {
  const acknowledgementMap = new Map<string, MaintenanceAcknowledgementEvent>();

  for (const event of events) {
    if (event.eventType !== 'acknowledged') {
      continue;
    }

    const payloadJson = event.payloadJson;
    if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
      continue;
    }

    const payload = payloadJson as {
      acknowledgementContext?: unknown;
      maintenanceEventId?: unknown;
    };

    const acknowledgementContext =
      payload.acknowledgementContext === 'maintenance_handover'
        ? 'issue_logged'
        : payload.acknowledgementContext === 'repair_return'
          ? 'issue_resolved'
          : payload.acknowledgementContext;

    if (
      typeof payload.maintenanceEventId !== 'string' ||
      (acknowledgementContext !== 'issue_logged' &&
        acknowledgementContext !== 'issue_resolved')
    ) {
      continue;
    }

    if (!acknowledgementMap.has(payload.maintenanceEventId)) {
      acknowledgementMap.set(payload.maintenanceEventId, event);
    }
  }

  return acknowledgementMap;
};

const getAcknowledgementNoteFromPayload = (payloadJson: Prisma.JsonValue | null) => {
  if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
    return null;
  }

  const notes = (payloadJson as { notes?: unknown }).notes;
  return typeof notes === 'string' && notes.trim() ? notes.trim() : null;
};

type AssetCommercialContract = {
  id: string;
  tenantId: string;
  assetId: string;
  vendorId: string | null;
  startDate: Date;
  endDate: Date | null;
  billingCycle: z.infer<typeof assetBillingCycleSchema>;
  amount: { toString(): string } | null;
  isActive: boolean;
  endedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  vendor?: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
};

type MaintenanceEventVendor = {
  id: string;
  vendorName: string;
  vendorCode: string | null;
};

const formatVendorReference = (vendor: MaintenanceEventVendor | null | undefined) =>
  vendor
    ? {
        id: vendor.id,
        vendorName: vendor.vendorName,
        vendorCode: vendor.vendorCode
      }
    : null;

type MaintenanceEventReference = {
  id: string;
  eventType: MaintenanceEventType;
  eventDate: Date;
};

type MaintenanceEventSummaryRecord = MaintenanceEventReference & {
  notes: string | null;
  vendorId: string | null;
  vendorDetails: string | null;
  costAmount: { toString(): string } | null;
  vendor: MaintenanceEventVendor | null | undefined;
  images?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    sortOrder: number;
    createdAt: Date;
  }>;
};

const formatMaintenanceEventSummary = (event: MaintenanceEventSummaryRecord) => ({
  id: event.id,
  eventType: event.eventType,
  eventDate: event.eventDate.toISOString(),
  notes: event.notes,
  vendorId: event.vendorId,
  vendor: formatVendorReference(event.vendor),
  vendorDetails: event.vendorDetails,
  costAmount: event.costAmount === null ? null : Number(event.costAmount.toString()),
  images: (event.images ?? []).map(formatLifecycleImage)
});

type AllocationAcknowledgementContext =
  | 'receipt'
  | 'return'
  | 'replacement'
  | 'issue_logged'
  | 'issue_resolved';

type AllocationAcknowledgementEvent = {
  id: string;
  eventType: string;
  payloadJson: Prisma.JsonValue | null;
  eventAt: Date;
  images?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    sortOrder: number;
    createdAt: Date;
  }>;
};

type AllocationAcknowledgementState = {
  context: AllocationAcknowledgementContext;
  label: string;
  statusLabel: string;
  required: boolean;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  acknowledgementEventId: string | null;
  evidenceImages: ReturnType<typeof formatEmployeeAssetEvidenceImage>[];
  maintenanceEventId: string | null;
  maintenanceEvent: ReturnType<typeof formatMaintenanceEventSummary> | null;
};

const acknowledgementLabelByContext: Record<AllocationAcknowledgementContext, string> = {
  receipt: 'Receipt acknowledgement',
  return: 'Return acknowledgement',
  replacement: 'Replacement acknowledgement',
  issue_logged: 'Issue logged acknowledgement',
  issue_resolved: 'Issue resolved acknowledgement'
};

const getAllocationWindowEnd = ({
  status,
  actualReturnDate,
  updatedAt
}: {
  status: z.infer<typeof allocationStatusSchema>;
  actualReturnDate: Date | null;
  updatedAt: Date;
}) => {
  if (status === 'active') {
    return null;
  }

  return actualReturnDate ?? updatedAt;
};

const getRelevantMaintenanceEventsForAllocation = (allocation: {
  allocationDate: Date;
  actualReturnDate: Date | null;
  updatedAt: Date;
  status: z.infer<typeof allocationStatusSchema>;
  asset?: {
    maintenanceEvents?: MaintenanceEventSummaryRecord[];
  } | null;
}) => {
  const maintenanceEvents = allocation.asset?.maintenanceEvents ?? [];
  const windowStart = allocation.allocationDate;
  const windowEnd = getAllocationWindowEnd(allocation);

  return maintenanceEvents.filter((event) => {
    if (event.eventDate < windowStart) {
      return false;
    }

    if (windowEnd && event.eventDate > windowEnd) {
      return false;
    }

    return true;
  });
};

const getLatestAcknowledgementEventForContext = (
  events: AllocationAcknowledgementEvent[],
  context: AllocationAcknowledgementContext,
  maintenanceEventId?: string | null
) =>
  [...events]
    .reverse()
    .find((event) => {
      if (event.eventType !== 'acknowledged') {
        return false;
      }

      if (getAcknowledgementContextFromPayload(event.payloadJson) !== context) {
        return false;
      }

      if (context === 'issue_logged' || context === 'issue_resolved') {
        if (!maintenanceEventId) {
          return false;
        }

        if (!event.payloadJson || typeof event.payloadJson !== 'object' || Array.isArray(event.payloadJson)) {
          return false;
        }

        return (event.payloadJson as { maintenanceEventId?: unknown }).maintenanceEventId === maintenanceEventId;
      }

      return true;
    }) ?? null;

const buildAllocationAcknowledgementState = ({
  context,
  required,
  acknowledgementEvent,
  maintenanceEvent
}: {
  context: AllocationAcknowledgementContext;
  required: boolean;
  acknowledgementEvent: AllocationAcknowledgementEvent | null;
  maintenanceEvent?: MaintenanceEventSummaryRecord | null;
}): AllocationAcknowledgementState => {
  const label = acknowledgementLabelByContext[context];
  const acknowledged = Boolean(acknowledgementEvent);

  return {
    context,
    label,
    statusLabel: !required
      ? `${label} not required`
      : acknowledged
        ? `${label} acknowledged`
        : `${label} pending`,
    required,
    acknowledged,
    acknowledgedAt: acknowledgementEvent?.eventAt.toISOString() ?? null,
    acknowledgementEventId: acknowledgementEvent?.id ?? null,
    evidenceImages: (acknowledgementEvent?.images ?? []).map(formatEmployeeAssetEvidenceImage),
    maintenanceEventId: maintenanceEvent?.id ?? null,
    maintenanceEvent: maintenanceEvent ? formatMaintenanceEventSummary(maintenanceEvent) : null
  };
};

const deriveAllocationAcknowledgementSummary = (allocation: {
  allocationDate: Date;
  actualReturnDate: Date | null;
  updatedAt: Date;
  status: z.infer<typeof allocationStatusSchema>;
  asset?: {
    maintenanceEvents?: MaintenanceEventSummaryRecord[];
  } | null;
  events?: AllocationAcknowledgementEvent[];
}) => {
  const events = allocation.events ?? [];
  const relevantMaintenanceEvents = getRelevantMaintenanceEventsForAllocation(allocation);
  const latestRelevantMaintenanceEvent = relevantMaintenanceEvents.at(0) ?? null;
  const latestIssueLoggedEvent =
    relevantMaintenanceEvents.find((event) => event.eventType === 'issue_logged') ?? null;
  const latestIssueResolvedEvent =
    relevantMaintenanceEvents.find((event) => event.eventType === 'issue_resolved') ?? null;
  const pendingIssueLoggedEvent =
    relevantMaintenanceEvents.find(
      (event) =>
        event.eventType === 'issue_logged' &&
        !getLatestAcknowledgementEventForContext(events, 'issue_logged', event.id)
    ) ?? null;
  const pendingIssueResolvedEvent =
    relevantMaintenanceEvents.find(
      (event) =>
        event.eventType === 'issue_resolved' &&
        !getLatestAcknowledgementEventForContext(events, 'issue_resolved', event.id)
    ) ?? null;

  const receipt = buildAllocationAcknowledgementState({
    context: 'receipt',
    required: true,
    acknowledgementEvent: getLatestAcknowledgementEventForContext(events, 'receipt')
  });
  const returned = buildAllocationAcknowledgementState({
    context: 'return',
    required: allocation.status === 'returned',
    acknowledgementEvent: getLatestAcknowledgementEventForContext(events, 'return')
  });
  const replacement = buildAllocationAcknowledgementState({
    context: 'replacement',
    required: allocation.status === 'replaced',
    acknowledgementEvent: getLatestAcknowledgementEventForContext(events, 'replacement')
  });
  const issueLogged = buildAllocationAcknowledgementState({
    context: 'issue_logged',
    required: Boolean(latestIssueLoggedEvent),
    acknowledgementEvent: getLatestAcknowledgementEventForContext(
      events,
      'issue_logged',
      latestIssueLoggedEvent?.id ?? null
    ),
    maintenanceEvent: latestIssueLoggedEvent
  });
  const issueResolved = buildAllocationAcknowledgementState({
    context: 'issue_resolved',
    required: Boolean(latestIssueResolvedEvent),
    acknowledgementEvent: getLatestAcknowledgementEventForContext(
      events,
      'issue_resolved',
      latestIssueResolvedEvent?.id ?? null
    ),
    maintenanceEvent: latestIssueResolvedEvent
  });

  const current =
    pendingIssueLoggedEvent
      ? buildAllocationAcknowledgementState({
          context: 'issue_logged',
          required: true,
          acknowledgementEvent: null,
          maintenanceEvent: pendingIssueLoggedEvent
        })
      : pendingIssueResolvedEvent
        ? buildAllocationAcknowledgementState({
            context: 'issue_resolved',
            required: true,
            acknowledgementEvent: null,
            maintenanceEvent: pendingIssueResolvedEvent
          })
        : !returned.acknowledged && returned.required
          ? returned
          : !replacement.acknowledged && replacement.required
            ? replacement
            : !receipt.acknowledged
              ? receipt
              : issueResolved.acknowledged
                ? issueResolved
                : issueLogged.acknowledged
                  ? issueLogged
                  : returned.acknowledged
                    ? returned
                    : replacement.acknowledged
                      ? replacement
                      : receipt;

  return {
    receipt,
    return: returned,
    replacement,
    issueLogged,
    issueResolved,
    current,
    latestRelevantMaintenanceEvent: latestRelevantMaintenanceEvent
      ? formatMaintenanceEventSummary(latestRelevantMaintenanceEvent)
      : null
  };
};

const formatCommercialContract = (contract: AssetCommercialContract) => ({
  id: contract.id,
  tenantId: contract.tenantId,
  assetId: contract.assetId,
  vendorId: contract.vendorId,
  vendor: contract.vendor
    ? {
        id: contract.vendor.id,
        vendorName: contract.vendor.vendorName,
        vendorCode: contract.vendor.vendorCode
      }
    : null,
  startDate: contract.startDate.toISOString(),
  endDate: contract.endDate?.toISOString() ?? null,
  billingCycle: contract.billingCycle,
  amount: contract.amount === null ? null : Number(contract.amount.toString()),
  isActive: contract.isActive,
  endedAt: contract.endedAt?.toISOString() ?? null,
  createdAt: contract.createdAt.toISOString(),
  updatedAt: contract.updatedAt.toISOString()
});

const validateMaintenanceEventSelection = ({
  eventType,
  vendorId,
  costAmount
}: {
  eventType: z.infer<typeof assetMaintenanceEventTypeSchema>;
  vendorId: string | null;
  costAmount: number | null;
}) => {
  if (maintenanceEventVendorRequiredTypes.has(eventType) && !vendorId) {
    throw new ValidationError('Vendor selection is required for this maintenance event type');
  }

  if (maintenanceEventCostRequiredTypes.has(eventType) && costAmount === null) {
    throw new ValidationError('Cost amount is required for this maintenance event type');
  }

  if (!maintenanceEventVendorAllowedTypes.has(eventType) && vendorId) {
    throw new ValidationError('Vendor selection is not allowed for this maintenance event type');
  }

  if (!maintenanceEventCostAllowedTypes.has(eventType) && costAmount !== null) {
    throw new ValidationError('Cost amount is not allowed for this maintenance event type');
  }
};

const formatAsset = (asset: {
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
  rentalVendorId: string | null;
  amcVendorId: string | null;
  conditionStatus: z.infer<typeof assetConditionStatusSchema>;
  contents: string | null;
  specifications: string | null;
  purchaseOrRentalPrice: { toString(): string } | null;
  warrantyCost: { toString(): string } | null;
  isWarranty: boolean;
  warrantyDueDate: Date | null;
  isRental: boolean;
  rentalStartDate: Date | null;
  rentalEndDate: Date | null;
  rentalBillingCycle: z.infer<typeof assetBillingCycleSchema> | null;
  rentalAmount: { toString(): string } | null;
  isAmc: boolean;
  amcStartDate: Date | null;
  amcEndDate: Date | null;
  amcBillingCycle: z.infer<typeof assetBillingCycleSchema> | null;
  amcAmount: { toString(): string } | null;
  orderNumber: string | null;
  vendorDetails: string | null;
  remarks: string | null;
  assignableToEmployee: boolean;
  description: string | null;
  status: z.infer<typeof assetStatusSchema>;
  procuredOn: Date | null;
  disposedAt: Date | null;
  disposalReason: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  vendor?: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  rentalVendor?: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  amcVendor?: {
    id: string;
    vendorName: string;
    vendorCode: string | null;
  } | null;
  allocations?: Array<{
    id: string;
    allocationDate: Date;
    actualReturnDate: Date | null;
    status: z.infer<typeof allocationStatusSchema>;
    updatedAt: Date;
    employee: {
      id: string;
      displayName: string;
      email: string;
      employeeCode: string | null;
    };
    employeeAcknowledgedAt?: Date | null;
    employeeAcknowledgedEventId?: string | null;
    employeeAcknowledged?: boolean;
    events?: Array<{
      id: string;
      eventType:
        | 'created'
        | 'updated'
        | 'archived'
        | 'allocated'
        | 'space_allocated'
        | 'replaced'
        | 'returned'
        | 'acknowledged'
        | 'space_released'
        | 'status_changed'
        | 'image_added'
        | 'image_removed'
        | 'image_reordered';
      payloadJson: Prisma.JsonValue | null;
      eventAt: Date;
    }>;
    asset?: {
      id: string;
      assetCategoryId: string | null;
      assetName: string;
      assetCategory: string;
      assetCode: string;
      serialNumber: string | null;
      status: z.infer<typeof assetStatusSchema>;
      images?: Array<{
        id: string;
        fileName: string;
        fileUrl: string;
        storagePath: string;
        mimeType: string | null;
        fileSizeBytes: number;
        sortOrder: number;
        isPrimary: boolean;
        createdAt: Date;
        updatedAt: Date;
      }>;
      latestMaintenanceEventType?: MaintenanceEventType | null;
      latestMaintenanceEventAt?: Date | null;
      latestMaintenanceEventId?: string | null;
      latestMaintenanceEvent?: {
        id: string;
        eventType: MaintenanceEventType;
        eventDate: Date;
        notes: string | null;
        vendorId: string | null;
        vendorDetails: string | null;
        costAmount: { toString(): string } | null;
        vendor: MaintenanceEventVendor | null;
        images?: Array<{
          id: string;
          fileName: string;
          fileUrl: string;
          storagePath: string;
          mimeType: string | null;
          fileSizeBytes: number;
          sortOrder: number;
          createdAt: Date;
        }>;
      } | null;
      maintenanceEvents?: Array<{
        id: string;
        eventType: MaintenanceEventType;
        eventDate: Date;
        notes: string | null;
        vendorId: string | null;
        vendorDetails: string | null;
        costAmount: { toString(): string } | null;
        vendor: MaintenanceEventVendor | null;
        images?: Array<{
          id: string;
          fileName: string;
          fileUrl: string;
          storagePath: string;
          mimeType: string | null;
          fileSizeBytes: number;
          sortOrder: number;
          createdAt: Date;
        }>;
      }>;
    };
  }>;
  spaceAllocations?: Array<{
    id: string;
    allocationDate: Date;
    assetSpace: {
      id: string;
      name: string;
      code: string;
    };
  }>;
  images?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    sortOrder: number;
    isPrimary: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  rentalContracts?: AssetCommercialContract[];
  amcContracts?: AssetCommercialContract[];
}) => ({
  id: asset.id,
  tenantId: asset.tenantId,
  assetTag: asset.assetTag,
  assetName: asset.assetName,
  itemType: asset.itemType,
  assetCategoryId: asset.assetCategoryId,
  assetCategory: asset.assetCategory,
  assetCode: asset.assetCode,
  serialNumber: asset.serialNumber,
  currentUserDisplayName: asset.currentUserDisplayName,
  previousUserDisplayName: asset.previousUserDisplayName,
  manufacturer: asset.manufacturer,
  model: asset.model,
  color: asset.color,
  vendorId: asset.vendorId,
  rentalVendorId: asset.rentalVendorId,
  amcVendorId: asset.amcVendorId,
  vendor: asset.vendor
    ? {
        id: asset.vendor.id,
        vendorName: asset.vendor.vendorName,
        vendorCode: asset.vendor.vendorCode
      }
    : null,
  rentalVendor: asset.rentalVendor
    ? {
        id: asset.rentalVendor.id,
        vendorName: asset.rentalVendor.vendorName,
        vendorCode: asset.rentalVendor.vendorCode
      }
    : null,
  amcVendor: asset.amcVendor
    ? {
        id: asset.amcVendor.id,
        vendorName: asset.amcVendor.vendorName,
        vendorCode: asset.amcVendor.vendorCode
      }
    : null,
  conditionStatus: asset.conditionStatus,
  contents: asset.contents,
  specifications: asset.specifications,
  purchaseOrRentalPrice:
    asset.purchaseOrRentalPrice === null ? null : Number(asset.purchaseOrRentalPrice.toString()),
  warrantyCost: asset.warrantyCost === null ? null : Number(asset.warrantyCost.toString()),
  isWarranty: asset.isWarranty,
  warrantyDueDate: asset.warrantyDueDate?.toISOString() ?? null,
  isRental: asset.isRental,
  rentalStartDate: asset.rentalStartDate?.toISOString() ?? null,
  rentalEndDate: asset.rentalEndDate?.toISOString() ?? null,
  rentalBillingCycle: asset.rentalBillingCycle,
  rentalAmount: asset.rentalAmount === null ? null : Number(asset.rentalAmount.toString()),
  isAmc: asset.isAmc,
  amcStartDate: asset.amcStartDate?.toISOString() ?? null,
  amcEndDate: asset.amcEndDate?.toISOString() ?? null,
  amcBillingCycle: asset.amcBillingCycle,
  amcAmount: asset.amcAmount === null ? null : Number(asset.amcAmount.toString()),
  orderNumber: asset.orderNumber,
  vendorDetails: asset.vendorDetails,
  remarks: asset.remarks,
  assignableToEmployee: asset.assignableToEmployee,
  description: asset.description,
  status: asset.status,
  procuredOn: asset.procuredOn?.toISOString() ?? null,
  disposedAt: asset.disposedAt?.toISOString() ?? null,
  disposalReason: asset.disposalReason,
  archivedAt: asset.archivedAt?.toISOString() ?? null,
  createdAt: asset.createdAt.toISOString(),
  updatedAt: asset.updatedAt.toISOString(),
  rentalContracts: (asset.rentalContracts ?? []).map(formatCommercialContract),
  amcContracts: (asset.amcContracts ?? []).map(formatCommercialContract),
  
  currentAllocation: (() => {
    if (!asset.allocations || asset.allocations.length === 0) {
      return null;
    }

    const currentAllocation = asset.allocations[0];
    const acknowledgementSummary = deriveAllocationAcknowledgementSummary(currentAllocation);

    return {
      id: currentAllocation.id,
      allocationDate: currentAllocation.allocationDate.toISOString(),
      employeeAcknowledgedAt: acknowledgementSummary.receipt.acknowledgedAt,
      employeeAcknowledgedEventId: acknowledgementSummary.receipt.acknowledgementEventId,
      employeeAcknowledged: acknowledgementSummary.receipt.acknowledged,
      latestMaintenanceEventType: acknowledgementSummary.latestRelevantMaintenanceEvent?.eventType ?? null,
      latestMaintenanceEventAt: acknowledgementSummary.latestRelevantMaintenanceEvent?.eventDate ?? null,
      latestMaintenanceEventId: acknowledgementSummary.latestRelevantMaintenanceEvent?.id ?? null,
      latestMaintenanceEvent: acknowledgementSummary.latestRelevantMaintenanceEvent,
      employee: {
        id: currentAllocation.employee.id,
        displayName: currentAllocation.employee.displayName,
        email: currentAllocation.employee.email,
        employeeCode: currentAllocation.employee.employeeCode
      }
    };
  })(),
  currentSpaceAllocation:
    asset.spaceAllocations && asset.spaceAllocations.length > 0
      ? {
          id: asset.spaceAllocations[0].id,
          allocationDate: asset.spaceAllocations[0].allocationDate.toISOString(),
          assetSpace: {
            id: asset.spaceAllocations[0].assetSpace.id,
            name: asset.spaceAllocations[0].assetSpace.name,
            code: asset.spaceAllocations[0].assetSpace.code
          }
        }
      : null,
  images: (asset.images ?? []).map(formatAssetImage)
});

const formatAllocation = (allocation: {
  id: string;
  tenantId: string;
  assetId: string;
  employeeId: string;
  allocatedByMembershipId: string;
  allocationDate: Date;
  expectedReturnDate: Date | null;
  actualReturnDate: Date | null;
  status: z.infer<typeof allocationStatusSchema>;
  replacementOfAllocationId: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  asset?: {
    id: string;
    assetCategoryId: string | null;
    assetName: string;
    assetCategory: string;
    assetCode: string;
    serialNumber: string | null;
    status: z.infer<typeof assetStatusSchema>;
    images?: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
      storagePath: string;
      mimeType: string | null;
      fileSizeBytes: number;
      sortOrder: number;
      isPrimary: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>;
      latestMaintenanceEventType?: MaintenanceEventType | null;
      latestMaintenanceEventAt?: Date | null;
      latestMaintenanceEventId?: string | null;
      latestMaintenanceEvent?: {
        id: string;
        eventType: MaintenanceEventType;
        eventDate: Date;
        notes: string | null;
        vendorId: string | null;
        vendorDetails: string | null;
        costAmount: { toString(): string } | null;
        vendor: MaintenanceEventVendor | null;
        images?: Array<{
          id: string;
          fileName: string;
          fileUrl: string;
          storagePath: string;
          mimeType: string | null;
          fileSizeBytes: number;
          sortOrder: number;
          createdAt: Date;
        }>;
      } | null;
      latestMaintenanceAcknowledgementContext?: 'issue_logged' | 'issue_resolved' | null;
      latestMaintenanceAcknowledgedAt?: Date | null;
      latestMaintenanceAcknowledgedEventId?: string | null;
      maintenanceEvents?: Array<{
        id: string;
        eventType: MaintenanceEventType;
        eventDate: Date;
        notes: string | null;
        vendorId: string | null;
        vendorDetails: string | null;
        costAmount: { toString(): string } | null;
        vendor: MaintenanceEventVendor | null;
        images?: Array<{
          id: string;
          fileName: string;
          fileUrl: string;
          storagePath: string;
          mimeType: string | null;
          fileSizeBytes: number;
          sortOrder: number;
          createdAt: Date;
        }>;
      }>;
    };
  employee?: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
  };
  events?: Array<{
    id: string;
    tenantId: string;
    assetId: string;
    employeeId: string | null;
    allocationId: string | null;
    eventType:
      | 'created'
      | 'updated'
      | 'archived'
      | 'allocated'
      | 'space_allocated'
      | 'replaced'
      | 'returned'
      | 'acknowledged'
      | 'space_released'
      | 'status_changed'
      | 'image_added'
      | 'image_removed'
      | 'image_reordered';
    eventAt: Date;
    actorMembershipId: string;
    payloadJson: Prisma.JsonValue | null;
    createdAt: Date;
    images?: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
      storagePath: string;
      mimeType: string | null;
      fileSizeBytes: number;
      sortOrder: number;
      createdAt: Date;
    }>;
  }>;
}) => {
  const acknowledgementSummary = deriveAllocationAcknowledgementSummary(allocation);

  return {
    id: allocation.id,
    tenantId: allocation.tenantId,
    assetId: allocation.assetId,
    employeeId: allocation.employeeId,
    allocatedByMembershipId: allocation.allocatedByMembershipId,
    allocationDate: allocation.allocationDate.toISOString(),
    expectedReturnDate: allocation.expectedReturnDate?.toISOString() ?? null,
    actualReturnDate: allocation.actualReturnDate?.toISOString() ?? null,
    status: allocation.status,
    replacementOfAllocationId: allocation.replacementOfAllocationId,
    notes: allocation.notes,
    createdAt: allocation.createdAt.toISOString(),
    updatedAt: allocation.updatedAt.toISOString(),
    asset: allocation.asset
      ? {
          id: allocation.asset.id,
          assetCategoryId: allocation.asset.assetCategoryId,
          assetName: allocation.asset.assetName,
          assetCategory: allocation.asset.assetCategory,
          assetCode: allocation.asset.assetCode,
          serialNumber: allocation.asset.serialNumber,
          status: allocation.asset.status,
          images: (allocation.asset.images ?? []).map(formatAssetImage),
          latestMaintenanceEventType: acknowledgementSummary.latestRelevantMaintenanceEvent?.eventType ?? null,
          latestMaintenanceEventAt: acknowledgementSummary.latestRelevantMaintenanceEvent?.eventDate ?? null,
          latestMaintenanceEventId: acknowledgementSummary.latestRelevantMaintenanceEvent?.id ?? null,
          latestMaintenanceEvent: acknowledgementSummary.latestRelevantMaintenanceEvent
        }
      : null,
    employee: allocation.employee
      ? {
          id: allocation.employee.id,
          displayName: allocation.employee.displayName,
          email: allocation.employee.email,
          employeeCode: allocation.employee.employeeCode
        }
      : null,
    events: (allocation.events ?? []).map(formatEmployeeAssetEvent),
    employeeAcknowledgedAt: acknowledgementSummary.receipt.acknowledgedAt,
    employeeAcknowledgedEventId: acknowledgementSummary.receipt.acknowledgementEventId,
    employeeAcknowledged: acknowledgementSummary.receipt.acknowledged,
    acknowledgementSummary
  };
};

const createEmployeeAssetEventWithImages = async (
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    assetId: string;
    employeeId: string | null;
    allocationId: string | null;
    eventType:
      | 'created'
      | 'updated'
      | 'archived'
      | 'allocated'
      | 'space_allocated'
      | 'replaced'
      | 'returned'
      | 'acknowledged'
      | 'space_released'
      | 'status_changed'
      | 'image_added'
      | 'image_removed'
      | 'image_reordered';
    actorMembershipId: string;
    idempotencyKey?: string | null;
    payloadJson?: Prisma.InputJsonValue;
    images?: EmployeeAssetEvidenceImage[];
  }
) => {
  const event = await tx.employeeAssetEvent.create({
    data: {
      tenantId: params.tenantId,
      assetId: params.assetId,
      employeeId: params.employeeId,
      allocationId: params.allocationId,
      eventType: params.eventType,
      actorMembershipId: params.actorMembershipId,
      idempotencyKey: params.idempotencyKey ?? null,
      ...(params.payloadJson !== undefined ? { payloadJson: params.payloadJson } : {})
    }
  });

  if (params.images?.length) {
    await tx.employeeAssetEventImage.createMany({
      data: params.images.map((image, index) => ({
        tenantId: params.tenantId,
        employeeAssetEventId: event.id,
        uploadedByMembershipId: params.actorMembershipId,
        fileName: image.fileName,
        fileUrl: image.fileUrl,
        storagePath: image.storagePath,
        mimeType: image.mimeType,
        fileSizeBytes: image.fileSizeBytes,
        sortOrder: index
      }))
    });
  }

  return event;
};

const ensureEmployeeInTenant = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const employeeAssetAllocationInclude = {
  asset: {
    include: {
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      },
      maintenanceEvents: {
        orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          vendor: {
            select: {
              id: true,
              vendorName: true,
              vendorCode: true
            }
          },
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
          }
        }
      }
    }
  },
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true
    }
  },
  events: {
    include: {
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ eventAt: 'asc' }, { createdAt: 'asc' }]
  }
} satisfies Prisma.EmployeeAssetAllocationInclude;

const ensureAssetSpaceInTenant = async (assetSpaceId: string, tenantId: string) => {
  const assetSpace = await prisma.assetSpace.findFirst({
    where: {
      id: assetSpaceId,
      tenantId,
      archivedAt: null
    },
    select: {
      id: true,
      name: true,
      isActive: true
    }
  });

  if (!assetSpace) {
    throw new NotFoundError('Asset space', assetSpaceId);
  }

  if (!assetSpace.isActive) {
    throw new ConflictError('Asset space is inactive');
  }

  return assetSpace;
};

const getEssEmployee = async (session: TenantScopedSession) => {
  ensureEmployeeRole(session);
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

const formatAssetSpace = (assetSpace: {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  activeAllocationCount?: number;
}) => ({
  id: assetSpace.id,
  tenantId: assetSpace.tenantId,
  name: assetSpace.name,
  code: assetSpace.code,
  description: assetSpace.description,
  isActive: assetSpace.isActive,
  activeAllocationCount: assetSpace.activeAllocationCount ?? 0,
  archivedAt: assetSpace.archivedAt?.toISOString() ?? null,
  createdAt: assetSpace.createdAt.toISOString(),
  updatedAt: assetSpace.updatedAt.toISOString()
});

export const listAssetSpaces = async (
  tenantId: string,
  session: TenantScopedSession,
  options?: {
    includeArchived?: boolean;
  }
) => {
  ensureTenantAdmin(tenantId, session);
  const includeArchived = options?.includeArchived ?? false;

  const spaces = await prisma.assetSpace.findMany({
    where: {
      tenantId,
      ...(includeArchived ? {} : { archivedAt: null })
    },
    orderBy: [{ name: 'asc' }]
  });

  const activeCounts =
    spaces.length === 0
      ? []
      : await prisma.assetSpaceAllocation.groupBy({
          by: ['assetSpaceId'],
          where: {
            tenantId,
            status: 'active',
            assetSpaceId: {
              in: spaces.map((space) => space.id)
            }
          },
          _count: {
            _all: true
          }
        });

  const activeCountBySpaceId = new Map(
    activeCounts.map((entry) => [entry.assetSpaceId, entry._count._all])
  );

  return spaces.map((space) =>
    formatAssetSpace({
      ...space,
      activeAllocationCount: activeCountBySpaceId.get(space.id) ?? 0
    })
  );
};

export const createAssetSpace = async (
  input: z.input<typeof createAssetSpaceSchema>,
  session: TenantScopedSession
) => {
  const parsed = createAssetSpaceSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const code = normalizeSpaceCode(parsed.code ?? parsed.name);
  if (!code) {
    throw new ValidationError('Asset space code cannot be empty');
  }

  const duplicate = await prisma.assetSpace.findFirst({
    where: {
      tenantId: parsed.tenantId,
      code: {
        equals: code,
        mode: 'insensitive'
      },
      archivedAt: null
    },
    select: { id: true }
  });

  if (duplicate) {
    throw new ConflictError('Asset space code already exists for this tenant');
  }

  const created = await prisma.assetSpace.create({
    data: {
      tenantId: parsed.tenantId,
      name: parsed.name.trim(),
      code,
      description: normalizeValue(parsed.description),
      isActive: parsed.isActive
    }
  });

  return formatAssetSpace(created);
};

export const archiveAssetSpace = async (
  assetSpaceId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);

  const assetSpace = await prisma.assetSpace.findFirst({
    where: {
      id: assetSpaceId,
      tenantId,
      archivedAt: null
    },
    select: {
      id: true,
      name: true
    }
  });

  if (!assetSpace) {
    throw new NotFoundError('Asset space', assetSpaceId);
  }

  const activeAllocations = await prisma.assetSpaceAllocation.count({
    where: {
      tenantId,
      assetSpaceId,
      status: 'active'
    }
  });

  if (activeAllocations > 0) {
    throw new ConflictError(
      'Cannot archive "' +
        assetSpace.name +
        '" because ' +
        String(activeAllocations) +
        ' asset(s) are still assigned.'
    );
  }

  const archived = await prisma.assetSpace.update({
    where: { id: assetSpaceId },
    data: {
      isActive: false,
      archivedAt: new Date()
    }
  });

  return formatAssetSpace(archived);
};

export const listAssets = async (tenantId: string, session: TenantScopedSession) => {
  ensureTenantAdmin(tenantId, session);

  const assets = await prisma.asset.findMany({
    where: {
      tenantId,
      archivedAt: null
    },
    include: {
      allocations: {
        where: {
          status: 'active'
        },
        orderBy: [{ allocationDate: 'desc' }],
        take: 1,
        include: employeeAssetAllocationInclude
      },
      spaceAllocations: {
        where: {
          status: 'active'
        },
        orderBy: [{ allocationDate: 'desc' }],
        take: 1,
        include: {
          assetSpace: {
            select: {
              id: true,
              name: true,
              code: true
            }
          }
        }
      },
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ updatedAt: 'desc' }]
  });

  return assets.map(formatAsset);
};

type ListAssetsFilter = {
  status?: 'all' | z.infer<typeof assetStatusSchema>;
  holder?: 'all' | 'employee' | 'space' | 'unallocated';
  assetCategoryId?: string;
  vendorId?: string;
  search?: string;
  employeeName?: string;
  sortBy?: 'updatedAt' | 'assetName' | 'status';
  sortDirection?: 'asc' | 'desc';
  hasWarranty?: 'all' | 'yes' | 'no';
  hasRental?: 'all' | 'yes' | 'no';
  hasAmc?: 'all' | 'yes' | 'no';
  assignableToEmployee?: boolean;
};

const resolveCommercialFlagsWhere = (filter: ListAssetsFilter): Prisma.AssetWhereInput => {
  const conditions: Prisma.AssetWhereInput[] = [];

  if (filter.hasWarranty === 'yes') {
    conditions.push({ isWarranty: true });
  } else if (filter.hasWarranty === 'no') {
    conditions.push({ isWarranty: false });
  }

  if (filter.hasRental === 'yes') {
    conditions.push({ isRental: true });
  } else if (filter.hasRental === 'no') {
    conditions.push({ isRental: false });
  }

  if (filter.hasAmc === 'yes') {
    conditions.push({ isAmc: true });
  } else if (filter.hasAmc === 'no') {
    conditions.push({ isAmc: false });
  }

  if (conditions.length === 0) {
    return {};
  }

  return {
    AND: conditions
  };
};

const resolveHolderWhere = (holder: NonNullable<ListAssetsFilter['holder']>) => {
  if (holder === 'employee') {
    return {
      allocations: {
        some: {
          status: 'active' as const
        }
      }
    };
  }

  if (holder === 'space') {
    return {
      spaceAllocations: {
        some: {
          status: 'active' as const
        }
      }
    };
  }

  if (holder === 'unallocated') {
    return {
      AND: [
        {
          allocations: {
            none: {
              status: 'active' as const
            }
          }
        },
        {
          spaceAllocations: {
            none: {
              status: 'active' as const
            }
          }
        }
      ]
    };
  }

  return {};
};

export const listAssetsWithFilter = async (
  tenantId: string,
  session: TenantScopedSession,
  filter: ListAssetsFilter
) => {
  ensureTenantAdmin(tenantId, session);

  const status = filter.status ?? 'all';
  const holder = filter.holder ?? 'all';
  const assetCategoryId = normalizeValue(filter.assetCategoryId);
  const vendorId = normalizeValue(filter.vendorId);
  const searchTerm = normalizeValue(filter.search);
  const employeeName = normalizeValue(filter.employeeName);
  const sortBy = filter.sortBy ?? 'updatedAt';
  const sortDirection = filter.sortDirection ?? 'desc';
  const commercialFlagsWhere = resolveCommercialFlagsWhere(filter);
  const assignableToEmployeeWhere =
    typeof filter.assignableToEmployee === 'boolean'
      ? { assignableToEmployee: filter.assignableToEmployee }
      : {};
  const orderBy =
    sortBy === 'assetName'
      ? [{ assetName: sortDirection }]
      : sortBy === 'status'
        ? [{ status: sortDirection }, { updatedAt: 'desc' as const }]
        : [{ updatedAt: sortDirection }];
  const where: Prisma.AssetWhereInput =
    status === 'all'
        ? {
            tenantId,
            ...assignableToEmployeeWhere,
            ...resolveHolderWhere(holder),
            ...commercialFlagsWhere,
            ...(assetCategoryId ? { assetCategoryId } : {}),
            ...(vendorId ? { vendorId } : {}),
            ...(searchTerm
              ? {
                OR: [
                  { assetTag: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                  { itemType: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                  { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } },
                  { manufacturer: { contains: searchTerm, mode: 'insensitive' as const } },
                  { model: { contains: searchTerm, mode: 'insensitive' as const } },
                  { currentUserDisplayName: { contains: searchTerm, mode: 'insensitive' as const } }
                ]
              }
            : {}),
            ...(employeeName
              ? {
                  OR: [
                    { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' as const } },
                    {
                      allocations: {
                        some: {
                          status: 'active' as const,
                          employee: {
                            displayName: {
                              contains: employeeName,
                              mode: 'insensitive' as const
                            }
                          }
                        }
                      }
                    }
                  ]
                }
              : {})
        }
      : status === 'archived'
        ? {
            tenantId,
            archivedAt: { not: null as Date | null },
            ...assignableToEmployeeWhere,
            ...resolveHolderWhere(holder),
            ...commercialFlagsWhere,
            ...(assetCategoryId ? { assetCategoryId } : {}),
            ...(vendorId ? { vendorId } : {}),
            ...(searchTerm
              ? {
                  OR: [
                    { assetTag: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { itemType: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } },
                    { manufacturer: { contains: searchTerm, mode: 'insensitive' as const } },
                    { model: { contains: searchTerm, mode: 'insensitive' as const } },
                    { currentUserDisplayName: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {}),
            ...(employeeName
              ? {
                  OR: [
                    { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' as const } },
                    {
                      allocations: {
                        some: {
                          status: 'active' as const,
                          employee: {
                            displayName: {
                              contains: employeeName,
                              mode: 'insensitive' as const
                            }
                          }
                        }
                      }
                    }
                  ]
                }
              : {})
          }
        : {
            tenantId,
            archivedAt: null as Date | null,
            status,
            ...assignableToEmployeeWhere,
            ...resolveHolderWhere(holder),
            ...commercialFlagsWhere,
            ...(assetCategoryId ? { assetCategoryId } : {}),
            ...(vendorId ? { vendorId } : {}),
            ...(searchTerm
              ? {
                  OR: [
                    { assetTag: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { itemType: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } },
                    { manufacturer: { contains: searchTerm, mode: 'insensitive' as const } },
                    { model: { contains: searchTerm, mode: 'insensitive' as const } },
                    { currentUserDisplayName: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {}),
            ...(employeeName
              ? {
                  OR: [
                    { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' as const } },
                    {
                      allocations: {
                        some: {
                          status: 'active' as const,
                          employee: {
                            displayName: {
                              contains: employeeName,
                              mode: 'insensitive' as const
                            }
                          }
                        }
                      }
                    }
                  ]
                }
              : {})
          };

  if (searchTerm && employeeName) {
    where.AND = [
      {
        OR: [
          { assetName: { contains: searchTerm, mode: 'insensitive' } },
          { assetCategory: { contains: searchTerm, mode: 'insensitive' } },
          { assetCode: { contains: searchTerm, mode: 'insensitive' } },
          { serialNumber: { contains: searchTerm, mode: 'insensitive' } }
        ]
      },
      {
        OR: [
          { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' } },
          {
            allocations: {
              some: {
                status: 'active',
                employee: {
                  displayName: { contains: employeeName, mode: 'insensitive' }
                }
              }
            }
          }
        ]
      }
    ];
    delete where.OR;
  }

  const assets = await prisma.asset.findMany({
    where,
    include: {
      allocations: {
        where: {
          status: 'active'
        },
        orderBy: [{ allocationDate: 'desc' }],
        take: 1,
        include: employeeAssetAllocationInclude
      },
      spaceAllocations: {
        where: {
          status: 'active'
        },
        orderBy: [{ allocationDate: 'desc' }],
        take: 1,
        include: {
          assetSpace: {
            select: {
              id: true,
              name: true,
              code: true
            }
          }
        }
      },
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy
  });

  return assets.map(formatAsset);
};

export const listAssetsPage = async (
  tenantId: string,
  session: TenantScopedSession,
  filter: ListAssetsFilter & { page?: number; pageSize?: number }
) => {
  ensureTenantAdmin(tenantId, session);

  const pageSize = Math.min(Math.max(filter.pageSize ?? 10, 1), 1000);
  const page = Math.max(filter.page ?? 1, 1);
  const skip = (page - 1) * pageSize;

  const status = filter.status ?? 'all';
  const holder = filter.holder ?? 'all';
  const assetCategoryId = normalizeValue(filter.assetCategoryId);
  const vendorId = normalizeValue(filter.vendorId);
  const searchTerm = normalizeValue(filter.search);
  const employeeName = normalizeValue(filter.employeeName);
  const sortBy = filter.sortBy ?? 'updatedAt';
  const sortDirection = filter.sortDirection ?? 'desc';
  const commercialFlagsWhere = resolveCommercialFlagsWhere(filter);
  const orderBy =
    sortBy === 'assetName'
      ? [{ assetName: sortDirection }]
      : sortBy === 'status'
        ? [{ status: sortDirection }, { updatedAt: 'desc' as const }]
        : [{ updatedAt: sortDirection }];
  const where =
    status === 'all'
        ? {
            tenantId,
            ...resolveHolderWhere(holder),
            ...commercialFlagsWhere,
            ...(assetCategoryId ? { assetCategoryId } : {}),
            ...(vendorId ? { vendorId } : {}),
            ...(searchTerm
              ? {
                OR: [
                  { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                  { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                ]
              }
            : {}),
            ...(employeeName
              ? {
                  OR: [
                    { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' as const } },
                    {
                      allocations: {
                        some: {
                          status: 'active' as const,
                          employee: {
                            displayName: {
                              contains: employeeName,
                              mode: 'insensitive' as const
                            }
                          }
                        }
                      }
                    }
                  ]
                }
              : {})
        }
      : status === 'archived'
        ? {
            tenantId,
            archivedAt: { not: null as Date | null },
            ...resolveHolderWhere(holder),
            ...commercialFlagsWhere,
            ...(assetCategoryId ? { assetCategoryId } : {}),
            ...(vendorId ? { vendorId } : {}),
            ...(searchTerm
              ? {
                  OR: [
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {}),
            ...(employeeName
              ? {
                  OR: [
                    { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' as const } },
                    {
                      allocations: {
                        some: {
                          status: 'active' as const,
                          employee: {
                            displayName: {
                              contains: employeeName,
                              mode: 'insensitive' as const
                            }
                          }
                        }
                      }
                    }
                  ]
                }
              : {})
          }
        : {
            tenantId,
            archivedAt: null as Date | null,
            status,
            ...resolveHolderWhere(holder),
            ...commercialFlagsWhere,
            ...(assetCategoryId ? { assetCategoryId } : {}),
            ...(vendorId ? { vendorId } : {}),
            ...(searchTerm
              ? {
                  OR: [
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {}),
            ...(employeeName
              ? {
                  OR: [
                    { currentUserDisplayName: { contains: employeeName, mode: 'insensitive' as const } },
                    {
                      allocations: {
                        some: {
                          status: 'active' as const,
                          employee: {
                            displayName: {
                              contains: employeeName,
                              mode: 'insensitive' as const
                            }
                          }
                        }
                      }
                    }
                  ]
                }
              : {})
          };

  const [total, assets] = await Promise.all([
    prisma.asset.count({ where }),
    prisma.asset.findMany({
      where,
      include: {
        allocations: {
          where: {
            status: 'active'
          },
          orderBy: [{ allocationDate: 'desc' }],
          take: 1,
          include: employeeAssetAllocationInclude
        },
        spaceAllocations: {
          where: {
            status: 'active'
          },
          orderBy: [{ allocationDate: 'desc' }],
          take: 1,
          include: {
            assetSpace: {
              select: {
                id: true,
                name: true,
                code: true
            }
          }
        }
      },
      vendor: {
        select: {
          id: true,
          vendorName: true,
            vendorCode: true
          }
        },
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      },
      orderBy,
      skip,
      take: pageSize
    })
  ]);

  const totalPages = Math.max(Math.ceil(total / pageSize), 1);

  return {
    assets: assets.map(formatAsset),
    pageInfo: {
      page,
      pageSize,
      total,
      totalPages
    }
  };
};

export const getAssetById = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId,
      archivedAt: null
    },
    include: {
      allocations: {
        where: { status: 'active' },
        orderBy: [{ allocationDate: 'desc' }],
        take: 1,
        include: {
          employee: {
            select: {
              id: true,
              displayName: true,
              email: true,
              employeeCode: true
            }
          }
        }
      },
      vendor: {
        select: {
          id: true,
          vendorName: true,
          vendorCode: true
        }
      },
      rentalVendor: {
        select: {
          id: true,
          vendorName: true,
          vendorCode: true
        }
      },
      amcVendor: {
        select: {
          id: true,
          vendorName: true,
          vendorCode: true
        }
      },
      rentalContracts: {
        where: {
          tenantId
        },
        include: {
          vendor: {
            select: {
              id: true,
              vendorName: true,
              vendorCode: true
            }
          }
        },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
      },
      amcContracts: {
        where: {
          tenantId
        },
        include: {
          vendor: {
            select: {
              id: true,
              vendorName: true,
              vendorCode: true
            }
          }
        },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
      },
      spaceAllocations: {
        where: { status: 'active' },
        orderBy: [{ allocationDate: 'desc' }],
        take: 1,
        include: {
          assetSpace: {
            select: {
              id: true,
              name: true,
              code: true
            }
          }
        }
      },
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  return formatAsset(asset);
};

export const createAsset = async (
  input: z.input<typeof createAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = createAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  assertImageLimit(parsed.images.length);

  const serialNumber = normalizeValue(parsed.serialNumber);
  const status =
    parsed.status === 'archived'
      ? 'available'
      : normalizeAssetStatus(parsed.status);
  const isWarranty = parsed.isWarranty;
  const isRental = parsed.isRental;
  const isAmc = parsed.isAmc;
  const warrantyDueDate = normalizeMaybeDate(parsed.warrantyDueDate) ?? null;
  const rentalStartDate = normalizeMaybeDate(parsed.rentalStartDate) ?? null;
  const rentalEndDate = normalizeMaybeDate(parsed.rentalEndDate) ?? null;
  const amcStartDate = normalizeMaybeDate(parsed.amcStartDate) ?? null;
  const amcEndDate = normalizeMaybeDate(parsed.amcEndDate) ?? null;
  const rentalVendorId = normalizeValue(parsed.rentalVendorId);
  const amcVendorId = normalizeValue(parsed.amcVendorId);
  const rentalBillingCycle = parsed.rentalBillingCycle ?? null;
  const amcBillingCycle = parsed.amcBillingCycle ?? null;
  const warrantyCost =
    parsed.warrantyCost === null || parsed.warrantyCost === undefined ? null : parsed.warrantyCost;
  const rentalAmount =
    parsed.rentalAmount === null || parsed.rentalAmount === undefined ? null : parsed.rentalAmount;
  const amcAmount =
    parsed.amcAmount === null || parsed.amcAmount === undefined ? null : parsed.amcAmount;

  validateCommercialSelections({
    isWarranty,
    isRental,
    isAmc,
    warrantyDueDate,
    rentalVendorId,
    rentalStartDate,
    rentalEndDate,
    rentalBillingCycle,
    rentalAmount,
    amcVendorId,
    amcStartDate,
    amcEndDate,
    amcBillingCycle,
    amcAmount
  });

  const asset = await prisma.$transaction(async (tx) => {
    const nextAssetCategoryId =
      parsed.assetCategoryId === undefined ? null : parsed.assetCategoryId;
    let resolvedAssetCategoryId: string | null = null;
    let resolvedAssetCategory = parsed.assetCategory?.trim() ?? null;
    let resolvedAssetCode = parsed.assetCode ? normalizeCode(parsed.assetCode) : null;
    let resolvedAssetTag = parsed.assetTag ? normalizeCode(parsed.assetTag) : null;

    if (nextAssetCategoryId) {
      const categoryAllocation = await reserveNextAssetCategoryIdentifier(
        tx,
        parsed.tenantId,
        nextAssetCategoryId
      );
      resolvedAssetCategoryId = categoryAllocation.assetCategoryId;
      resolvedAssetCategory = categoryAllocation.assetCategoryName;
      resolvedAssetCode = categoryAllocation.generatedAssetCode;
      resolvedAssetTag = categoryAllocation.generatedAssetCode;
    } else {
      if (!resolvedAssetCategory || !resolvedAssetCode) {
        throw new ValidationError(
          'Asset category and asset tag are required when no category master is selected'
        );
      }

      resolvedAssetTag = normalizeCode(parsed.assetTag ?? resolvedAssetCode);

      const duplicate = await tx.asset.findFirst({
        where: {
          tenantId: parsed.tenantId,
          archivedAt: null,
          OR: [
            { assetTag: { equals: resolvedAssetTag, mode: 'insensitive' } },
            { assetCode: { equals: resolvedAssetCode, mode: 'insensitive' } }
          ]
        },
        select: { id: true, assetTag: true, assetCode: true }
      });

      if (duplicate) {
        if ((duplicate.assetTag ?? '').toLowerCase() === resolvedAssetTag.toLowerCase()) {
          throw new ConflictError('Asset tag already exists for this tenant');
        }
        if (duplicate.assetCode.toLowerCase() === resolvedAssetCode.toLowerCase()) {
          throw new ConflictError('Asset tag already exists for this tenant');
        }
        throw new ConflictError('Generated asset tag already exists for this tenant');
      }
    }

    const resolvedVendorId = await resolveVendorReference(parsed.tenantId, parsed.vendorId);

    const created = await tx.asset.create({
      data: {
        tenantId: parsed.tenantId,
        assetCategoryId: resolvedAssetCategoryId,
        assetTag: resolvedAssetTag,
        assetName: parsed.assetName.trim(),
        itemType: normalizeValue(parsed.itemType),
        assetCategory: resolvedAssetCategory,
        assetCode: resolvedAssetCode,
        serialNumber,
        currentUserDisplayName: normalizeValue(parsed.currentUserDisplayName),
        previousUserDisplayName: normalizeValue(parsed.previousUserDisplayName),
        manufacturer: normalizeValue(parsed.manufacturer),
        model: normalizeValue(parsed.model),
        color: normalizeValue(parsed.color),
        conditionStatus: parsed.conditionStatus,
        contents: normalizeValue(parsed.contents),
        specifications: normalizeValue(parsed.specifications),
        purchaseOrRentalPrice:
          parsed.purchaseOrRentalPrice === null || parsed.purchaseOrRentalPrice === undefined
            ? null
            : parsed.purchaseOrRentalPrice,
        warrantyCost,
        isWarranty,
        warrantyDueDate,
        isRental,
        rentalVendorId: isRental ? rentalVendorId : null,
        rentalStartDate: isRental ? rentalStartDate : null,
        rentalEndDate: isRental ? rentalEndDate : null,
        rentalBillingCycle: isRental ? rentalBillingCycle : null,
        rentalAmount: isRental ? rentalAmount : null,
        isAmc,
        amcVendorId: isAmc ? amcVendorId : null,
        amcStartDate: isAmc ? amcStartDate : null,
        amcEndDate: isAmc ? amcEndDate : null,
        amcBillingCycle: isAmc ? amcBillingCycle : null,
        amcAmount: isAmc ? amcAmount : null,
        orderNumber: normalizeValue(parsed.orderNumber),
        vendorId: resolvedVendorId,
        vendorDetails: normalizeValue(parsed.vendorDetails),
        remarks: normalizeValue(parsed.remarks),
        assignableToEmployee: parsed.assignableToEmployee,
        description: normalizeValue(parsed.description),
        status,
        procuredOn: parseDateOrNull(parsed.procuredOn)
      }
    });

    if (isRental) {
      await tx.assetRentalContract.create({
        data: {
          tenantId: parsed.tenantId,
          assetId: created.id,
          vendorId: rentalVendorId as string,
          startDate: rentalStartDate as Date,
          endDate: rentalEndDate as Date,
          billingCycle: rentalBillingCycle as z.infer<typeof assetBillingCycleSchema>,
          amount: rentalAmount,
          isActive: true,
          endedAt: null
        }
      });
    }

    if (isAmc) {
      await tx.assetAmcContract.create({
        data: {
          tenantId: parsed.tenantId,
          assetId: created.id,
          vendorId: amcVendorId as string,
          startDate: amcStartDate as Date,
          endDate: amcEndDate as Date,
          billingCycle: amcBillingCycle as z.infer<typeof assetBillingCycleSchema>,
          amount: amcAmount,
          isActive: true,
          endedAt: null
        }
      });
    }

    if (parsed.images.length > 0) {
      await tx.assetImage.createMany({
        data: parsed.images.map((image, index) => ({
          tenantId: parsed.tenantId,
          assetId: created.id,
          fileName: image.fileName.trim(),
          fileUrl: image.fileUrl,
          storagePath: image.storagePath,
          mimeType: normalizeValue(image.mimeType),
          fileSizeBytes: image.fileSizeBytes,
          sortOrder: index,
          isPrimary: index === 0
        }))
      });
    }

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: created.id,
        eventType: 'created',
        actorMembershipId: session.membershipId
      }
    });

    return tx.asset.findUniqueOrThrow({
      where: { id: created.id },
      include: {
        vendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        rentalVendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        amcVendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        rentalContracts: {
          where: {
            tenantId: parsed.tenantId
          },
          include: {
            vendor: {
              select: {
                id: true,
                vendorName: true,
                vendorCode: true
              }
            }
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
        },
        amcContracts: {
          where: {
            tenantId: parsed.tenantId
          },
          include: {
            vendor: {
              select: {
                id: true,
                vendorName: true,
                vendorCode: true
              }
            }
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
        },
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset created',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: asset.id
  });

  return formatAsset(asset);
};

export const updateAsset = async (
  input: z.input<typeof updateAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: parsed.assetId,
      tenantId: parsed.tenantId,
      archivedAt: null
    },
    include: {
      rentalVendor: {
        select: {
          id: true,
          vendorName: true,
          vendorCode: true
        }
      },
      amcVendor: {
        select: {
          id: true,
          vendorName: true,
          vendorCode: true
        }
      },
      rentalContracts: {
        where: {
          tenantId: parsed.tenantId
        },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
      },
      amcContracts: {
        where: {
          tenantId: parsed.tenantId
        },
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
      },
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', parsed.assetId);
  }

  if (
    asset.assetCategoryId &&
    parsed.assetCategoryId !== undefined &&
    parsed.assetCategoryId !== asset.assetCategoryId
  ) {
    throw new ValidationError('Governed asset categories are locked to preserve identifiers');
  }

  const governedAssetIdentifier = asset.assetTag ?? asset.assetCode;
  const nextAssetCategoryId =
    parsed.assetCategoryId === undefined ? asset.assetCategoryId : parsed.assetCategoryId;
  const nextAssetCode =
    asset.assetCategoryId && governedAssetIdentifier
      ? normalizeCode(governedAssetIdentifier)
      : parsed.assetCode === undefined || parsed.assetCode === null
        ? asset.assetCode
        : normalizeCode(parsed.assetCode);
  const nextAssetTag =
    asset.assetCategoryId && governedAssetIdentifier
      ? normalizeCode(governedAssetIdentifier)
      : parsed.assetTag === undefined
        ? asset.assetTag
        : parsed.assetTag === null
          ? nextAssetCode
          : normalizeCode(parsed.assetTag);
  const nextSerialNumber =
    parsed.serialNumber === undefined
      ? asset.serialNumber
      : normalizeValue(parsed.serialNumber);
  const nextStatus = parsed.status ? normalizeAssetStatus(parsed.status) : asset.status;
  const nextVendorId =
    parsed.vendorId === undefined
      ? asset.vendorId
      : await resolveVendorReference(parsed.tenantId, parsed.vendorId, asset.vendorId);
  const nextIsWarranty = parsed.isWarranty === undefined ? asset.isWarranty : parsed.isWarranty;
  const nextWarrantyCost =
    parsed.warrantyCost === undefined
      ? asset.warrantyCost === null
        ? null
        : Number(asset.warrantyCost.toString())
      : parsed.warrantyCost === null
        ? null
        : parsed.warrantyCost;
  const nextWarrantyDueDate =
    parsed.warrantyDueDate === undefined
      ? asset.warrantyDueDate ?? null
      : parseDateOrNull(parsed.warrantyDueDate);
  const nextIsRental = parsed.isRental === undefined ? asset.isRental : parsed.isRental;
  const nextRentalVendorId =
    parsed.rentalVendorId === undefined
      ? asset.rentalVendorId
      : normalizeValue(parsed.rentalVendorId);
  const nextRentalStartDate =
    parsed.rentalStartDate === undefined
      ? asset.rentalStartDate ?? null
      : parseDateOrNull(parsed.rentalStartDate);
  const nextRentalEndDate =
    parsed.rentalEndDate === undefined
      ? asset.rentalEndDate ?? null
      : parseDateOrNull(parsed.rentalEndDate);
  const nextRentalBillingCycle =
    parsed.rentalBillingCycle === undefined ? asset.rentalBillingCycle : parsed.rentalBillingCycle;
  const nextRentalAmount =
    parsed.rentalAmount === undefined
      ? asset.rentalAmount === null
        ? null
        : Number(asset.rentalAmount.toString())
      : parsed.rentalAmount === null
        ? null
        : parsed.rentalAmount;
  const nextIsAmc = parsed.isAmc === undefined ? asset.isAmc : parsed.isAmc;
  const nextAmcVendorId =
    parsed.amcVendorId === undefined
      ? asset.amcVendorId
      : normalizeValue(parsed.amcVendorId);
  const nextAmcStartDate =
    parsed.amcStartDate === undefined
      ? asset.amcStartDate ?? null
      : parseDateOrNull(parsed.amcStartDate);
  const nextAmcEndDate =
    parsed.amcEndDate === undefined ? asset.amcEndDate ?? null : parseDateOrNull(parsed.amcEndDate);
  const nextAmcBillingCycle =
    parsed.amcBillingCycle === undefined ? asset.amcBillingCycle : parsed.amcBillingCycle;
  const nextAmcAmount =
    parsed.amcAmount === undefined
      ? asset.amcAmount === null
        ? null
        : Number(asset.amcAmount.toString())
      : parsed.amcAmount === null
        ? null
        : parsed.amcAmount;

  validateCommercialSelections({
    isWarranty: nextIsWarranty,
    isRental: nextIsRental,
    isAmc: nextIsAmc,
    warrantyDueDate: nextWarrantyDueDate,
    rentalVendorId: nextIsRental ? nextRentalVendorId : null,
    rentalStartDate: nextIsRental ? nextRentalStartDate : null,
    rentalEndDate: nextIsRental ? nextRentalEndDate : null,
    rentalBillingCycle: nextIsRental ? nextRentalBillingCycle : null,
    rentalAmount: nextIsRental ? nextRentalAmount : null,
    amcVendorId: nextIsAmc ? nextAmcVendorId : null,
    amcStartDate: nextIsAmc ? nextAmcStartDate : null,
    amcEndDate: nextIsAmc ? nextAmcEndDate : null,
    amcBillingCycle: nextIsAmc ? nextAmcBillingCycle : null,
    amcAmount: nextIsAmc ? nextAmcAmount : null
  });

  if (nextStatus === 'archived') {
    throw new ValidationError('Use archive endpoint to archive an asset');
  }

  let nextAssetCategory = asset.assetCategory;
  if (!asset.assetCategoryId && nextAssetCategoryId) {
    const category = await prisma.assetCategory.findFirst({
      where: {
        id: nextAssetCategoryId,
        tenantId: parsed.tenantId,
        isActive: true,
        archivedAt: null
      },
      select: {
        id: true,
        categoryName: true
      }
    });

    if (!category) {
      throw new NotFoundError('Asset category', nextAssetCategoryId);
    }

    nextAssetCategory = category.categoryName;
  } else if (asset.assetCategoryId) {
    nextAssetCategory = asset.assetCategory;
  } else if (parsed.assetCategory !== undefined) {
    nextAssetCategory = parsed.assetCategory?.trim() ?? '';
  }

  if (asset.assetCategoryId) {
    if (!governedAssetIdentifier) {
      throw new ValidationError('Governed asset tag is locked to preserve identifiers');
    }

    const normalizedGovernedIdentifier = normalizeCode(governedAssetIdentifier);
    const submittedAssetCode =
      parsed.assetCode === undefined || parsed.assetCode === null
        ? null
        : normalizeCode(parsed.assetCode);
    const submittedAssetTag =
      parsed.assetTag === undefined || parsed.assetTag === null
        ? null
        : normalizeCode(parsed.assetTag);

    if (submittedAssetCode && submittedAssetCode !== normalizedGovernedIdentifier) {
      throw new ValidationError('Governed asset tag is locked to preserve identifiers');
    }

    if (submittedAssetTag && submittedAssetTag !== normalizedGovernedIdentifier) {
      throw new ValidationError('Governed asset tag is locked to preserve identifiers');
    }
  }

  const duplicate = await prisma.asset.findFirst({
    where: {
      tenantId: parsed.tenantId,
      archivedAt: null,
      id: { not: asset.id },
      OR: [
        ...(nextAssetTag
          ? [{ assetTag: { equals: nextAssetTag, mode: 'insensitive' as const } }]
          : []),
        { assetCode: { equals: nextAssetCode, mode: 'insensitive' } }
      ]
    }
  });

  if (duplicate) {
    if ((duplicate.assetTag ?? '').toLowerCase() === (nextAssetTag ?? '').toLowerCase()) {
      throw new ConflictError('Asset tag already exists for this tenant');
    }
    if (duplicate.assetCode.toLowerCase() === nextAssetCode.toLowerCase()) {
      throw new ConflictError('Asset tag already exists for this tenant');
    }
    throw new ConflictError('Generated asset tag already exists for this tenant');
  }

  const activeAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });
  const activeSpaceAllocation = await prisma.assetSpaceAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });
  const hasActiveHolderAllocation = Boolean(activeAllocation || activeSpaceAllocation);

  if (hasActiveHolderAllocation && !isAllocatedLikeStatus(nextStatus)) {
    throw new ConflictError(
      'Asset with active allocation must remain in allocated status'
    );
  }

  if (!hasActiveHolderAllocation && isAllocatedLikeStatus(nextStatus)) {
    throw new ValidationError(
      'Use allocation flow to move an asset into allocated status'
    );
  }

  const removeImageIds = new Set(parsed.removeImageIds ?? []);
  const existingRemainingIds = asset.images
    .map((image) => image.id)
    .filter((id) => !removeImageIds.has(id));
  assertImageLimit(existingRemainingIds.length + parsed.images.length);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.asset.update({
      where: { id: asset.id },
      data: {
        assetTag: nextAssetTag,
        assetName: parsed.assetName?.trim() ?? asset.assetName,
        itemType:
          parsed.itemType === undefined ? asset.itemType : normalizeValue(parsed.itemType),
        assetCategoryId: nextAssetCategoryId,
        assetCategory: nextAssetCategory,
        assetCode: nextAssetCode,
        serialNumber: nextSerialNumber,
        currentUserDisplayName:
          parsed.currentUserDisplayName === undefined
            ? asset.currentUserDisplayName
            : normalizeValue(parsed.currentUserDisplayName),
        previousUserDisplayName:
          parsed.previousUserDisplayName === undefined
            ? asset.previousUserDisplayName
            : normalizeValue(parsed.previousUserDisplayName),
        manufacturer:
          parsed.manufacturer === undefined
            ? asset.manufacturer
            : normalizeValue(parsed.manufacturer),
        model: parsed.model === undefined ? asset.model : normalizeValue(parsed.model),
        color: parsed.color === undefined ? asset.color : normalizeValue(parsed.color),
        conditionStatus:
          parsed.conditionStatus === undefined ? asset.conditionStatus : parsed.conditionStatus,
        contents:
          parsed.contents === undefined ? asset.contents : normalizeValue(parsed.contents),
        specifications:
          parsed.specifications === undefined
            ? asset.specifications
            : normalizeValue(parsed.specifications),
        purchaseOrRentalPrice:
          parsed.purchaseOrRentalPrice === undefined
            ? asset.purchaseOrRentalPrice
            : parsed.purchaseOrRentalPrice,
        warrantyCost: nextWarrantyCost,
        isWarranty: nextIsWarranty,
        warrantyDueDate: nextIsWarranty ? nextWarrantyDueDate : null,
        isRental: nextIsRental,
        rentalVendorId: nextIsRental ? nextRentalVendorId : null,
        rentalStartDate: nextIsRental ? nextRentalStartDate : null,
        rentalEndDate: nextIsRental ? nextRentalEndDate : null,
        rentalBillingCycle: nextIsRental ? nextRentalBillingCycle : null,
        rentalAmount: nextIsRental ? nextRentalAmount : null,
        isAmc: nextIsAmc,
        amcVendorId: nextIsAmc ? nextAmcVendorId : null,
        amcStartDate: nextIsAmc ? nextAmcStartDate : null,
        amcEndDate: nextIsAmc ? nextAmcEndDate : null,
        amcBillingCycle: nextIsAmc ? nextAmcBillingCycle : null,
        amcAmount: nextIsAmc ? nextAmcAmount : null,
        orderNumber:
          parsed.orderNumber === undefined
            ? asset.orderNumber
            : normalizeValue(parsed.orderNumber),
        vendorId: nextVendorId,
        vendorDetails:
          parsed.vendorDetails === undefined
            ? asset.vendorDetails
            : normalizeValue(parsed.vendorDetails),
        remarks: parsed.remarks === undefined ? asset.remarks : normalizeValue(parsed.remarks),
        assignableToEmployee:
          parsed.assignableToEmployee === undefined
            ? asset.assignableToEmployee
            : parsed.assignableToEmployee,
        description:
          parsed.description === undefined
            ? asset.description
            : normalizeValue(parsed.description),
        status: nextStatus,
        procuredOn:
          parsed.procuredOn === undefined
            ? asset.procuredOn
            : parseDateOrNull(parsed.procuredOn)
      }
    });

    await syncCommercialContractHistory(tx, {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      contractType: 'rental',
      next: normalizeCommercialSnapshot({
        enabled: nextIsRental,
        vendorId: nextIsRental ? nextRentalVendorId : null,
        startDate: nextIsRental ? nextRentalStartDate : null,
        endDate: nextIsRental ? nextRentalEndDate : null,
        billingCycle: nextIsRental ? nextRentalBillingCycle : null,
        amount: nextIsRental ? nextRentalAmount : null
      }),
      currentContract: asset.rentalContracts.find((contract) => contract.isActive) ?? null
    });

    await syncCommercialContractHistory(tx, {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      contractType: 'amc',
      next: normalizeCommercialSnapshot({
        enabled: nextIsAmc,
        vendorId: nextIsAmc ? nextAmcVendorId : null,
        startDate: nextIsAmc ? nextAmcStartDate : null,
        endDate: nextIsAmc ? nextAmcEndDate : null,
        billingCycle: nextIsAmc ? nextAmcBillingCycle : null,
        amount: nextIsAmc ? nextAmcAmount : null
      }),
      currentContract: asset.amcContracts.find((contract) => contract.isActive) ?? null
    });

    if (removeImageIds.size > 0) {
      await tx.assetImage.deleteMany({
        where: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          id: {
            in: [...removeImageIds]
          }
        }
      });

      await tx.employeeAssetEvent.create({
        data: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          eventType: 'image_removed',
          actorMembershipId: session.membershipId,
          payloadJson: {
            removedImageIds: [...removeImageIds]
          }
        }
      });
    }

    if (parsed.images.length > 0) {
      const countAfterDelete = await tx.assetImage.count({
        where: {
          tenantId: parsed.tenantId,
          assetId: asset.id
        }
      });

      await tx.assetImage.createMany({
        data: parsed.images.map((image, index) => ({
          tenantId: parsed.tenantId,
          assetId: asset.id,
          fileName: image.fileName.trim(),
          fileUrl: image.fileUrl,
          storagePath: image.storagePath,
          mimeType: normalizeValue(image.mimeType),
          fileSizeBytes: image.fileSizeBytes,
          sortOrder: countAfterDelete + index,
          isPrimary: false
        }))
      });

      await tx.employeeAssetEvent.create({
        data: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          eventType: 'image_added',
          actorMembershipId: session.membershipId,
          payloadJson: {
            addedImageCount: parsed.images.length
          }
        }
      });
    }

    const refreshedImages = await tx.assetImage.findMany({
      where: {
        tenantId: parsed.tenantId,
        assetId: asset.id
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    });

    const preferredOrder = parsed.imageOrder ?? [];
    const orderedIds = preferredOrder.filter((id) =>
      refreshedImages.some((image) => image.id === id)
    );
    const unorderedIds = refreshedImages
      .map((image) => image.id)
      .filter((id) => !orderedIds.includes(id));
    const finalOrder = [...orderedIds, ...unorderedIds];

    await Promise.all(
      finalOrder.map((imageId, index) =>
        tx.assetImage.update({
          where: { id: imageId },
          data: {
            sortOrder: index,
            isPrimary: index === 0
          }
        })
      )
    );

    if (parsed.imageOrder && parsed.imageOrder.length > 0) {
      await tx.employeeAssetEvent.create({
        data: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          eventType: 'image_reordered',
          actorMembershipId: session.membershipId,
          payloadJson: {
            imageOrder: finalOrder
          }
        }
      });
    }

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        eventType: 'updated',
        actorMembershipId: session.membershipId
      }
    });

    if (nextStatus !== asset.status) {
      await tx.employeeAssetEvent.create({
        data: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          eventType: 'status_changed',
          actorMembershipId: session.membershipId,
          payloadJson: {
            previousStatus: asset.status,
            nextStatus
          }
        }
      });
    }

    return tx.asset.findUniqueOrThrow({
      where: { id: asset.id },
      include: {
        vendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        rentalVendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        amcVendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        rentalContracts: {
          where: {
            tenantId: parsed.tenantId
          },
          include: {
            vendor: {
              select: {
                id: true,
                vendorName: true,
                vendorCode: true
              }
            }
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
        },
        amcContracts: {
          where: {
            tenantId: parsed.tenantId
          },
          include: {
            vendor: {
              select: {
                id: true,
                vendorName: true,
                vendorCode: true
              }
            }
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
        },
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset updated',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: asset.id
  });

  return formatAsset(updated);
};

export const archiveAsset = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId,
      archivedAt: null
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  const activeAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });

  if (activeAllocation) {
    throw new ConflictError('Allocated asset cannot be archived');
  }

  const archived = await prisma.$transaction(async (tx) => {
    const next = await tx.asset.update({
      where: { id: asset.id },
      data: {
        status: 'archived',
        archivedAt: new Date()
      },
      include: {
        vendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId,
        assetId: asset.id,
        eventType: 'archived',
        actorMembershipId: session.membershipId
      }
    });

    return next;
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset archived',
    tenantId,
    actorUserId: session.userId,
    assetId: asset.id
  });

  return formatAsset(archived);
};

export const restoreAsset = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  if (!asset.archivedAt || asset.status !== 'archived') {
    throw new ValidationError('Only archived assets can be restored');
  }

  const restored = await prisma.$transaction(async (tx) => {
    const next = await tx.asset.update({
      where: { id: asset.id },
      data: {
        status: 'available',
        archivedAt: null
      },
      include: {
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId,
        assetId: asset.id,
        eventType: 'status_changed',
        actorMembershipId: session.membershipId,
        payloadJson: {
          previousStatus: 'archived',
          nextStatus: 'available',
          action: 'restored'
        }
      }
    });

    return next;
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset restored',
    tenantId,
    actorUserId: session.userId,
    assetId: asset.id
  });

  return formatAsset(restored);
};

export const changeAssetStatus = async (
  input: z.input<typeof changeAssetStatusSchema>,
  session: TenantScopedSession
) => {
  const parsed = changeAssetStatusSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: parsed.assetId,
      tenantId: parsed.tenantId,
      archivedAt: null
    },
    include: {
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', parsed.assetId);
  }

  const nextStatus = normalizeAssetStatus(parsed.status);
  if (nextStatus === 'archived') {
    throw new ValidationError('Use archive endpoint to archive an asset');
  }

  const activeAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });

  if (activeAllocation && !isAllocatedLikeStatus(nextStatus)) {
    throw new ConflictError(
      'Asset with active allocation must remain in allocated status'
    );
  }

  if (!activeAllocation && isAllocatedLikeStatus(nextStatus)) {
    throw new ValidationError(
      'Use employee allocation flow to move an asset into allocated status'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.asset.update({
      where: { id: asset.id },
      data: {
        status: nextStatus,
        disposedAt: nextStatus === 'disposed' ? new Date() : null,
        disposalReason:
          nextStatus === 'disposed' ? normalizeValue(parsed.notes) : null
      },
      include: {
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });

    const statusEvent = await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        eventType: 'status_changed',
        actorMembershipId: session.membershipId,
        payloadJson: {
          previousStatus: asset.status,
          nextStatus,
          notes: normalizeValue(parsed.notes)
        }
      }
    });

    if (parsed.images.length > 0) {
      await tx.employeeAssetEventImage.createMany({
        data: parsed.images.map((image, index) => ({
          tenantId: parsed.tenantId,
          employeeAssetEventId: statusEvent.id,
          uploadedByMembershipId: session.membershipId,
          fileName: image.fileName.trim(),
          fileUrl: image.fileUrl,
          storagePath: image.storagePath,
          mimeType: normalizeValue(image.mimeType),
          fileSizeBytes: image.fileSizeBytes,
          sortOrder: index
        }))
      });
    }

    return next;
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset status updated',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: asset.id,
    nextStatus
  });

  return formatAsset(updated);
};

export const listAssetStatusEvents = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId
    },
    select: { id: true }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  const events = await prisma.employeeAssetEvent.findMany({
    where: {
      tenantId,
      assetId,
      eventType: 'status_changed'
    },
    include: {
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ createdAt: 'desc' }]
  });

  return events.map((event) => {
    const payload =
      event.payloadJson && typeof event.payloadJson === 'object' && !Array.isArray(event.payloadJson)
        ? (event.payloadJson as Record<string, unknown>)
        : {};

    const previousStatus =
      typeof payload.previousStatus === 'string' ? payload.previousStatus : null;
    const nextStatus = typeof payload.nextStatus === 'string' ? payload.nextStatus : null;
    const notes = typeof payload.notes === 'string' ? payload.notes : null;

    return {
      id: event.id,
      tenantId: event.tenantId,
      assetId: event.assetId,
      previousStatus,
      nextStatus,
      notes,
      actorMembershipId: event.actorMembershipId,
      images: event.images.map(formatLifecycleImage),
      createdAt: event.createdAt.toISOString()
    };
  });
};

export const listAssetMaintenanceEvents = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId
    },
    select: { id: true }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  const events = await prisma.assetMaintenanceEvent.findMany({
    where: {
      tenantId,
      assetId
    },
    include: {
      vendor: {
        select: {
          id: true,
          vendorName: true,
          vendorCode: true
        }
      },
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }]
  });

  const acknowledgementEvents = await prisma.employeeAssetEvent.findMany({
    where: {
      tenantId,
      assetId,
      eventType: 'acknowledged'
    },
    select: {
      id: true,
      eventType: true,
      eventAt: true,
      payloadJson: true,
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          employeeCode: true
        }
      },
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ eventAt: 'desc' }, { createdAt: 'desc' }]
  });

  const maintenanceAcknowledgementEvents = getMaintenanceAcknowledgementEventMap(
    acknowledgementEvents
  );

  return events.map((event) => {
    const acknowledgedEvent =
      maintenanceAcknowledgementEvents.get(event.id) ??
      getMaintenanceAcknowledgementEvent(acknowledgementEvents, event.id);

    return {
      id: event.id,
      tenantId: event.tenantId,
      assetId: event.assetId,
      eventDate: event.eventDate.toISOString(),
      eventType: event.eventType,
      notes: event.notes,
      vendorId: event.vendorId,
      vendor: formatVendorReference(event.vendor),
      vendorDetails: event.vendorDetails,
      costAmount: event.costAmount ? Number(event.costAmount.toString()) : null,
      actorMembershipId: event.actorMembershipId,
      images: event.images.map(formatLifecycleImage),
      employeeAcknowledged: Boolean(acknowledgedEvent),
      employeeAcknowledgedAt: acknowledgedEvent?.eventAt.toISOString() ?? null,
      employeeAcknowledgedEventId: acknowledgedEvent?.id ?? null,
      employeeAcknowledgement: acknowledgedEvent
        ? {
            id: acknowledgedEvent.id,
            eventAt: acknowledgedEvent.eventAt.toISOString(),
            notes: getAcknowledgementNoteFromPayload(acknowledgedEvent.payloadJson),
            payloadJson: acknowledgedEvent.payloadJson,
            employee: acknowledgedEvent.employee
              ? {
                  id: acknowledgedEvent.employee.id,
                  displayName: acknowledgedEvent.employee.displayName,
                  email: acknowledgedEvent.employee.email,
                  employeeCode: acknowledgedEvent.employee.employeeCode
                }
              : null,
            images: (acknowledgedEvent.images ?? []).map(formatEmployeeAssetEvidenceImage)
          }
        : null,
      createdAt: event.createdAt.toISOString()
    };
  });
};

export const createAssetMaintenanceEvent = async (
  input: z.input<typeof createMaintenanceEventSchema>,
  session: TenantScopedSession
) => {
  const parsed = createMaintenanceEventSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: parsed.assetId,
      tenantId: parsed.tenantId,
      archivedAt: null
    },
    select: {
      id: true,
      status: true
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', parsed.assetId);
  }

  const activeEmployeeAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });
  const activeSpaceAllocation = await prisma.assetSpaceAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });
  const hasActiveHolderAllocation = Boolean(activeEmployeeAllocation || activeSpaceAllocation);
  const returnStatusFromAllocation = hasActiveHolderAllocation ? 'allocated' : 'available';

  const resolvedVendorId = await resolveVendorReference(
    parsed.tenantId,
    parsed.vendorId ?? null
  );
  validateMaintenanceEventSelection({
    eventType: parsed.eventType,
    vendorId: resolvedVendorId,
    costAmount:
      parsed.costAmount === null || parsed.costAmount === undefined
        ? null
        : parsed.costAmount
  });

  const created = await prisma.$transaction(async (tx) => {
    const event = await tx.assetMaintenanceEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: parsed.assetId,
        eventDate: parseDateOrNull(parsed.eventDate) ?? new Date(),
        eventType: parsed.eventType,
        notes: normalizeValue(parsed.notes),
        vendorId: resolvedVendorId,
        vendorDetails: normalizeValue(parsed.vendorDetails),
        costAmount:
          parsed.costAmount === null || parsed.costAmount === undefined
            ? null
            : parsed.costAmount,
        actorMembershipId: session.membershipId
      }
    });

    if (parsed.images.length > 0) {
      await tx.assetMaintenanceEventImage.createMany({
        data: parsed.images.map((image, index) => ({
          tenantId: parsed.tenantId,
          assetMaintenanceEventId: event.id,
          uploadedByMembershipId: session.membershipId,
          fileName: image.fileName.trim(),
          fileUrl: image.fileUrl,
          storagePath: image.storagePath,
          mimeType: normalizeValue(image.mimeType),
          fileSizeBytes: image.fileSizeBytes,
          sortOrder: index
        }))
      });
    }

    if (parsed.eventType === 'issue_logged' || parsed.eventType === 'repair') {
      await tx.asset.update({
        where: { id: parsed.assetId },
        data: {
          status: 'under_maintenance'
        }
      });
    } else if (parsed.eventType === 'issue_resolved') {
      await tx.asset.update({
        where: { id: parsed.assetId },
        data: {
          status: returnStatusFromAllocation
        }
      });
    }

    return tx.assetMaintenanceEvent.findUniqueOrThrow({
      where: { id: event.id },
      include: {
        vendor: {
          select: {
            id: true,
            vendorName: true,
            vendorCode: true
          }
        },
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset maintenance event created',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId,
    eventType: parsed.eventType
  });

  return {
    id: created.id,
    tenantId: created.tenantId,
    assetId: created.assetId,
    eventDate: created.eventDate.toISOString(),
    eventType: created.eventType,
    notes: created.notes,
    vendorId: created.vendorId,
    vendor: formatVendorReference(created.vendor),
    vendorDetails: created.vendorDetails,
    costAmount: created.costAmount ? Number(created.costAmount.toString()) : null,
    actorMembershipId: created.actorMembershipId,
    images: created.images.map(formatLifecycleImage),
    createdAt: created.createdAt.toISOString()
  };
};

export const listAssetDisposals = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId
    },
    select: { id: true }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  const disposals = await prisma.assetDisposal.findMany({
    where: {
      tenantId,
      assetId
    },
    include: {
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ disposalDate: 'desc' }, { createdAt: 'desc' }]
  });

  return disposals.map((disposal) => ({
    id: disposal.id,
    tenantId: disposal.tenantId,
    assetId: disposal.assetId,
    disposalDate: disposal.disposalDate.toISOString(),
    disposalMethod: disposal.disposalMethod,
    disposalReason: disposal.disposalReason,
    approvedByMembershipId: disposal.approvedByMembershipId,
    remarks: disposal.remarks,
    images: disposal.images.map(formatLifecycleImage),
    createdAt: disposal.createdAt.toISOString()
  }));
};

export const createAssetDisposal = async (
  input: z.input<typeof createAssetDisposalSchema>,
  session: TenantScopedSession
) => {
  const parsed = createAssetDisposalSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const asset = await prisma.asset.findFirst({
    where: {
      id: parsed.assetId,
      tenantId: parsed.tenantId,
      archivedAt: null
    },
    select: {
      id: true,
      status: true
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', parsed.assetId);
  }

  const activeAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });

  if (activeAllocation) {
    throw new ConflictError('Allocated asset cannot be disposed');
  }

  const result = await prisma.$transaction(async (tx) => {
    const disposal = await tx.assetDisposal.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: parsed.assetId,
        disposalDate: parseDateOrNull(parsed.disposalDate) ?? new Date(),
        disposalMethod: parsed.disposalMethod.trim(),
        disposalReason: parsed.disposalReason.trim(),
        approvedByMembershipId: session.membershipId,
        remarks: normalizeValue(parsed.remarks)
      }
    });

    if (parsed.images.length > 0) {
      await tx.assetDisposalImage.createMany({
        data: parsed.images.map((image, index) => ({
          tenantId: parsed.tenantId,
          assetDisposalId: disposal.id,
          uploadedByMembershipId: session.membershipId,
          fileName: image.fileName.trim(),
          fileUrl: image.fileUrl,
          storagePath: image.storagePath,
          mimeType: normalizeValue(image.mimeType),
          fileSizeBytes: image.fileSizeBytes,
          sortOrder: index
        }))
      });
    }

    const updatedAsset = await tx.asset.update({
      where: { id: parsed.assetId },
      data: {
        status: 'disposed',
        disposedAt: disposal.disposalDate,
        disposalReason: disposal.disposalReason
      },
      include: {
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: parsed.assetId,
        eventType: 'status_changed',
        actorMembershipId: session.membershipId,
        payloadJson: {
          previousStatus: asset.status,
          nextStatus: 'disposed',
          disposalMethod: disposal.disposalMethod,
          disposalReason: disposal.disposalReason
        }
      }
    });

    return { disposal, updatedAsset };
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset disposed',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId
  });

  return {
    disposal: {
      id: result.disposal.id,
      tenantId: result.disposal.tenantId,
      assetId: result.disposal.assetId,
      disposalDate: result.disposal.disposalDate.toISOString(),
      disposalMethod: result.disposal.disposalMethod,
      disposalReason: result.disposal.disposalReason,
      approvedByMembershipId: result.disposal.approvedByMembershipId,
      remarks: result.disposal.remarks,
      images: parsed.images.map((image, index) =>
        formatLifecycleImage({
          id: `${result.disposal.id}:${String(index)}`,
          fileName: image.fileName,
          fileUrl: image.fileUrl,
          storagePath: image.storagePath,
          mimeType: image.mimeType ?? null,
          fileSizeBytes: image.fileSizeBytes,
          sortOrder: index,
          createdAt: result.disposal.createdAt
        })
      ),
      createdAt: result.disposal.createdAt.toISOString()
    },
    asset: formatAsset(result.updatedAsset)
  };
};

export const deleteAssetStatusEvent = async (
  input: z.input<typeof deleteLifecycleEventSchema>,
  session: TenantScopedSession
) => {
  const parsed = deleteLifecycleEventSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const event = await prisma.employeeAssetEvent.findFirst({
    where: {
      id: parsed.eventId,
      tenantId: parsed.tenantId,
      assetId: parsed.assetId,
      eventType: 'status_changed'
    },
    include: {
      images: true
    }
  });

  if (!event) {
    throw new NotFoundError('Status history event', parsed.eventId);
  }

  const storagePaths = event.images.map((image) => image.storagePath);

  await prisma.$transaction(async (tx) => {
    await tx.employeeAssetEventImage.deleteMany({
      where: {
        tenantId: parsed.tenantId,
        employeeAssetEventId: event.id
      }
    });
    await tx.employeeAssetEvent.delete({
      where: {
        id: event.id
      }
    });
  });

  await deleteLifecycleStoragePaths(storagePaths);

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset status event deleted',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId,
    eventId: event.id
  });
};

export const deleteAssetMaintenanceEvent = async (
  input: z.input<typeof deleteLifecycleEventSchema>,
  session: TenantScopedSession
) => {
  const parsed = deleteLifecycleEventSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const event = await prisma.assetMaintenanceEvent.findFirst({
    where: {
      id: parsed.eventId,
      tenantId: parsed.tenantId,
      assetId: parsed.assetId
    },
    include: {
      images: true
    }
  });

  if (!event) {
    throw new NotFoundError('Maintenance event', parsed.eventId);
  }

  const storagePaths = event.images.map((image) => image.storagePath);

  await prisma.$transaction(async (tx) => {
    await tx.assetMaintenanceEventImage.deleteMany({
      where: {
        tenantId: parsed.tenantId,
        assetMaintenanceEventId: event.id
      }
    });
    await tx.assetMaintenanceEvent.delete({
      where: {
        id: event.id
      }
    });
  });

  await deleteLifecycleStoragePaths(storagePaths);

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset maintenance event deleted',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId,
    eventId: event.id
  });
};

export const deleteAssetDisposalEvent = async (
  input: z.input<typeof deleteLifecycleEventSchema>,
  session: TenantScopedSession
) => {
  const parsed = deleteLifecycleEventSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const event = await prisma.assetDisposal.findFirst({
    where: {
      id: parsed.eventId,
      tenantId: parsed.tenantId,
      assetId: parsed.assetId
    },
    include: {
      images: true
    }
  });

  if (!event) {
    throw new NotFoundError('Disposal record', parsed.eventId);
  }

  const storagePaths = event.images.map((image) => image.storagePath);

  await prisma.$transaction(async (tx) => {
    await tx.assetDisposalImage.deleteMany({
      where: {
        tenantId: parsed.tenantId,
        assetDisposalId: event.id
      }
    });
    await tx.assetDisposal.delete({
      where: {
        id: event.id
      }
    });
  });

  await deleteLifecycleStoragePaths(storagePaths);

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset disposal deleted',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId,
    eventId: event.id
  });
};

const buildAssetImportPreview = async (
  rows: AssetImportRow[],
  tenantId: string
): Promise<AssetImportPreview> => {
  const issues: AssetImportIssue[] = [];
  const normalizedRows = (
    await Promise.all(
      rows.map(async (row) => {
        const assetTagRaw = normalizeLegacyCell(row.values['Asset Tag'] ?? row.values.assetTag);
        const assetTag = assetTagRaw ? normalizeCode(assetTagRaw) : null;
        const assetName =
          normalizeLegacyCell(row.values['Asset Description']) ??
          normalizeLegacyCell(row.values['Asset type']) ??
          normalizeLegacyCell(row.values.assetName);
        const itemType =
          normalizeLegacyCell(row.values['Item Type']) ??
          normalizeLegacyCell(row.values.itemType);
        const assetCategory =
          normalizeLegacyCell(row.values['Asset type']) ??
          normalizeLegacyCell(row.values.assetCategory);
        const serialNumber =
          normalizeLegacyCell(row.values['Serial number']) ??
          normalizeLegacyCell(row.values.serialNumber);
        const currentUserDisplayName =
          normalizeLegacyCell(row.values['Current user']) ??
          normalizeLegacyCell(row.values.currentUserDisplayName);
        const previousUserDisplayName =
          normalizeLegacyCell(row.values['Previous user']) ??
          normalizeLegacyCell(row.values.previousUserDisplayName);
        const manufacturer =
          normalizeLegacyCell(row.values.Manufacturer) ??
          normalizeLegacyCell(row.values.manufacturer);
        const model = normalizeLegacyCell(row.values.Model) ?? normalizeLegacyCell(row.values.model);
        const color =
          normalizeLegacyCell(row.values.Colour) ?? normalizeLegacyCell(row.values.color);
        const conditionStatus = normalizeLegacyConditionStatus(
          row.values.is ?? row.values.conditionStatus
        );
        const contents =
          normalizeLegacyCell(row.values.Contents) ??
          normalizeLegacyCell(row.values.contents);
        const specifications =
          normalizeLegacyCell(row.values['Asset Specifications']) ??
          normalizeLegacyCell(row.values.specifications);
        const purchaseOrRentalPrice = parseLegacyPrice(
          row.values['Purchase / Rental price'] ?? row.values.purchaseOrRentalPrice
        );
        const orderNumber =
          normalizeLegacyCell(row.values['Order Number']) ??
          normalizeLegacyCell(row.values.orderNumber);
        const vendorDetails =
          normalizeLegacyCell(row.values['Vendor Details']) ??
          normalizeLegacyCell(row.values.vendorDetails);
        let vendorId: string | null | undefined = undefined;
        try {
          vendorId = await resolveImportedVendorReference(prisma, tenantId, row.values);
        } catch (error) {
          issues.push({
            rowNumber: row.rowNumber,
            field: 'Vendor',
            message: error instanceof Error ? error.message : 'Invalid vendor'
          });
        }
        const remarks =
          normalizeLegacyCell(row.values.Remarks) ?? normalizeLegacyCell(row.values.remarks);
        const description = remarks;
        const procuredOn = parseLooseDateOrNull(
          row.values['Purchase date/ Use Date'] ?? row.values.procuredOn
        );
        const status = normalizeLegacyStatus(row.values.Status ?? row.values.status);

        if (!assetTag) {
          issues.push({
            rowNumber: row.rowNumber,
            field: 'Asset Tag',
            message: 'Asset Tag is required'
          });
        }

        if (!assetName) {
          issues.push({
            rowNumber: row.rowNumber,
            field: 'Asset Description',
            message: 'Asset name/description is required'
          });
        }

        if (!assetCategory) {
          issues.push({
            rowNumber: row.rowNumber,
            field: 'Asset type',
            message: 'Asset type/category is required'
          });
        }

        return {
          rowNumber: row.rowNumber,
          assetTag,
          assetName,
          itemType,
          assetCategory,
          assetCode: assetTag ?? '',
          serialNumber,
          currentUserDisplayName,
          previousUserDisplayName,
          manufacturer,
          model,
          color,
          vendorId,
          conditionStatus,
          contents,
          specifications,
          purchaseOrRentalPrice,
          isRental: false,
          orderNumber,
          vendorDetails,
          remarks,
          description,
          status,
          procuredOn,
          assignableToEmployee: true
        };
      })
    )
  ).filter((row) => row.assetTag || row.assetName || row.assetCategory);

  const fileTagMap = new Map<string, number[]>();
  normalizedRows.forEach((row) => {
    if (!row.assetTag) {
      return;
    }
    const key = row.assetTag.toLowerCase();
    const current = fileTagMap.get(key) ?? [];
    current.push(row.rowNumber);
    fileTagMap.set(key, current);
  });

  fileTagMap.forEach((rowsForTag, assetTagKey) => {
    if (rowsForTag.length > 1) {
      rowsForTag.forEach((rowNumber) =>
        issues.push({
          rowNumber,
          field: 'Asset Tag',
          message: `Duplicate Asset Tag in import file (${assetTagKey})`
        })
      );
    }
  });

  const importTags = normalizedRows
    .map((row) => row.assetTag)
    .filter((value): value is string => Boolean(value));
  const existingAssets = importTags.length
    ? await prisma.asset.findMany({
        where: {
          tenantId,
          assetTag: {
            in: importTags
          }
        },
        select: {
          id: true,
          assetTag: true
        }
      })
    : [];
  const existingByTag = new Map(
    existingAssets.flatMap((asset) => {
      if (!asset.assetTag) {
        return [];
      }

      return [[asset.assetTag.toLowerCase(), asset.id] as const];
    })
  );

  const previewRows: AssetImportPreviewRow[] = normalizedRows.map((row) => {
    const hasIssue = issues.some((issue) => issue.rowNumber === row.rowNumber);
    const action = hasIssue
      ? 'skip'
      : existingByTag.has((row.assetTag ?? '').toLowerCase())
        ? 'update'
        : 'create';

    return {
      rowNumber: row.rowNumber,
      action,
      assetTag: row.assetTag,
      assetName: row.assetName,
      status: row.status,
      itemType: row.itemType,
      assetCategory: row.assetCategory,
      conditionStatus: row.conditionStatus
    };
  });

  return {
    summary: {
      totalRows: rows.length,
      validRows: previewRows.filter((row) => row.action !== 'skip').length,
      createRows: previewRows.filter((row) => row.action === 'create').length,
      updateRows: previewRows.filter((row) => row.action === 'update').length,
      skippedRows: previewRows.filter((row) => row.action === 'skip').length,
      errorCount: issues.length
    },
    issues,
    rows: previewRows
  };
};

export const previewAssetImport = async (
  tenantId: string,
  session: TenantScopedSession,
  rows: AssetImportRow[]
) => {
  ensureTenantAdmin(tenantId, session);
  return buildAssetImportPreview(rows, tenantId);
};

export const applyAssetImport = async (
  tenantId: string,
  session: TenantScopedSession,
  rows: AssetImportRow[]
) => {
  ensureTenantAdmin(tenantId, session);
  const preview = await buildAssetImportPreview(rows, tenantId);

  if (preview.issues.length > 0) {
    throw new ValidationError('Resolve import errors before apply');
  }

  const normalizedRows = (
    await Promise.all(
      rows.map(async (row) => {
      const assetTagRaw = normalizeLegacyCell(row.values['Asset Tag'] ?? row.values.assetTag);
      const assetTag = assetTagRaw ? normalizeCode(assetTagRaw) : null;
      if (!assetTag) {
        return null;
      }
      const assetName =
        normalizeLegacyCell(row.values['Asset Description']) ??
        normalizeLegacyCell(row.values['Asset type']);
      const assetCategory =
        normalizeLegacyCell(row.values['Asset type']) ??
        normalizeLegacyCell(row.values['Item Type']);
      if (!assetName || !assetCategory) {
        return null;
      }
      let vendorId: string | null | undefined = undefined;
      try {
        vendorId = await resolveImportedVendorReference(prisma, tenantId, row.values);
      } catch (error) {
        throw error;
      }

      return {
        rowNumber: row.rowNumber,
        assetTag,
        assetName,
        itemType: normalizeLegacyCell(row.values['Item Type']),
        assetCategory,
        assetCode: assetTag,
        serialNumber: normalizeLegacyCell(row.values['Serial number']),
        currentUserDisplayName: normalizeLegacyCell(row.values['Current user']),
        previousUserDisplayName: normalizeLegacyCell(row.values['Previous user']),
        manufacturer: normalizeLegacyCell(row.values.Manufacturer),
        model: normalizeLegacyCell(row.values.Model),
        color: normalizeLegacyCell(row.values.Colour),
        vendorId,
        conditionStatus: normalizeLegacyConditionStatus(row.values.is),
        contents: normalizeLegacyCell(row.values.Contents),
        specifications: normalizeLegacyCell(row.values['Asset Specifications']),
        purchaseOrRentalPrice: parseLegacyPrice(row.values['Purchase / Rental price']),
        isRental: false,
        orderNumber: normalizeLegacyCell(row.values['Order Number']),
        vendorDetails: normalizeLegacyCell(row.values['Vendor Details']),
        remarks: normalizeLegacyCell(row.values.Remarks),
        description: normalizeLegacyCell(row.values.Remarks),
        status: normalizeAssetStatus(normalizeLegacyStatus(row.values.Status)),
        procuredOn: parseLooseDateOrNull(row.values['Purchase date/ Use Date']),
        assignableToEmployee: true
      };
    })
  )
  ).filter((row): row is NonNullable<typeof row> => Boolean(row));

  for (const row of normalizedRows) {
    await prisma.asset.upsert({
      where: {
        tenantId_assetTag: {
          tenantId,
          assetTag: row.assetTag
        }
      },
      create: {
        tenantId,
        assetTag: row.assetTag,
        assetName: row.assetName,
        itemType: row.itemType,
        assetCategory: row.assetCategory,
        assetCode: row.assetCode,
        serialNumber: row.serialNumber,
        currentUserDisplayName: row.currentUserDisplayName,
        previousUserDisplayName: row.previousUserDisplayName,
        manufacturer: row.manufacturer,
        model: row.model,
        color: row.color,
        vendorId: row.vendorId,
        conditionStatus: row.conditionStatus,
        contents: row.contents,
        specifications: row.specifications,
        purchaseOrRentalPrice: row.purchaseOrRentalPrice,
        isRental: row.isRental,
        orderNumber: row.orderNumber,
        vendorDetails: row.vendorDetails,
        remarks: row.remarks,
        description: row.description,
        status: row.status,
        procuredOn: parseDateOrNull(row.procuredOn),
        assignableToEmployee: row.assignableToEmployee
      },
      update: {
        assetName: row.assetName,
        itemType: row.itemType,
        assetCategory: row.assetCategory,
        assetCode: row.assetCode,
        serialNumber: row.serialNumber,
        currentUserDisplayName: row.currentUserDisplayName,
        previousUserDisplayName: row.previousUserDisplayName,
        manufacturer: row.manufacturer,
        model: row.model,
        color: row.color,
        vendorId: row.vendorId,
        conditionStatus: row.conditionStatus,
        contents: row.contents,
        specifications: row.specifications,
        purchaseOrRentalPrice: row.purchaseOrRentalPrice,
        isRental: row.isRental,
        orderNumber: row.orderNumber,
        vendorDetails: row.vendorDetails,
        remarks: row.remarks,
        description: row.description,
        status: row.status,
        procuredOn: parseDateOrNull(row.procuredOn),
        assignableToEmployee: row.assignableToEmployee,
        archivedAt: null
      }
    });
  }

  return {
    appliedRows: normalizedRows.length,
    createdOrUpdatedRows: normalizedRows.length,
    preview
  };
};

export const allocateAssetToEmployee = async (
  input: z.input<typeof allocateAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = allocateAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  if (parsed.idempotencyKey) {
    const priorEvent = await prisma.employeeAssetEvent.findFirst({
      where: {
        tenantId: parsed.tenantId,
        idempotencyKey: parsed.idempotencyKey
      },
      select: { allocationId: true }
    });

    if (priorEvent?.allocationId) {
      const priorAllocation = await prisma.employeeAssetAllocation.findFirst({
        where: { id: priorEvent.allocationId, tenantId: parsed.tenantId },
        include: employeeAssetAllocationInclude
      });
      if (priorAllocation) {
        return formatAllocation(priorAllocation);
      }
    }
  }

  const allocationResult = await prisma.$transaction(async (tx) => {
    const asset = await tx.asset.findFirst({
      where: {
        id: parsed.assetId,
        tenantId: parsed.tenantId,
        archivedAt: null
      }
    });

    if (!asset) {
      throw new NotFoundError('Asset', parsed.assetId);
    }

    if (!asset.assignableToEmployee) {
      throw new ConflictError('This asset is marked as non-assignable');
    }

    if (!canAllocateAssetStatus(asset.status)) {
      throw new ConflictError('Only inventory-ready assets can be allocated');
    }

    const activeAllocation = await tx.employeeAssetAllocation.findFirst({
      where: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        status: 'active'
      },
      select: { id: true }
    });

    if (activeAllocation) {
      throw new ConflictError('Asset is already allocated');
    }

    const activeSpaceAllocation = await tx.assetSpaceAllocation.findFirst({
      where: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        status: 'active'
      },
      select: { id: true }
    });

    if (activeSpaceAllocation) {
      throw new ConflictError('Asset is currently allocated to a common space');
    }

    const created = await tx.employeeAssetAllocation.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        employeeId: parsed.employeeId,
        allocatedByMembershipId: session.membershipId,
        allocationDate: parseDateOrNull(parsed.allocationDate) ?? new Date(),
        expectedReturnDate: parseDateOrNull(parsed.expectedReturnDate),
        notes: normalizeValue(parsed.notes),
        status: 'active'
      },
      include: employeeAssetAllocationInclude
    });

    await tx.asset.update({
      where: { id: asset.id },
      data: {
        status: 'allocated',
        currentUserDisplayName: null
      }
    });

    await createEmployeeAssetEventWithImages(tx, {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      employeeId: parsed.employeeId,
      allocationId: created.id,
      eventType: 'allocated',
      actorMembershipId: session.membershipId,
      idempotencyKey: parsed.idempotencyKey,
      images: parsed.evidence
    });

    return {
      allocation: created,
      asset: {
        id: asset.id,
        assetName: asset.assetName,
        assetCode: asset.assetCode
      }
    };
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset allocated to employee',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId,
    employeeId: parsed.employeeId
  });

  await writeAuditEvent(prisma, {
    tenantId: parsed.tenantId,
    module: 'asset-management',
    action: 'asset_allocated_to_employee',
    entityType: 'employee_asset_allocation',
    entityId: allocationResult.allocation.id,
    summary: 'Asset allocated to employee',
    actor: {
      userId: session.userId,
      membershipId: session.membershipId,
      role: session.role
    },
    metadata: {
      assetId: parsed.assetId,
      employeeId: parsed.employeeId
    }
  });

  await notifyEmployeeAssetLifecycle({
    tenantId: parsed.tenantId,
    employeeId: parsed.employeeId,
    actorMembershipId: session.membershipId,
    eventType: 'allocated',
    asset: allocationResult.asset,
    actionUrl: '/ess/profile?tab=assets',
    metadata: {
      allocationId: allocationResult.allocation.id
    }
  }).catch((error: unknown) => {
    logger.warn({
      service: 'asset-management',
      message: 'Asset allocation notification failed',
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  });

  return formatAllocation(allocationResult.allocation);
};

export const replaceEmployeeAsset = async (
  input: z.input<typeof replaceAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = replaceAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  if (parsed.idempotencyKey) {
    const priorEvent = await prisma.employeeAssetEvent.findFirst({
      where: {
        tenantId: parsed.tenantId,
        idempotencyKey: parsed.idempotencyKey
      },
      select: { allocationId: true }
    });

    if (priorEvent?.allocationId) {
      const priorAllocation = await prisma.employeeAssetAllocation.findFirst({
        where: { id: priorEvent.allocationId, tenantId: parsed.tenantId },
        include: employeeAssetAllocationInclude
      });
      if (priorAllocation) {
        return formatAllocation(priorAllocation);
      }
    }
  }

  const allocationResult = await prisma.$transaction(async (tx) => {
    const currentAllocation = await tx.employeeAssetAllocation.findFirst({
      where: {
        id: parsed.allocationId,
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        status: 'active'
      },
      include: {
        asset: true
      }
    });

    if (!currentAllocation) {
      throw new NotFoundError('Employee asset allocation', parsed.allocationId);
    }

    if (currentAllocation.assetId === parsed.replacementAssetId) {
      throw new ValidationError('Replacement asset must be different from current asset');
    }

    const replacementAsset = await tx.asset.findFirst({
      where: {
        id: parsed.replacementAssetId,
        tenantId: parsed.tenantId,
        archivedAt: null
      }
    });

    if (!replacementAsset) {
      throw new NotFoundError('Asset', parsed.replacementAssetId);
    }

    if (!replacementAsset.assignableToEmployee) {
      throw new ConflictError('Replacement asset is marked as non-assignable');
    }

    if (!canAllocateAssetStatus(replacementAsset.status)) {
      throw new ConflictError('Replacement asset is not available');
    }

    const replacementSpaceAllocation = await tx.assetSpaceAllocation.findFirst({
      where: {
        tenantId: parsed.tenantId,
        assetId: replacementAsset.id,
        status: 'active'
      },
      select: { id: true }
    });

    if (replacementSpaceAllocation) {
      throw new ConflictError('Replacement asset is currently allocated to a common space');
    }

    await tx.employeeAssetAllocation.update({
      where: { id: currentAllocation.id },
      data: {
        status: 'replaced',
        actualReturnDate: parseDateOrNull(parsed.allocationDate) ?? new Date()
      }
    });

    await tx.asset.update({
      where: { id: currentAllocation.assetId },
      data: { status: parsed.previousAssetNextStatus }
    });

    const created = await tx.employeeAssetAllocation.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: replacementAsset.id,
        employeeId: parsed.employeeId,
        allocatedByMembershipId: session.membershipId,
        allocationDate: parseDateOrNull(parsed.allocationDate) ?? new Date(),
        expectedReturnDate: parseDateOrNull(parsed.expectedReturnDate),
        notes: normalizeValue(parsed.notes),
        status: 'active',
        replacementOfAllocationId: currentAllocation.id
      },
      include: employeeAssetAllocationInclude
    });

    await tx.asset.update({
      where: { id: replacementAsset.id },
      data: {
        status: 'allocated',
        currentUserDisplayName: null
      }
    });

    await createEmployeeAssetEventWithImages(tx, {
      tenantId: parsed.tenantId,
      assetId: currentAllocation.assetId,
      employeeId: parsed.employeeId,
      allocationId: currentAllocation.id,
      eventType: 'replaced',
      actorMembershipId: session.membershipId,
      payloadJson: {
        replacementAssetId: replacementAsset.id,
        replacementOfAllocationId: currentAllocation.id
      },
      images: parsed.returnEvidence
    });

    await createEmployeeAssetEventWithImages(tx, {
      tenantId: parsed.tenantId,
      assetId: replacementAsset.id,
      employeeId: parsed.employeeId,
      allocationId: created.id,
      eventType: 'allocated',
      actorMembershipId: session.membershipId,
      idempotencyKey: parsed.idempotencyKey,
      payloadJson: {
        replacementOfAllocationId: currentAllocation.id
      },
      images: parsed.handoverEvidence
    });

    return {
      allocation: created,
      asset: {
        id: currentAllocation.asset.id,
        assetName: currentAllocation.asset.assetName,
        assetCode: currentAllocation.asset.assetCode
      },
      replacementAsset: {
        id: replacementAsset.id,
        assetName: replacementAsset.assetName,
        assetCode: replacementAsset.assetCode
      }
    };
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Employee asset replaced',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    employeeId: parsed.employeeId,
    allocationId: parsed.allocationId,
    replacementAssetId: parsed.replacementAssetId
  });

  await writeAuditEvent(prisma, {
    tenantId: parsed.tenantId,
    module: 'asset-management',
    action: 'employee_asset_replaced',
    entityType: 'employee_asset_allocation',
    entityId: allocationResult.allocation.id,
    summary: 'Employee asset replaced',
    actor: {
      userId: session.userId,
      membershipId: session.membershipId,
      role: session.role
    },
    metadata: {
      employeeId: parsed.employeeId,
      allocationId: parsed.allocationId,
      replacementAssetId: parsed.replacementAssetId
    }
  });

  await notifyEmployeeAssetLifecycle({
    tenantId: parsed.tenantId,
    employeeId: parsed.employeeId,
    actorMembershipId: session.membershipId,
    eventType: 'replaced',
    asset: allocationResult.asset,
    replacementAsset: allocationResult.replacementAsset,
    actionUrl: '/ess/profile?tab=assets',
    metadata: {
      allocationId: parsed.allocationId,
      replacementAssetId: parsed.replacementAssetId
    }
  }).catch((error: unknown) => {
    logger.warn({
      service: 'asset-management',
      message: 'Asset replacement notification failed',
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  });

  return formatAllocation(allocationResult.allocation);
};

export const deallocateEmployeeAsset = async (
  input: z.input<typeof deallocateAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = deallocateAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  if (parsed.idempotencyKey) {
    const priorEvent = await prisma.employeeAssetEvent.findFirst({
      where: {
        tenantId: parsed.tenantId,
        idempotencyKey: parsed.idempotencyKey
      },
      select: { allocationId: true }
    });

    if (priorEvent?.allocationId) {
      const priorAllocation = await prisma.employeeAssetAllocation.findFirst({
        where: { id: priorEvent.allocationId, tenantId: parsed.tenantId },
        include: employeeAssetAllocationInclude
      });
      if (priorAllocation) {
        return formatAllocation(priorAllocation);
      }
    }
  }

  const allocationResult = await prisma.$transaction(async (tx) => {
    const currentAllocation = await tx.employeeAssetAllocation.findFirst({
      where: {
        id: parsed.allocationId,
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        status: 'active'
      },
      include: {
        asset: true
      }
    });

    if (!currentAllocation) {
      throw new NotFoundError('Employee asset allocation', parsed.allocationId);
    }

    const updated = await tx.employeeAssetAllocation.update({
      where: { id: currentAllocation.id },
      data: {
        status: 'returned',
        actualReturnDate: parseDateOrNull(parsed.returnDate) ?? new Date(),
        notes: normalizeValue(parsed.notes) ?? currentAllocation.notes
      },
      include: employeeAssetAllocationInclude
    });

    await tx.asset.update({
      where: { id: currentAllocation.assetId },
      data: { status: parsed.nextAssetStatus }
    });

    await createEmployeeAssetEventWithImages(tx, {
      tenantId: parsed.tenantId,
      assetId: currentAllocation.assetId,
      employeeId: parsed.employeeId,
      allocationId: currentAllocation.id,
      eventType: 'returned',
      actorMembershipId: session.membershipId,
      idempotencyKey: parsed.idempotencyKey,
      payloadJson: {
        nextAssetStatus: parsed.nextAssetStatus
      },
      images: parsed.evidence
    });

    return {
      allocation: updated,
      asset: {
        id: currentAllocation.asset.id,
        assetName: currentAllocation.asset.assetName,
        assetCode: currentAllocation.asset.assetCode
      }
    };
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Employee asset deallocated',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    employeeId: parsed.employeeId,
    allocationId: parsed.allocationId
  });

  await writeAuditEvent(prisma, {
    tenantId: parsed.tenantId,
    module: 'asset-management',
    action: 'employee_asset_deallocated',
    entityType: 'employee_asset_allocation',
    entityId: allocationResult.allocation.id,
    summary: 'Employee asset deallocated',
    actor: {
      userId: session.userId,
      membershipId: session.membershipId,
      role: session.role
    },
    metadata: {
      employeeId: parsed.employeeId,
      allocationId: parsed.allocationId,
      nextAssetStatus: parsed.nextAssetStatus
    }
  });

  await notifyEmployeeAssetLifecycle({
    tenantId: parsed.tenantId,
    employeeId: parsed.employeeId,
    actorMembershipId: session.membershipId,
    eventType: 'returned',
    asset: allocationResult.asset,
    actionUrl: '/ess/profile?tab=assets',
    metadata: {
      allocationId: parsed.allocationId,
      nextAssetStatus: parsed.nextAssetStatus
    }
  }).catch((error: unknown) => {
    logger.warn({
      service: 'asset-management',
      message: 'Asset return notification failed',
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  });

  return formatAllocation(allocationResult.allocation);
};

const resolveEmployeeAssetAcknowledgementRequest = async (
  input: {
    tenantId: string;
    employeeId: string;
    allocationId: string;
    acknowledgementContext: z.infer<typeof acknowledgeEmployeeAssetSchema>['acknowledgementContext'];
  },
  session: TenantScopedSession
) => {
  const employee = await getEssEmployee(session);

  if (session.tenantId !== input.tenantId) {
    throw new NotFoundError('Tenant');
  }

  if (employee.id !== input.employeeId) {
    throw new ForbiddenError('Employees can only acknowledge their own asset allocations');
  }

  const currentAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      id: input.allocationId,
      tenantId: input.tenantId,
      employeeId: input.employeeId
    },
    include: employeeAssetAllocationInclude
  });

  if (!currentAllocation) {
    throw new NotFoundError('Employee asset allocation', input.allocationId);
  }

  const acknowledgementSummary = deriveAllocationAcknowledgementSummary(currentAllocation);
  const targetAcknowledgement =
    input.acknowledgementContext === 'receipt'
      ? acknowledgementSummary.receipt
      : input.acknowledgementContext === 'return'
        ? acknowledgementSummary.return
        : input.acknowledgementContext === 'replacement'
          ? acknowledgementSummary.replacement
          : input.acknowledgementContext === 'issue_logged'
            ? acknowledgementSummary.issueLogged
            : acknowledgementSummary.issueResolved;

  if (!targetAcknowledgement.required) {
    throw new ValidationError('No acknowledgement is available for this context');
  }

  if (targetAcknowledgement.acknowledged) {
    throw new ConflictError('This acknowledgement has already been recorded');
  }

  return {
    employee,
    currentAllocation,
    targetAcknowledgement
  };
};

export const validateEmployeeAssetAcknowledgementRequest = async (
  input: {
    tenantId: string;
    employeeId: string;
    allocationId: string;
    acknowledgementContext: z.infer<typeof acknowledgeEmployeeAssetSchema>['acknowledgementContext'];
  },
  session: TenantScopedSession
) => {
  await resolveEmployeeAssetAcknowledgementRequest(input, session);
};

export const acknowledgeEmployeeAssetReceipt = async (
  input: z.input<typeof acknowledgeEmployeeAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = acknowledgeEmployeeAssetSchema.parse(input);
  const resolved = await resolveEmployeeAssetAcknowledgementRequest(
    {
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      allocationId: parsed.allocationId,
      acknowledgementContext: parsed.acknowledgementContext
    },
    session
  );
  const employee = resolved.employee;
  const targetMaintenanceEventId = resolved.targetAcknowledgement.maintenanceEventId;

  const allocation = await prisma.$transaction(async (tx) => {
    const currentAllocation = await tx.employeeAssetAllocation.findFirst({
      where: {
        id: parsed.allocationId,
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId
      },
      include: employeeAssetAllocationInclude
    });

    if (!currentAllocation) {
      throw new NotFoundError('Employee asset allocation', parsed.allocationId);
    }

    const latestAcknowledgement = getLatestAcknowledgementEventForContext(
      currentAllocation.events,
      parsed.acknowledgementContext,
      targetMaintenanceEventId
    );
    if (latestAcknowledgement) {
      throw new ConflictError('This acknowledgement has already been recorded');
    }

    await createEmployeeAssetEventWithImages(tx, {
      tenantId: parsed.tenantId,
      assetId: currentAllocation.assetId,
      employeeId: employee.id,
      allocationId: currentAllocation.id,
      eventType: 'acknowledged',
      actorMembershipId: session.membershipId,
      payloadJson: {
        notes: normalizeValue(parsed.notes),
        acknowledgementContext: parsed.acknowledgementContext,
        ...((parsed.acknowledgementContext === 'issue_logged' ||
          parsed.acknowledgementContext === 'issue_resolved') && targetMaintenanceEventId
          ? {
              maintenanceEventId: targetMaintenanceEventId,
              maintenanceEventType: resolved.targetAcknowledgement.maintenanceEvent?.eventType
            }
          : {})
      },
      images: parsed.evidence
    });

    const updatedAllocation = await tx.employeeAssetAllocation.findUnique({
      where: { id: currentAllocation.id },
      include: employeeAssetAllocationInclude
    });

    if (!updatedAllocation) {
      throw new NotFoundError('Employee asset allocation', parsed.allocationId);
    }

    return updatedAllocation;
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Employee asset acknowledgement recorded',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    employeeId: employee.id,
    allocationId: parsed.allocationId
  });

  return formatAllocation(allocation);
};

export const allocateAssetToSpace = async (
  input: z.input<typeof allocateAssetToSpaceSchema>,
  session: TenantScopedSession
) => {
  const parsed = allocateAssetToSpaceSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  const space = await ensureAssetSpaceInTenant(parsed.assetSpaceId, parsed.tenantId);

  const allocation = await prisma.$transaction(async (tx) => {
    const asset = await tx.asset.findFirst({
      where: {
        id: parsed.assetId,
        tenantId: parsed.tenantId,
        archivedAt: null
      }
    });

    if (!asset) {
      throw new NotFoundError('Asset', parsed.assetId);
    }

    if (!canAllocateAssetStatus(asset.status)) {
      throw new ConflictError('Only inventory-ready assets can be allocated');
    }

    const [activeEmployeeAllocation, activeSpaceAllocation] = await Promise.all([
      tx.employeeAssetAllocation.findFirst({
        where: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          status: 'active'
        },
        select: { id: true }
      }),
      tx.assetSpaceAllocation.findFirst({
        where: {
          tenantId: parsed.tenantId,
          assetId: asset.id,
          status: 'active'
        },
        select: { id: true }
      })
    ]);

    if (activeEmployeeAllocation || activeSpaceAllocation) {
      throw new ConflictError('Asset is already allocated');
    }

    const created = await tx.assetSpaceAllocation.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        assetSpaceId: space.id,
        allocatedByMembershipId: session.membershipId,
        allocationDate: parseDateOrNull(parsed.allocationDate) ?? new Date(),
        notes: normalizeValue(parsed.notes),
        status: 'active'
      },
      include: {
        assetSpace: {
          select: {
            id: true,
            name: true,
            code: true
          }
        }
      }
    });

    await tx.asset.update({
      where: { id: asset.id },
      data: {
        status: 'allocated',
        currentUserDisplayName: null
      }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        eventType: 'space_allocated',
        actorMembershipId: session.membershipId,
        payloadJson: {
          assetSpaceId: space.id,
          assetSpaceName: space.name,
          allocationId: created.id
        }
      }
    });

    return created;
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset allocated to common space',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId,
    assetSpaceId: parsed.assetSpaceId
  });

  return {
    id: allocation.id,
    tenantId: parsed.tenantId,
    assetId: parsed.assetId,
    assetSpaceId: allocation.assetSpaceId,
    allocationDate: allocation.allocationDate.toISOString(),
    status: allocation.status,
    notes: allocation.notes,
    assetSpace: allocation.assetSpace
  };
};

export const releaseAssetFromSpace = async (
  input: z.input<typeof releaseAssetFromSpaceSchema>,
  session: TenantScopedSession
) => {
  const parsed = releaseAssetFromSpaceSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const allocation = await prisma.$transaction(async (tx) => {
    const activeAllocation = await tx.assetSpaceAllocation.findFirst({
      where: {
        tenantId: parsed.tenantId,
        assetId: parsed.assetId,
        status: 'active'
      },
      include: {
        assetSpace: {
          select: {
            id: true,
            name: true,
            code: true
          }
        }
      }
    });

    if (!activeAllocation) {
      throw new NotFoundError('Asset space allocation');
    }

    const released = await tx.assetSpaceAllocation.update({
      where: { id: activeAllocation.id },
      data: {
        status: 'released',
        releasedAt: parseDateOrNull(parsed.releaseDate) ?? new Date(),
        notes: normalizeValue(parsed.notes) ?? activeAllocation.notes
      },
      include: {
        assetSpace: {
          select: {
            id: true,
            name: true,
            code: true
          }
        }
      }
    });

    await tx.asset.update({
      where: { id: parsed.assetId },
      data: {
        status: parsed.nextAssetStatus
      }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: parsed.assetId,
        eventType: 'space_released',
        actorMembershipId: session.membershipId,
        payloadJson: {
          assetSpaceId: activeAllocation.assetSpaceId,
          assetSpaceName: activeAllocation.assetSpace.name,
          allocationId: activeAllocation.id,
          nextAssetStatus: parsed.nextAssetStatus
        }
      }
    });

    return released;
  });

  logger.info({
    service: 'asset-management',
    auditEvent: true,
    message: 'Asset released from common space',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    assetId: parsed.assetId
  });

  return {
    id: allocation.id,
    tenantId: parsed.tenantId,
    assetId: parsed.assetId,
    assetSpaceId: allocation.assetSpaceId,
    allocationDate: allocation.allocationDate.toISOString(),
    releasedAt: allocation.releasedAt?.toISOString() ?? null,
    status: allocation.status,
    notes: allocation.notes,
    assetSpace: allocation.assetSpace
  };
};

export const listEmployeeAssets = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId,
      employeeId,
      status: 'active'
    },
    include: employeeAssetAllocationInclude,
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const listEmployeeAssetHistory = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession,
  filter?: {
    status?: z.infer<typeof allocationStatusSchema>;
    dateFrom?: string;
    dateTo?: string;
  }
) => {
  ensureTenantAdmin(tenantId, session);

  const dateFrom = filter?.dateFrom ? parseDateOrNull(filter.dateFrom) : null;
  const dateTo = filter?.dateTo ? parseDateOrNull(filter.dateTo) : null;

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId,
      employeeId,
      ...(filter?.status ? { status: filter.status } : {}),
      ...(dateFrom || dateTo
        ? {
            allocationDate: {
              ...(dateFrom ? { gte: dateFrom } : {}),
              ...(dateTo ? { lte: dateTo } : {})
            }
          }
        : {})
    },
    include: employeeAssetAllocationInclude,
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const listAssetAllocationHistory = async (
  assetId: string,
  tenantId: string,
  session: TenantScopedSession,
  filter?: {
    status?: z.infer<typeof allocationStatusSchema>;
    dateFrom?: string;
    dateTo?: string;
  }
) => {
  ensureTenantAdmin(tenantId, session);

  const dateFrom = filter?.dateFrom ? parseDateOrNull(filter.dateFrom) : null;
  const dateTo = filter?.dateTo ? parseDateOrNull(filter.dateTo) : null;

  const asset = await prisma.asset.findFirst({
    where: {
      id: assetId,
      tenantId
    },
    select: { id: true }
  });

  if (!asset) {
    throw new NotFoundError('Asset', assetId);
  }

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId,
      assetId,
      ...(filter?.status ? { status: filter.status } : {}),
      ...(dateFrom || dateTo
        ? {
            allocationDate: {
              ...(dateFrom ? { gte: dateFrom } : {}),
              ...(dateTo ? { lte: dateTo } : {})
            }
          }
        : {})
    },
    include: employeeAssetAllocationInclude,
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const listEssMyAssets = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: employee.id,
      status: 'active'
    },
    include: employeeAssetAllocationInclude,
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const listEssMyAssetHistory = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: employee.id
    },
    include: employeeAssetAllocationInclude,
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const getEssMyAssetWorkspace = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: employee.id
    },
    include: employeeAssetAllocationInclude,
    orderBy: [{ allocationDate: 'desc' }]
  });

  const historyAllocations = allocations.map(formatAllocation);

  return {
    activeAllocations: historyAllocations.filter((allocation) => allocation.status === 'active'),
    historyAllocations
  };
};

export const assetManagementUtils = {
  assetStatusSchema,
  assetConditionStatusSchema,
  assetBillingCycleSchema,
  assetMaintenanceEventTypeSchema,
  assetSpaceAllocationStatusSchema,
  allocateAssetSchema,
  allocateAssetToSpaceSchema,
  releaseAssetFromSpaceSchema,
  createAssetSpaceSchema,
  changeAssetStatusSchema,
  createMaintenanceEventSchema,
  createAssetDisposalSchema,
  allocationStatusSchema
};
