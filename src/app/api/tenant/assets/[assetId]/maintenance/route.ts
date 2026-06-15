import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  assetManagementUtils,
  createAssetMaintenanceEvent,
  deleteAssetMaintenanceEvent,
  listAssetMaintenanceEvents
} from '@/modules/asset-management';
import { uploadLifecycleImages } from '../../lifecycle-upload';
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
  vendorId?: string | null;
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
    const contentType = request.headers.get('content-type') ?? '';
    let eventDate: string | null | undefined;
    let eventType: string | undefined;
    let notes: string | null | undefined;
    let vendorId: string | null | undefined;
    let vendorDetails: string | null | undefined;
    let costAmount: number | null | undefined;
    let images: Awaited<ReturnType<typeof uploadLifecycleImages>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      eventDate = typeof formData.get('eventDate') === 'string' ? (formData.get('eventDate') as string) : null;
      eventType = typeof formData.get('eventType') === 'string' ? (formData.get('eventType') as string) : undefined;
      notes = typeof formData.get('notes') === 'string' ? (formData.get('notes') as string) : null;
      vendorId = typeof formData.get('vendorId') === 'string' ? (formData.get('vendorId') as string) : null;
      vendorDetails = typeof formData.get('vendorDetails') === 'string' ? (formData.get('vendorDetails') as string) : null;
      const costAmountRaw = formData.get('costAmount');
      costAmount =
        typeof costAmountRaw === 'string' && costAmountRaw.trim().length > 0
          ? Number(costAmountRaw)
          : null;
      images = await uploadLifecycleImages({
        formData,
        tenantId: tenant.tenantId,
        assetId,
        storageScope: 'maintenance'
      });
    } else {
      const body = (await request.json()) as MaintenanceBody;
      eventDate = body.eventDate ?? null;
      eventType = body.eventType;
      notes = body.notes ?? null;
      vendorId = body.vendorId ?? null;
      vendorDetails = body.vendorDetails ?? null;
      costAmount = body.costAmount ?? null;
    }

    const parsedEventType = assetManagementUtils.assetMaintenanceEventTypeSchema.safeParse(
      eventType
    );
    if (!parsedEventType.success) {
      throw new ValidationError('Invalid maintenance event type');
    }

    const event = await createAssetMaintenanceEvent(
      {
        tenantId: tenant.tenantId,
        assetId,
        eventDate: eventDate ?? null,
        eventType: parsedEventType.data,
        notes: notes ?? null,
        vendorId: vendorId ?? null,
        vendorDetails: vendorDetails ?? null,
        costAmount: costAmount ?? null,
        images
      },
      session
    );

    return NextResponse.json({ event }, { status: 201 });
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

    const { assetId } = await params;
    const eventId = request.nextUrl.searchParams.get('eventId');
    if (!eventId) {
      throw new ValidationError('Maintenance event id is required');
    }

    await deleteAssetMaintenanceEvent(
      {
        tenantId: tenant.tenantId,
        assetId,
        eventId
      },
      session
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
