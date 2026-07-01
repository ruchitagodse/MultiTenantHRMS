import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  removeTenantEmployeeProfilePhoto,
  getTenantEmployeeProfilePhotoDownload,
  uploadTenantEmployeeProfilePhoto
} from '@/modules/employees';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new ValidationError('Profile photo file is required');
    }

    const employee = await uploadTenantEmployeeProfilePhoto(
      {
        tenantId: tenant.tenantId,
        employeeId,
        file
      },
      session
    );

    return NextResponse.json({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}

const sanitizeDownloadFileName = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'employee-profile-photo';

const getDownloadExtension = (contentType: string | undefined, storagePath: string) => {
  if (contentType?.includes('png')) {
    return 'png';
  }

  if (contentType?.includes('webp')) {
    return 'webp';
  }

  const pathExtension = storagePath.split('.').pop()?.toLowerCase();
  if (pathExtension === 'png' || pathExtension === 'webp' || pathExtension === 'jpg') {
    return pathExtension;
  }

  return 'jpeg';
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const photo = await getTenantEmployeeProfilePhotoDownload(
      {
        tenantId: tenant.tenantId,
        employeeId
      },
      session
    );
    const storageFile = getFirebaseAdminStorage().bucket().file(photo.storagePath);
    const [metadata] = (await storageFile.getMetadata()) as [{ contentType?: unknown }, unknown];
    const [buffer] = (await storageFile.download()) as [Uint8Array];
    const contentType =
      typeof metadata.contentType === 'string' ? metadata.contentType : 'image/jpeg';
    const extension = getDownloadExtension(contentType, photo.storagePath);
    const fileName = `${sanitizeDownloadFileName(photo.displayName)}-profile-photo.${extension}`;

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=0, no-store'
      }
    });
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

    const { employeeId } = await params;
    const employee = await removeTenantEmployeeProfilePhoto(
      {
        tenantId: tenant.tenantId,
        employeeId
      },
      session
    );

    return NextResponse.json({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}
