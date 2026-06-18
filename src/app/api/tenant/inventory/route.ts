import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  createInventoryItem,
  inventoryManagementUtils,
  listInventoryItems
} from '@/modules/inventory-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  parseBooleanFlag,
  parseNullableString,
  parseNullableNumberLike,
  parseOptionalNumberLike
} from './_route-utils';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const search = request.nextUrl.searchParams.get('search');
    const category = request.nextUrl.searchParams.get('category');
    const includeArchived = parseBooleanFlag(request.nextUrl.searchParams.get('includeArchived'));
    const lowStockOnly = parseBooleanFlag(request.nextUrl.searchParams.get('lowStockOnly'));

    const inventoryItems = await listInventoryItems(tenant.tenantId, session, {
      search: search ?? undefined,
      category: category ?? undefined,
      includeArchived,
      lowStockOnly
    });

    return NextResponse.json({ inventoryItems });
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

    const body = (await request.json()) as Record<string, unknown>;
    const inventoryItem = await createInventoryItem(
      {
        tenantId: tenant.tenantId,
        itemName: typeof body.itemName === 'string' ? body.itemName : '',
        itemCode: typeof body.itemCode === 'string' ? body.itemCode : '',
        category: typeof body.category === 'string' ? body.category : '',
        unitOfMeasure: typeof body.unitOfMeasure === 'string' ? body.unitOfMeasure : '',
        minimumThreshold: parseOptionalNumberLike(body.minimumThreshold),
        reorderQuantity: parseNullableNumberLike(body.reorderQuantity),
        storageLocation: parseNullableString(body.storageLocation),
        vendorId: parseNullableString(body.vendorId),
        description: parseNullableString(body.description),
        openingQuantity: parseNullableNumberLike(body.openingQuantity),
        openingNotes: parseNullableString(body.openingNotes)
      },
      session
    );

    return NextResponse.json({ inventoryItem }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export const inventoryRouteUtils = {
  parseBooleanFlag,
  inventoryTransactionTypes: inventoryManagementUtils.inventoryTransactionTypeValues
};
