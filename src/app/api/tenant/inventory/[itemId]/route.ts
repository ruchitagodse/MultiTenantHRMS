import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  archiveInventoryItem,
  getInventoryItemById,
  updateInventoryItem
} from '@/modules/inventory-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  parseNullableString,
  parseNullableNumberLike,
  parseOptionalNumberLike
} from '../_route-utils';

type RouteParams = {
  params: Promise<{
    itemId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { itemId } = await params;
    const inventoryItem = await getInventoryItemById(itemId, tenant.tenantId, session);
    return NextResponse.json({ inventoryItem });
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

    const { itemId } = await params;
    const body = (await request.json()) as Record<string, unknown>;
    const inventoryItem = await updateInventoryItem(
      {
        tenantId: tenant.tenantId,
        itemId,
        itemName: typeof body.itemName === 'string' ? body.itemName : undefined,
        itemCode: typeof body.itemCode === 'string' ? body.itemCode : undefined,
        category: typeof body.category === 'string' ? body.category : undefined,
        unitOfMeasure: typeof body.unitOfMeasure === 'string' ? body.unitOfMeasure : undefined,
        minimumThreshold: parseOptionalNumberLike(body.minimumThreshold),
        reorderQuantity: parseNullableNumberLike(body.reorderQuantity),
        storageLocation: parseNullableString(body.storageLocation),
        vendorId: parseNullableString(body.vendorId),
        description: parseNullableString(body.description)
      },
      session
    );

    return NextResponse.json({ inventoryItem });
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

    const { itemId } = await params;
    const inventoryItem = await archiveInventoryItem(itemId, tenant.tenantId, session);
    return NextResponse.json({ inventoryItem });
  } catch (error) {
    return toErrorResponse(error);
  }
}
