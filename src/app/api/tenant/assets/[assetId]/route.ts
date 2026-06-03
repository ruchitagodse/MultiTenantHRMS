import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  archiveAsset,
  assetManagementUtils,
  getAssetById,
  updateAsset
} from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const parseStatus = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }
  const parsed = assetManagementUtils.assetStatusSchema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError('Invalid asset status');
  }
  return parsed.data;
};

const parseConditionStatus = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }
  const parsed = assetManagementUtils.assetConditionStatusSchema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError('Invalid condition status');
  }
  return parsed.data;
};

const parseNullableNumber = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = Number(trimmed.replace(/[, ]/g, ''));
  if (!Number.isFinite(parsed)) {
    throw new ValidationError('Invalid numeric value');
  }
  return parsed;
};

const parseBooleanLike = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  return undefined;
};

const getImageFiles = (formData: FormData) =>
  [...formData.entries()]
    .filter(([key, value]) => (key === 'images' || key === 'images[]') && value instanceof File)
    .map(([, value]) => value as File);

type RouteParams = {
  params: Promise<{
    assetId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const asset = await getAssetById(assetId, tenant.tenantId, session);
    return NextResponse.json({ asset });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const formData = await request.formData();
    const imageFiles = getImageFiles(formData);

    if (imageFiles.length > 10) {
      throw new ValidationError('Asset supports a maximum of 10 images');
    }

    const bucket = getFirebaseAdminStorage().bucket();
    const uploadedImages: Array<{
      fileName: string;
      fileUrl: string;
      storagePath: string;
      mimeType: string | null;
      fileSizeBytes: number;
    }> = [];

    for (let index = 0; index < imageFiles.length; index += 1) {
      const fileEntry = imageFiles[index];
      if (fileEntry.size <= 0) {
        throw new ValidationError('Uploaded image is empty');
      }

      if (fileEntry.size > MAX_IMAGE_SIZE_BYTES) {
        throw new ValidationError('Image size exceeds 10 MB limit');
      }

      if (!ALLOWED_IMAGE_TYPES.has(fileEntry.type)) {
        throw new ValidationError('Only JPG, PNG, and WEBP images are allowed');
      }

      const imageIndex = String(index + 1);
      const originalName = fileEntry.name || `asset-image-${imageIndex}`;
      const safeName = sanitizeFileName(originalName) || `asset-image-${imageIndex}`;
      const storagePath = `tenants/${tenant.tenantId}/assets/${assetId}/${String(Date.now())}-${imageIndex}-${safeName}`;
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      const storageFile = bucket.file(storagePath);

      await storageFile.save(buffer, {
        resumable: false,
        metadata: {
          contentType: fileEntry.type || 'application/octet-stream'
        }
      });

      const [fileUrl] = await storageFile.getSignedUrl({
        action: 'read',
        expires: '03-01-2500'
      });

      uploadedImages.push({
        fileName: originalName,
        fileUrl,
        storagePath,
        mimeType: fileEntry.type || null,
        fileSizeBytes: fileEntry.size
      });
    }

    const removeImageIdsRaw = formData.get('removeImageIds');
    const imageOrderRaw = formData.get('imageOrder');
    const status = parseStatus(formData.get('status'));
    const procuredOn = formData.get('procuredOn');

    const removeImageIds =
      typeof removeImageIdsRaw === 'string' && removeImageIdsRaw.trim().length > 0
        ? (JSON.parse(removeImageIdsRaw) as string[])
        : undefined;
    const imageOrder =
      typeof imageOrderRaw === 'string' && imageOrderRaw.trim().length > 0
        ? (JSON.parse(imageOrderRaw) as string[])
        : undefined;

    const assetName = formData.get('assetName');
    const assetTag = formData.get('assetTag');
    const itemType = formData.get('itemType');
    const assetCategory = formData.get('assetCategory');
    const assetCode = formData.get('assetCode');
    const serialNumber = formData.get('serialNumber');
    const ownerName = formData.get('ownerName');
    const currentUserDisplayName = formData.get('currentUserDisplayName');
    const previousUserDisplayName = formData.get('previousUserDisplayName');
    const manufacturer = formData.get('manufacturer');
    const model = formData.get('model');
    const color = formData.get('color');
    const conditionStatus = parseConditionStatus(formData.get('conditionStatus'));
    const contents = formData.get('contents');
    const specifications = formData.get('specifications');
    const purchaseOrRentalPrice = parseNullableNumber(formData.get('purchaseOrRentalPrice'));
    const isRental = parseBooleanLike(formData.get('isRental'));
    const orderNumber = formData.get('orderNumber');
    const vendorDetails = formData.get('vendorDetails');
    const remarks = formData.get('remarks');
    const assignableToEmployee = parseBooleanLike(formData.get('assignableToEmployee'));
    const description = formData.get('description');

    const asset = await updateAsset(
      {
        tenantId: tenant.tenantId,
        assetId,
        assetName: typeof assetName === 'string' ? assetName : undefined,
        assetTag: typeof assetTag === 'string' ? assetTag : undefined,
        itemType: typeof itemType === 'string' ? itemType : undefined,
        assetCategory: typeof assetCategory === 'string' ? assetCategory : undefined,
        assetCode: typeof assetCode === 'string' ? assetCode : undefined,
        serialNumber: typeof serialNumber === 'string' ? serialNumber : undefined,
        ownerName: typeof ownerName === 'string' ? ownerName : undefined,
        currentUserDisplayName:
          typeof currentUserDisplayName === 'string' ? currentUserDisplayName : undefined,
        previousUserDisplayName:
          typeof previousUserDisplayName === 'string' ? previousUserDisplayName : undefined,
        manufacturer: typeof manufacturer === 'string' ? manufacturer : undefined,
        model: typeof model === 'string' ? model : undefined,
        color: typeof color === 'string' ? color : undefined,
        conditionStatus,
        contents: typeof contents === 'string' ? contents : undefined,
        specifications: typeof specifications === 'string' ? specifications : undefined,
        purchaseOrRentalPrice,
        isRental,
        orderNumber: typeof orderNumber === 'string' ? orderNumber : undefined,
        vendorDetails: typeof vendorDetails === 'string' ? vendorDetails : undefined,
        remarks: typeof remarks === 'string' ? remarks : undefined,
        assignableToEmployee,
        description: typeof description === 'string' ? description : undefined,
        status,
        procuredOn:
          typeof procuredOn === 'string'
            ? procuredOn
              ? new Date(procuredOn).toISOString()
              : null
            : undefined,
        removeImageIds,
        imageOrder,
        images: uploadedImages
      },
      session
    );

    return NextResponse.json({ asset });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const asset = await archiveAsset(assetId, tenant.tenantId, session);
    return NextResponse.json({ asset });
  } catch (error) {
    return toErrorResponse(error);
  }
}
