import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createAssetCategory,
  listAssetCategories
} from '@/modules/asset-categories';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateAssetCategoryBody = {
  categoryName?: string;
  categoryCode?: string;
  generationTemplate?: string;
  counterNextValue?: number;
  counterPadding?: number;
  description?: string | null;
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
    const search = request.nextUrl.searchParams.get('search')?.trim() || undefined;

    const assetCategories = await listAssetCategories(tenant.tenantId, session, {
      includeArchived,
      search
    });

    return NextResponse.json({ assetCategories });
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

    const body = (await request.json()) as CreateAssetCategoryBody;
    const assetCategory = await createAssetCategory(
      {
        tenantId: tenant.tenantId,
        categoryName: body.categoryName ?? '',
        categoryCode: body.categoryCode ?? '',
        generationTemplate: body.generationTemplate,
        counterNextValue: body.counterNextValue ?? 1,
        counterPadding: body.counterPadding ?? 4,
        description: body.description ?? null
      },
      session
    );

    return NextResponse.json({ assetCategory }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
