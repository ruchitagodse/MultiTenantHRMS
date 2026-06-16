import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createAssetDisposal,
  deleteAssetDisposalEvent,
  listAssetDisposals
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

type DisposalBody = {
  disposalDate?: string | null;
  disposalMethod?: string;
  disposalReason?: string;
  remarks?: string | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const disposals = await listAssetDisposals(assetId, tenant.tenantId, session);
    return NextResponse.json({ disposals });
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
    let disposalDate: string | null | undefined;
    let disposalMethod: string | undefined;
    let disposalReason: string | undefined;
    let remarks: string | null | undefined;
    let images: Awaited<ReturnType<typeof uploadLifecycleImages>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      disposalDate =
        typeof formData.get('disposalDate') === 'string'
          ? (formData.get('disposalDate') as string)
          : null;
      disposalMethod =
        typeof formData.get('disposalMethod') === 'string'
          ? (formData.get('disposalMethod') as string)
          : undefined;
      disposalReason =
        typeof formData.get('disposalReason') === 'string'
          ? (formData.get('disposalReason') as string)
          : undefined;
      remarks = typeof formData.get('remarks') === 'string' ? (formData.get('remarks') as string) : null;
      images = await uploadLifecycleImages({
        formData,
        tenantId: tenant.tenantId,
        assetId,
        storageScope: 'disposal'
      });
    } else {
      const body = (await request.json()) as DisposalBody;
      disposalDate = body.disposalDate ?? null;
      disposalMethod = body.disposalMethod;
      disposalReason = body.disposalReason;
      remarks = body.remarks ?? null;
    }

    const disposal = await createAssetDisposal(
      {
        tenantId: tenant.tenantId,
        assetId,
        disposalDate: disposalDate ?? null,
        disposalMethod: disposalMethod ?? '',
        disposalReason: disposalReason ?? '',
        remarks: remarks ?? null,
        images
      },
      session
    );

    return NextResponse.json(disposal, { status: 201 });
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
      throw new ValidationError('Disposal record id is required');
    }

    await deleteAssetDisposalEvent(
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
