import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveAssetCategory,
  getAssetCategoryById,
  updateAssetCategory
} from '@/modules/asset-categories';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    categoryId: string;
  }>;
};

type UpdateAssetCategoryBody = {
  categoryName?: string;
  categoryCode?: string;
  generationTemplate?: string;
  counterNextValue?: number;
  counterPadding?: number;
  description?: string | null;
  isActive?: boolean;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { categoryId } = await params;
    const assetCategory = await getAssetCategoryById(categoryId, tenant.tenantId, session);

    return NextResponse.json({ assetCategory });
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

    const { categoryId } = await params;
    const body = (await request.json()) as UpdateAssetCategoryBody;
    const assetCategory = await updateAssetCategory(
      {
        tenantId: tenant.tenantId,
        categoryId,
        categoryName: body.categoryName,
        categoryCode: body.categoryCode,
        generationTemplate: body.generationTemplate,
        counterNextValue: body.counterNextValue,
        counterPadding: body.counterPadding,
        description: body.description,
        isActive: body.isActive
      },
      session
    );

    return NextResponse.json({ assetCategory });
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

    const { categoryId } = await params;
    const assetCategory = await archiveAssetCategory(categoryId, tenant.tenantId, session);

    return NextResponse.json({ assetCategory });
  } catch (error) {
    return toErrorResponse(error);
  }
}
