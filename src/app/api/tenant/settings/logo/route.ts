import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  clearTenantLogoUrl,
  getTenantSettings,
  setTenantLogoUrl
} from '@/modules/tenant-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml'
]);

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const extractStoragePathFromUrl = (fileUrl: string, bucketName: string) => {
  if (!fileUrl) {
    return null;
  }

  if (fileUrl.startsWith(`gs://${bucketName}/`)) {
    return fileUrl.slice(`gs://${bucketName}/`.length);
  }

  try {
    const parsedUrl = new URL(fileUrl);
    const pathname = decodeURIComponent(parsedUrl.pathname);

    if (parsedUrl.hostname === 'storage.googleapis.com') {
      const bucketPrefix = `/${bucketName}/`;
      if (pathname.startsWith(bucketPrefix)) {
        return pathname.slice(bucketPrefix.length);
      }
    }

    if (parsedUrl.hostname === 'firebasestorage.googleapis.com') {
      const objectPrefix = `/v0/b/${bucketName}/o/`;
      if (pathname.startsWith(objectPrefix)) {
        return pathname.slice(objectPrefix.length);
      }
    }
  } catch {
    return null;
  }

  return null;
};

const deleteStorageFileIfManaged = async (
  logoUrl: string | null,
  tenantId: string
) => {
  if (!logoUrl) {
    return;
  }

  const bucket = getFirebaseAdminStorage().bucket();
  const storagePath = extractStoragePathFromUrl(logoUrl, bucket.name);

  if (!storagePath || !storagePath.startsWith(`tenants/${tenantId}/branding/logo/`)) {
    return;
  }

  await bucket.file(storagePath).delete({
    ignoreNotFound: true
  });
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required');
    }

    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const fileEntry = formData.get('file');

    if (!(fileEntry instanceof File)) {
      throw new ValidationError('Logo file is required');
    }

    if (fileEntry.size <= 0) {
      throw new ValidationError('Uploaded logo is empty');
    }

    if (fileEntry.size > MAX_LOGO_SIZE_BYTES) {
      throw new ValidationError('Logo size exceeds 2 MB limit');
    }

    if (!ALLOWED_LOGO_MIME_TYPES.has(fileEntry.type)) {
      throw new ValidationError('Logo must be PNG, JPEG, WebP, or SVG');
    }

    const originalName = fileEntry.name || 'logo';
    const safeName = sanitizeFileName(originalName) || 'logo';
    const storagePath = `tenants/${tenant.tenantId}/branding/logo/${String(Date.now())}-${safeName}`;
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const bucket = getFirebaseAdminStorage().bucket();
    const storageFile = bucket.file(storagePath);

    await storageFile.save(buffer, {
      resumable: false,
      metadata: {
        contentType: fileEntry.type || 'application/octet-stream'
      }
    });

    const [logoUrl] = await storageFile.getSignedUrl({
      action: 'read',
      expires: '03-01-2500'
    });

    const currentSettings = await getTenantSettings(tenant.tenantId, session);
    const logo = await setTenantLogoUrl(
      {
        tenantId: tenant.tenantId,
        logoUrl
      },
      session
    );

    await deleteStorageFileIfManaged(currentSettings.logoUrl, tenant.tenantId).catch(
      () => undefined
    );

    return NextResponse.json({
      logo
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required');
    }

    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const currentSettings = await getTenantSettings(tenant.tenantId, session);
    const logo = await clearTenantLogoUrl(tenant.tenantId, session);
    await deleteStorageFileIfManaged(currentSettings.logoUrl, tenant.tenantId).catch(
      () => undefined
    );

    return NextResponse.json({
      logo
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
