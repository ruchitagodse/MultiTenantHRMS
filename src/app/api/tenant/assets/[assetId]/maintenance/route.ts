import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  assetManagementUtils,
  createAssetMaintenanceEvent,
  listAssetMaintenanceEvents
} from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    assetId: string;
  }>;
};

type MaintenanceBody = {
  eventDate?: string | null;
  eventType?: string;
  notes?: string | null;
  vendorDetails?: string | null;
  costAmount?: number | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const events = await listAssetMaintenanceEvents(assetId, tenant.tenantId, session);
    return NextResponse.json({ events });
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

    const { assetId } = await params;
    const body = (await request.json()) as MaintenanceBody;
    const parsedEventType = assetManagementUtils.assetMaintenanceEventTypeSchema.safeParse(
      body.eventType
    );
    if (!parsedEventType.success) {
      throw new ValidationError('Invalid maintenance event type');
    }

    const event = await createAssetMaintenanceEvent(
      {
        tenantId: tenant.tenantId,
        assetId,
        eventDate: body.eventDate ?? null,
        eventType: parsedEventType.data,
        notes: body.notes ?? null,
        vendorDetails: body.vendorDetails ?? null,
        costAmount: body.costAmount ?? null
      },
      session
    );

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
