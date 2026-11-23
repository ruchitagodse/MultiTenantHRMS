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

const parseNullableString = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseOptionalNullableString = (formData: FormData, key: string) =>
  formData.has(key) ? parseNullableString(formData.get(key)) : undefined;

const parseNullableNumber = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string') {
    return null;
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

const parseNullableDate = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Invalid date value');
  }
  return parsed.toISOString();
};

const parseBooleanLike = (value: FormDataEntryValue | null, fallback: boolean) => {
  if (typeof value !== 'string') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  return fallback;
};

const parseOptionalBooleanLike = (value: string | null) => {
  if (value === null) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }

  throw new ValidationError('Invalid boolean value');
};

const getImageFiles = (formData: FormData) => {
  const files: File[] = [];

  for (const [key, value] of formData.entries()) {
    if ((key === 'images' || key === 'images[]') && value instanceof File) {
      files.push(value);
    }
  }

  return files;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const statusParam = request.nextUrl.searchParams.get('status');
    const searchParam = request.nextUrl.searchParams.get('search');
    const employeeNameParam = request.nextUrl.searchParams.get('employeeName');
    const pageParam = Number(request.nextUrl.searchParams.get('page') ?? '1');
    const pageSizeParam = Number(request.nextUrl.searchParams.get('pageSize') ?? '10');
    const sortByParam = request.nextUrl.searchParams.get('sortBy');
    const sortDirectionParam = request.nextUrl.searchParams.get('sortDirection');
    const holderParam = request.nextUrl.searchParams.get('holder');
    const assetCategoryIdParam = request.nextUrl.searchParams.get('assetCategoryId');
    const vendorIdParam = request.nextUrl.searchParams.get('vendorId');
    const hasWarrantyParam = request.nextUrl.searchParams.get('hasWarranty');
    const hasRentalParam = request.nextUrl.searchParams.get('hasRental');
    const hasAmcParam = request.nextUrl.searchParams.get('hasAmc');
    const assignableToEmployeeParam = request.nextUrl.searchParams.get('assignableToEmployee');
    const statusFilter =
      statusParam === 'all'
        ? statusParam
        : assetManagementUtils.assetStatusSchema.safeParse(statusParam).success
          ? assetManagementUtils.assetStatusSchema.parse(statusParam)
          : 'all';
    const sortBy =
      sortByParam === 'assetName' || sortByParam === 'status' || sortByParam === 'updatedAt'
        ? sortByParam
        : 'updatedAt';
    const sortDirection = sortDirectionParam === 'asc' || sortDirectionParam === 'desc'
      ? sortDirectionParam
      : 'desc';
    const holder =
      holderParam === 'employee' ||
      holderParam === 'space' ||
      holderParam === 'unallocated' ||
      holderParam === 'all'
        ? holderParam
        : 'all';
    const vendorId =
      typeof vendorIdParam === 'string' && vendorIdParam.trim().length > 0 && vendorIdParam !== 'all'
        ? vendorIdParam.trim()
        : undefined;
    const assetCategoryId =
      typeof assetCategoryIdParam === 'string' &&
      assetCategoryIdParam.trim().length > 0 &&
      assetCategoryIdParam !== 'all'
        ? assetCategoryIdParam.trim()
        : undefined;
    const hasWarranty =
      hasWarrantyParam === 'yes' || hasWarrantyParam === 'no' ? hasWarrantyParam : 'all';
    const hasRental =
      hasRentalParam === 'yes' || hasRentalParam === 'no' ? hasRentalParam : 'all';
    const hasAmc = hasAmcParam === 'yes' || hasAmcParam === 'no' ? hasAmcParam : 'all';
    const assignableToEmployee = parseOptionalBooleanLike(assignableToEmployeeParam);

    const { assets, pageInfo } = await listAssetsPage(tenant.tenantId, session, {
      status: statusFilter,
      holder,
      assetCategoryId,
      vendorId,
      hasWarranty,
      hasRental,
      hasAmc,
      assignableToEmployee,
      search: searchParam ?? undefined,
      employeeName: employeeNameParam ?? undefined,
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

      const imageIndex = String(index + 1);
      const originalName = fileEntry.name || `asset-image-${imageIndex}`;
      const safeName = sanitizeFileName(originalName) || `asset-image-${imageIndex}`;
      const storagePath = `tenants/${tenant.tenantId}/assets/${String(Date.now())}-${imageIndex}-${safeName}`;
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
    const assetTag = formData.get('assetTag');
    const itemType = formData.get('itemType');
    const assetCategoryId = parseNullableString(formData.get('assetCategoryId'));
    const assetCategory = parseNullableString(formData.get('assetCategory'));
    const assetCode = parseNullableString(formData.get('assetCode'));
    const serialNumber = formData.get('serialNumber');
    const currentUserDisplayName = formData.get('currentUserDisplayName');
    const previousUserDisplayName = formData.get('previousUserDisplayName');
    const manufacturer = formData.get('manufacturer');
    const model = formData.get('model');
    const color = formData.get('color');
    const vendorId = parseOptionalNullableString(formData, 'vendorId');
    const conditionStatus = parseConditionStatus(formData.get('conditionStatus'));
    const contents = formData.get('contents');
    const specifications = formData.get('specifications');
    const purchaseOrRentalPrice = parseNullableNumber(formData.get('purchaseOrRentalPrice'));
    const warrantyCost = parseNullableNumber(formData.get('warrantyCost'));
    const isWarranty = parseBooleanLike(formData.get('isWarranty'), false);
    const warrantyDueDate = parseNullableDate(formData.get('warrantyDueDate'));
    const isRental = parseBooleanLike(formData.get('isRental'), false);
    const rentalVendorId = parseOptionalNullableString(formData, 'rentalVendorId');
    const rentalStartDate = parseNullableDate(formData.get('rentalStartDate'));
    const rentalEndDate = parseNullableDate(formData.get('rentalEndDate'));
    const rentalBillingCycleRaw = parseNullableString(formData.get('rentalBillingCycle'));
    const rentalBillingCycle =
      rentalBillingCycleRaw === null
        ? null
        : rentalBillingCycleRaw === 'monthly' || rentalBillingCycleRaw === 'yearly'
          ? rentalBillingCycleRaw
          : (() => {
              throw new ValidationError('Invalid rental billing cycle');
            })();
    const rentalAmount = parseNullableNumber(formData.get('rentalAmount'));
    const isAmc = parseBooleanLike(formData.get('isAmc'), false);
    const amcVendorId = parseOptionalNullableString(formData, 'amcVendorId');
    const amcStartDate = parseNullableDate(formData.get('amcStartDate'));
    const amcEndDate = parseNullableDate(formData.get('amcEndDate'));
    const amcBillingCycleRaw = parseNullableString(formData.get('amcBillingCycle'));
    const amcBillingCycle =
      amcBillingCycleRaw === null
        ? null
        : amcBillingCycleRaw === 'monthly' || amcBillingCycleRaw === 'yearly'
          ? amcBillingCycleRaw
          : (() => {
              throw new ValidationError('Invalid AMC billing cycle');
            })();
    const amcAmount = parseNullableNumber(formData.get('amcAmount'));
    const orderNumber = formData.get('orderNumber');
    const vendorDetails = formData.get('vendorDetails');
    const remarks = formData.get('remarks');
    const assignableToEmployee = parseBooleanLike(formData.get('assignableToEmployee'), true);
    const description = formData.get('description');
    const status = parseStatus(formData.get('status'));
    const procuredOn = formData.get('procuredOn');

    const hasCategoryMaster = Boolean(assetCategoryId);

    if (typeof assetName !== 'string' || assetName.trim().length < 2) {
      throw new ValidationError('Asset name is required');
    }
    if (!hasCategoryMaster && (typeof assetCategory !== 'string' || assetCategory.trim().length < 2)) {
      throw new ValidationError('Asset category is required');
    }
    if (!hasCategoryMaster && (typeof assetCode !== 'string' || assetCode.trim().length < 2)) {
      throw new ValidationError('Asset code is required');
    }

    const asset = await createAsset(
      {
        tenantId: tenant.tenantId,
        assetName,
        assetTag: parseNullableString(assetTag),
        itemType: parseNullableString(itemType),
        assetCategoryId,
        assetCategory,
        assetCode,
        serialNumber: parseNullableString(serialNumber),
        currentUserDisplayName: parseNullableString(currentUserDisplayName),
        previousUserDisplayName: parseNullableString(previousUserDisplayName),
        manufacturer: parseNullableString(manufacturer),
        model: parseNullableString(model),
        color: parseNullableString(color),
        vendorId,
        conditionStatus,
        contents: parseNullableString(contents),
        specifications: parseNullableString(specifications),
        purchaseOrRentalPrice,
        warrantyCost,
        isWarranty,
        warrantyDueDate,
        isRental,
        rentalVendorId,
        rentalStartDate,
        rentalEndDate,
        rentalBillingCycle,
        rentalAmount,
        isAmc,
        amcVendorId,
        amcStartDate,
        amcEndDate,
        amcBillingCycle,
        amcAmount,
        orderNumber: parseNullableString(orderNumber),
        vendorDetails: parseNullableString(vendorDetails),
        remarks: parseNullableString(remarks),
        assignableToEmployee,
        description: parseNullableString(description),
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
