import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  assetManagementUtils,
  createAsset,
  listAssetsPage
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
    return 'available';
  }

  const parsed = assetManagementUtils.assetStatusSchema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError('Invalid asset status');
  }
  return parsed.data;
};

const getImageFiles = (formData: FormData) =>
  [...formData.entries()]
    .filter(([key, value]) => (key === 'images' || key === 'images[]') && value instanceof File)
    .map(([, value]) => value as File);

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const statusParam = request.nextUrl.searchParams.get('status');
    const searchParam = request.nextUrl.searchParams.get('search');
    const pageParam = Number(request.nextUrl.searchParams.get('page') ?? '1');
    const pageSizeParam = Number(request.nextUrl.searchParams.get('pageSize') ?? '10');
    const sortByParam = request.nextUrl.searchParams.get('sortBy');
    const sortDirectionParam = request.nextUrl.searchParams.get('sortDirection');
    const parsedStatus = assetManagementUtils.assetStatusSchema.safeParse(statusParam);
    const statusFilter =
      statusParam === 'all'
        ? 'all'
        : parsedStatus.success
          ? parsedStatus.data
          : 'all';
    const sortBy =
      sortByParam === 'assetName' || sortByParam === 'status' || sortByParam === 'updatedAt'
        ? sortByParam
        : 'updatedAt';
    const sortDirection = sortDirectionParam === 'asc' || sortDirectionParam === 'desc'
      ? sortDirectionParam
      : 'desc';

    const { assets, pageInfo } = await listAssetsPage(tenant.tenantId, session, {
      status: statusFilter,
      search: searchParam ?? undefined,
      page: Number.isFinite(pageParam) ? pageParam : 1,
      pageSize: Number.isFinite(pageSizeParam) ? pageSizeParam : 10,
      sortBy,
      sortDirection
    });
    return NextResponse.json({ assets, pageInfo });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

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

      const originalName = fileEntry.name || `asset-image-${index + 1}`;
      const safeName = sanitizeFileName(originalName) || `asset-image-${index + 1}`;
      const storagePath = `tenants/${tenant.tenantId}/assets/${Date.now()}-${index}-${safeName}`;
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

    const assetName = formData.get('assetName');
    const assetCategory = formData.get('assetCategory');
    const assetCode = formData.get('assetCode');
    const serialNumber = formData.get('serialNumber');
    const description = formData.get('description');
    const status = parseStatus(formData.get('status'));
    const procuredOn = formData.get('procuredOn');

    if (typeof assetName !== 'string' || assetName.trim().length < 2) {
      throw new ValidationError('Asset name is required');
    }
    if (typeof assetCategory !== 'string' || assetCategory.trim().length < 2) {
      throw new ValidationError('Asset category is required');
    }
    if (typeof assetCode !== 'string' || assetCode.trim().length < 2) {
      throw new ValidationError('Asset code is required');
    }

    const asset = await createAsset(
      {
        tenantId: tenant.tenantId,
        assetName,
        assetCategory,
        assetCode,
        serialNumber: typeof serialNumber === 'string' ? serialNumber : null,
        description: typeof description === 'string' ? description : null,
        status,
        procuredOn: typeof procuredOn === 'string' && procuredOn ? new Date(procuredOn).toISOString() : null,
        images: uploadedImages
      },
      session
    );

    return NextResponse.json({ asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
