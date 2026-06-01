import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { releaseAssetFromSpace } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { z } from 'zod';

type RouteParams = {
  params: Promise<{
    assetId: string;
  }>;
};

type ReleaseFromSpaceBody = {
  releaseDate?: string | null;
  notes?: string | null;
  nextAssetStatus?: string | null;
};

const releasableStatusSchema = z.enum([
  'available',
  'inventory',
  'in_storage',
  'not_in_use',
  'under_maintenance',
  'faulty'
]);

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const body = (await request.json()) as ReleaseFromSpaceBody;

    const parsedStatus = releasableStatusSchema.safeParse(
      body.nextAssetStatus ?? 'available'
    );
    if (!parsedStatus.success) {
      throw new ValidationError('Invalid next asset status');
    }

    const allocation = await releaseAssetFromSpace(
      {
        tenantId: tenant.tenantId,
        assetId,
        releaseDate: body.releaseDate ?? null,
        notes: body.notes ?? null,
        nextAssetStatus: parsedStatus.data
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
