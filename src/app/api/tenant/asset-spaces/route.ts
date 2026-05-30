import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createAssetSpace, listAssetSpaces } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateAssetSpaceBody = {
  name?: string;
  code?: string | null;
  description?: string | null;
  isActive?: boolean;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const includeArchivedParam = request.nextUrl.searchParams.get('includeArchived');
    const includeArchived =
      includeArchivedParam === '1' ||
      includeArchivedParam === 'true' ||
      includeArchivedParam === 'yes';

    const assetSpaces = await listAssetSpaces(tenant.tenantId, session, { includeArchived });
    return NextResponse.json({ assetSpaces });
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

    const body = (await request.json()) as CreateAssetSpaceBody;
    const assetSpace = await createAssetSpace(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        code: body.code ?? null,
        description: body.description ?? null,
        isActive: body.isActive ?? true
      },
      session
    );

    return NextResponse.json({ assetSpace }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
