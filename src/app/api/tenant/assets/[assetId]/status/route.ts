import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  assetManagementUtils,
  changeAssetStatus,
  deleteAssetStatusEvent,
  listAssetStatusEvents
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

type StatusBody = {
  status?: string;
  notes?: string | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const events = await listAssetStatusEvents(assetId, tenant.tenantId, session);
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
    let status: string | undefined;
    let notes: string | null | undefined;
    let images: Awaited<ReturnType<typeof uploadLifecycleImages>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      status = typeof formData.get('status') === 'string' ? (formData.get('status') as string) : undefined;
      notes = typeof formData.get('notes') === 'string' ? (formData.get('notes') as string) : null;
      images = await uploadLifecycleImages({
        formData,
        tenantId: tenant.tenantId,
        assetId,
        storageScope: 'status'
      });
    } else {
      const body = (await request.json()) as StatusBody;
      status = body.status;
      notes = body.notes ?? null;
    }

    const parsedStatus = assetManagementUtils.assetStatusSchema.safeParse(status ?? 'available');
    if (!parsedStatus.success) {
      throw new ValidationError('Invalid asset status');
    }
    const asset = await changeAssetStatus(
      {
        tenantId: tenant.tenantId,
        assetId,
        status: parsedStatus.data,
        notes: notes ?? null,
        images
      },
      session
    );

    return NextResponse.json({ asset });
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
      throw new ValidationError('Status event id is required');
    }

    await deleteAssetStatusEvent(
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
