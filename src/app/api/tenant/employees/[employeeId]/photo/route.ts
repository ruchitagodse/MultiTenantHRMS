import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  removeTenantEmployeeProfilePhoto,
  uploadTenantEmployeeProfilePhoto
} from '@/modules/employees';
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
