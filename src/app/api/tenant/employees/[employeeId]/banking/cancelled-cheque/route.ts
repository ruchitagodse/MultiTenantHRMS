import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { uploadEmployeeCancelledChequeAttachment } from '@/modules/employees';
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
    const fileEntry = formData.get('file');

    if (!(fileEntry instanceof File)) {
      throw new ValidationError('Cancelled cheque file is required');
    }

    const banking = await uploadEmployeeCancelledChequeAttachment(
      {
        employeeId,
        tenantId: tenant.tenantId,
        file: fileEntry
      },
      session
    );

    return NextResponse.json({ banking });
  } catch (error) {
    return toErrorResponse(error);
  }
}
