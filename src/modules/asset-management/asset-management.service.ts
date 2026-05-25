import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const assetStatusSchema = z.enum([
  'available',
  'allocated',
  'under_maintenance',
  'retired',
  'archived'
]);

const allocationStatusSchema = z.enum(['active', 'returned', 'replaced', 'cancelled']);

const createAssetSchema = z.object({
  tenantId: z.string().min(1),
  assetName: z.string().trim().min(2).max(160),
  assetCategory: z.string().trim().min(2).max(120),
  assetCode: z.string().trim().min(2).max(80),
  serialNumber: z.string().trim().max(120).optional().nullable(),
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
  assetCategory: z.string().trim().min(2).max(120).optional(),
  assetCode: z.string().trim().min(2).max(80).optional(),
  serialNumber: z.string().trim().max(120).optional().nullable(),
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
  notes: z.string().trim().max(400).optional().nullable()
});

const replaceAssetSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  allocationId: z.string().min(1),
  replacementAssetId: z.string().min(1),
  allocationDate: z.string().datetime().optional().nullable(),
  expectedReturnDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  previousAssetNextStatus: z.enum(['available', 'under_maintenance']).default('available')
});

const deallocateAssetSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  allocationId: z.string().min(1),
  returnDate: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  nextAssetStatus: z.enum(['available', 'under_maintenance']).default('available')
});

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeCode = (value: string) => value.trim().toUpperCase();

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

const formatAsset = (asset: {
  id: string;
  tenantId: string;
  assetName: string;
  assetCategory: string;
  assetCode: string;
  serialNumber: string | null;
  description: string | null;
  status: z.infer<typeof assetStatusSchema>;
  procuredOn: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  allocations?: Array<{
    id: string;
    allocationDate: Date;
    employee: {
      id: string;
      displayName: string;
      email: string;
      employeeCode: string | null;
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
}) => ({
  id: asset.id,
  tenantId: asset.tenantId,
  assetName: asset.assetName,
  assetCategory: asset.assetCategory,
  assetCode: asset.assetCode,
  serialNumber: asset.serialNumber,
  description: asset.description,
  status: asset.status,
  procuredOn: asset.procuredOn?.toISOString() ?? null,
  archivedAt: asset.archivedAt?.toISOString() ?? null,
  createdAt: asset.createdAt.toISOString(),
  updatedAt: asset.updatedAt.toISOString(),
  currentAllocation:
    asset.allocations && asset.allocations.length > 0
      ? {
          id: asset.allocations[0].id,
          allocationDate: asset.allocations[0].allocationDate.toISOString(),
          employee: {
            id: asset.allocations[0].employee.id,
            displayName: asset.allocations[0].employee.displayName,
            email: asset.allocations[0].employee.email,
            employeeCode: asset.allocations[0].employee.employeeCode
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
  };
  employee?: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
  };
}) => ({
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
        assetName: allocation.asset.assetName,
        assetCategory: allocation.asset.assetCategory,
        assetCode: allocation.asset.assetCode,
        serialNumber: allocation.asset.serialNumber,
        status: allocation.asset.status,
        images: (allocation.asset.images ?? []).map(formatAssetImage)
      }
    : null,
  employee: allocation.employee
    ? {
        id: allocation.employee.id,
        displayName: allocation.employee.displayName,
        email: allocation.employee.email,
        employeeCode: allocation.employee.employeeCode
      }
    : null
});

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

export const listAssets = async (tenantId: string, session: TenantScopedSession) => {
  ensureTenantAdmin(tenantId, session);

  const assets = await prisma.asset.findMany({
    where: {
      tenantId,
      archivedAt: null
    },
    include: {
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    },
    orderBy: [{ updatedAt: 'desc' }]
  });

  return assets.map(formatAsset);
};

type ListAssetsFilter = {
  status?:
    | 'all'
    | 'available'
    | 'allocated'
    | 'under_maintenance'
    | 'retired'
    | 'archived';
  search?: string;
  sortBy?: 'updatedAt' | 'assetName' | 'status';
  sortDirection?: 'asc' | 'desc';
};

export const listAssetsWithFilter = async (
  tenantId: string,
  session: TenantScopedSession,
  filter: ListAssetsFilter
) => {
  ensureTenantAdmin(tenantId, session);

  const status = filter.status ?? 'all';
  const searchTerm = normalizeValue(filter.search);
  const sortBy = filter.sortBy ?? 'updatedAt';
  const sortDirection = filter.sortDirection ?? 'desc';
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
          ...(searchTerm
            ? {
                OR: [
                  { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                  { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                ]
              }
            : {})
        }
      : status === 'archived'
        ? {
            tenantId,
            archivedAt: { not: null as Date | null },
            ...(searchTerm
              ? {
                  OR: [
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {})
          }
        : {
            tenantId,
            archivedAt: null as Date | null,
            status,
            ...(searchTerm
              ? {
                  OR: [
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {})
          };

  const assets = await prisma.asset.findMany({
    where,
    include: {
      allocations: {
        where: {
          status: 'active'
        },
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

  const pageSize = Math.min(Math.max(filter.pageSize ?? 10, 1), 100);
  const page = Math.max(filter.page ?? 1, 1);
  const skip = (page - 1) * pageSize;

  const status = filter.status ?? 'all';
  const searchTerm = normalizeValue(filter.search);
  const sortBy = filter.sortBy ?? 'updatedAt';
  const sortDirection = filter.sortDirection ?? 'desc';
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
          ...(searchTerm
            ? {
                OR: [
                  { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                  { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                  { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                ]
              }
            : {})
        }
      : status === 'archived'
        ? {
            tenantId,
            archivedAt: { not: null as Date | null },
            ...(searchTerm
              ? {
                  OR: [
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
                  ]
                }
              : {})
          }
        : {
            tenantId,
            archivedAt: null as Date | null,
            status,
            ...(searchTerm
              ? {
                  OR: [
                    { assetName: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCategory: { contains: searchTerm, mode: 'insensitive' as const } },
                    { assetCode: { contains: searchTerm, mode: 'insensitive' as const } },
                    { serialNumber: { contains: searchTerm, mode: 'insensitive' as const } }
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

  const assetCode = normalizeCode(parsed.assetCode);
  const serialNumber = normalizeValue(parsed.serialNumber);
  const status = parsed.status === 'archived' ? 'available' : parsed.status;

  const duplicate = await prisma.asset.findFirst({
    where: {
      tenantId: parsed.tenantId,
      archivedAt: null,
      OR: [
        { assetCode: { equals: assetCode, mode: 'insensitive' } },
        ...(serialNumber
          ? [{ serialNumber: { equals: serialNumber, mode: 'insensitive' as const } }]
          : [])
      ]
    },
    select: { id: true, assetCode: true, serialNumber: true }
  });

  if (duplicate) {
    if (duplicate.assetCode.toLowerCase() === assetCode.toLowerCase()) {
      throw new ConflictError('Asset code already exists for this tenant');
    }
    throw new ConflictError('Asset serial number already exists for this tenant');
  }

  const asset = await prisma.$transaction(async (tx) => {
    const created = await tx.asset.create({
      data: {
        tenantId: parsed.tenantId,
        assetName: parsed.assetName.trim(),
        assetCategory: parsed.assetCategory.trim(),
        assetCode,
        serialNumber,
        description: normalizeValue(parsed.description),
        status,
        procuredOn: parseDateOrNull(parsed.procuredOn)
      }
    });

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
      images: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }
    }
  });

  if (!asset) {
    throw new NotFoundError('Asset', parsed.assetId);
  }

  const nextAssetCode = parsed.assetCode ? normalizeCode(parsed.assetCode) : asset.assetCode;
  const nextSerialNumber =
    parsed.serialNumber === undefined
      ? asset.serialNumber
      : normalizeValue(parsed.serialNumber);
  const nextStatus = parsed.status ?? asset.status;

  if (nextStatus === 'archived') {
    throw new ValidationError('Use archive endpoint to archive an asset');
  }

  const duplicate = await prisma.asset.findFirst({
    where: {
      tenantId: parsed.tenantId,
      archivedAt: null,
      id: { not: asset.id },
      OR: [
        { assetCode: { equals: nextAssetCode, mode: 'insensitive' } },
        ...(nextSerialNumber
          ? [{ serialNumber: { equals: nextSerialNumber, mode: 'insensitive' as const } }]
          : [])
      ]
    }
  });

  if (duplicate) {
    if (duplicate.assetCode.toLowerCase() === nextAssetCode.toLowerCase()) {
      throw new ConflictError('Asset code already exists for this tenant');
    }
    throw new ConflictError('Asset serial number already exists for this tenant');
  }

  const activeAllocation = await prisma.employeeAssetAllocation.findFirst({
    where: {
      tenantId: parsed.tenantId,
      assetId: asset.id,
      status: 'active'
    },
    select: { id: true }
  });

  if (activeAllocation && nextStatus !== 'allocated') {
    throw new ConflictError(
      'Asset with active allocation must remain in allocated status'
    );
  }

  if (!activeAllocation && nextStatus === 'allocated') {
    throw new ValidationError(
      'Use employee allocation flow to move an asset into allocated status'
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
        assetName: parsed.assetName?.trim() ?? asset.assetName,
        assetCategory: parsed.assetCategory?.trim() ?? asset.assetCategory,
        assetCode: nextAssetCode,
        serialNumber: nextSerialNumber,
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

export const allocateAssetToEmployee = async (
  input: z.input<typeof allocateAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = allocateAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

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

    if (asset.status !== 'available') {
      throw new ConflictError('Only available assets can be allocated');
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
      include: {
        asset: {
          include: {
            images: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
        }
      }
    });

    await tx.asset.update({
      where: { id: asset.id },
      data: { status: 'allocated' }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: asset.id,
        employeeId: parsed.employeeId,
        allocationId: created.id,
        eventType: 'allocated',
        actorMembershipId: session.membershipId
      }
    });

    return created;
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

  return formatAllocation(allocation);
};

export const replaceEmployeeAsset = async (
  input: z.input<typeof replaceAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = replaceAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  const allocation = await prisma.$transaction(async (tx) => {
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

    if (replacementAsset.status !== 'available') {
      throw new ConflictError('Replacement asset is not available');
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
      include: {
        asset: {
          include: {
            images: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
        }
      }
    });

    await tx.asset.update({
      where: { id: replacementAsset.id },
      data: { status: 'allocated' }
    });

    await tx.employeeAssetEvent.createMany({
      data: [
        {
          tenantId: parsed.tenantId,
          assetId: currentAllocation.assetId,
          employeeId: parsed.employeeId,
          allocationId: currentAllocation.id,
          eventType: 'replaced',
          actorMembershipId: session.membershipId,
          payloadJson: {
            replacementAssetId: replacementAsset.id
          }
        },
        {
          tenantId: parsed.tenantId,
          assetId: replacementAsset.id,
          employeeId: parsed.employeeId,
          allocationId: created.id,
          eventType: 'allocated',
          actorMembershipId: session.membershipId,
          payloadJson: {
            replacementOfAllocationId: currentAllocation.id
          }
        }
      ]
    });

    return created;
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

  return formatAllocation(allocation);
};

export const deallocateEmployeeAsset = async (
  input: z.input<typeof deallocateAssetSchema>,
  session: TenantScopedSession
) => {
  const parsed = deallocateAssetSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);
  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  const allocation = await prisma.$transaction(async (tx) => {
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
      include: {
        asset: {
          include: {
            images: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
        }
      }
    });

    await tx.asset.update({
      where: { id: currentAllocation.assetId },
      data: { status: parsed.nextAssetStatus }
    });

    await tx.employeeAssetEvent.create({
      data: {
        tenantId: parsed.tenantId,
        assetId: currentAllocation.assetId,
        employeeId: parsed.employeeId,
        allocationId: currentAllocation.id,
        eventType: 'returned',
        actorMembershipId: session.membershipId,
        payloadJson: {
          nextAssetStatus: parsed.nextAssetStatus
        }
      }
    });

    return updated;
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

  return formatAllocation(allocation);
};

export const listEmployeeAssets = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  await ensureEmployeeInTenant(employeeId, tenantId);

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId,
      employeeId,
      status: 'active'
    },
    include: {
      asset: {
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
      }
    },
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const listEmployeeAssetHistory = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  await ensureEmployeeInTenant(employeeId, tenantId);

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId,
      employeeId
    },
    include: {
      asset: {
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
      }
    },
    orderBy: [{ allocationDate: 'desc' }]
  });

  return allocations.map(formatAllocation);
};

export const listAssetAllocationHistory = async (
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

  const allocations = await prisma.employeeAssetAllocation.findMany({
    where: {
      tenantId,
      assetId
    },
    include: {
      asset: {
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
      }
    },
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
    include: {
      asset: {
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
      }
    },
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
    include: {
      asset: {
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
      }
    },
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
    include: {
      asset: {
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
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
      }
    },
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
  allocateAssetSchema,
  allocationStatusSchema
};
