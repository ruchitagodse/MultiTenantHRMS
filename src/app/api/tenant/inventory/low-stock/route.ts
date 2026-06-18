import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { listInventoryItems } from '@/modules/inventory-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { parseBooleanFlag } from '../_route-utils';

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

    const inventoryItems = await listInventoryItems(tenant.tenantId, session, {
      search: search ?? undefined,
      category: category ?? undefined,
      includeArchived,
      lowStockOnly: true
    });

    return NextResponse.json({ inventoryItems });
  } catch (error) {
    return toErrorResponse(error);
  }
}
