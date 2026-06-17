import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  createInventoryTransaction,
  inventoryManagementUtils,
  listInventoryTransactions
} from '@/modules/inventory-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  parseInventoryTransactionType,
  parseNullableString,
  parseOptionalDateLike,
  parseOptionalNumberLike
} from '../../_route-utils';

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
    const transactionType = parseInventoryTransactionType(
      request.nextUrl.searchParams.get('transactionType')
    );

    const transactions = await listInventoryTransactions(itemId, tenant.tenantId, session, {
      transactionType,
      fromDate: parseOptionalDateLike(request.nextUrl.searchParams.get('fromDate')),
      toDate: parseOptionalDateLike(request.nextUrl.searchParams.get('toDate'))
    });

    return NextResponse.json({ transactions });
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

    const { itemId } = await params;
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.transactionType !== 'string' || body.transactionType.trim().length === 0) {
      throw new ValidationError('Transaction type is required');
    }
    const transactionType = parseInventoryTransactionType(body.transactionType);
    if (!transactionType) {
      throw new ValidationError('Transaction type is required');
    }
    const quantity = parseOptionalNumberLike(body.quantity);
    if (quantity === undefined) {
      throw new ValidationError('Quantity is required');
    }
    const result = await createInventoryTransaction(
      {
        tenantId: tenant.tenantId,
        itemId,
        transactionType,
        quantity,
        transactionDate: parseOptionalDateLike(body.transactionDate),
        notes: parseNullableString(body.notes),
        vendorId: parseNullableString(body.vendorId),
        referenceType: parseNullableString(body.referenceType),
        referenceId: parseNullableString(body.referenceId)
      },
      session
    );

    return NextResponse.json(
      {
        transaction: result.transaction,
        inventoryItem: result.item
      },
      { status: 201 }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
