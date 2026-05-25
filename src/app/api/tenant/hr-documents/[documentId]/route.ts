import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveHrDocument,
  getHrDocumentById,
  updateHrDocument
} from '@/modules/hr-documents';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    documentId: string;
  }>;
};

type UpdateHrDocumentBody = {
  title?: string;
  description?: string | null;
  visibleToEmployee?: boolean;
  documentKind?: 'policy' | 'handbook' | 'hr_notice';
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { documentId } = await params;
    const document = await getHrDocumentById(documentId, tenant.tenantId, session);

    return NextResponse.json({ document });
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

    const { documentId } = await params;
    const body = (await request.json()) as UpdateHrDocumentBody;
    const document = await updateHrDocument(
      {
        tenantId: tenant.tenantId,
        documentId,
        title: body.title,
        description: body.description,
        visibleToEmployee: body.visibleToEmployee,
        documentKind: body.documentKind
      },
      session
    );

    return NextResponse.json({ document });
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

    const { documentId } = await params;
    const document = await archiveHrDocument(documentId, tenant.tenantId, session);

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
