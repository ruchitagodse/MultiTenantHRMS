import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createEmployeeDocument, listEmployeeDocuments } from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const documents = await listEmployeeDocuments(employeeId, tenant.tenantId, session);
    return NextResponse.json({ documents });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as {
      categoryId: string;
      title: string;
      fileName?: string | null;
      fileUrl: string;
      mimeType?: string | null;
      notes?: string | null;
      visibleToEmployee?: boolean;
    };

    const document = await createEmployeeDocument(
      {
        tenantId: tenant.tenantId,
        employeeId,
        categoryId: body.categoryId,
        title: body.title,
        fileName: body.fileName,
        fileUrl: body.fileUrl,
        mimeType: body.mimeType,
        notes: body.notes,
        visibleToEmployee: body.visibleToEmployee
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
