import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createEmployeeDocumentCategory,
  listEmployeeDocumentCategories
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const categories = await listEmployeeDocumentCategories(tenant.tenantId, session);
    return NextResponse.json({ categories });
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

    const body = (await request.json()) as {
      name: string;
      code: string;
      description?: string | null;
      visibleToEmployeeByDefault?: boolean;
      sortOrder?: number;
    };

    const category = await createEmployeeDocumentCategory(
      {
        tenantId: tenant.tenantId,
        name: body.name,
        code: body.code,
        description: body.description,
        visibleToEmployeeByDefault: body.visibleToEmployeeByDefault,
        sortOrder: body.sortOrder
      },
      session
    );

    return NextResponse.json({ category });
  } catch (error) {
    return toErrorResponse(error);
  }
}
