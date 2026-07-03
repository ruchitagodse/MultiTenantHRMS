import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateLeaveBucket } from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    bucketId: string;
  }>;
};

type LeaveBucketBody = {
  name?: string;
  code?: string;
  status?: 'active' | 'archived';
  creditFrequency?: 'none' | 'monthly' | 'quarterly' | 'yearly';
  creditTiming?: 'period_start' | 'period_end';
  creditCount?: number;
  carryForwardEnabled?: boolean;
  carryForwardLimit?: number | null;
  yearlyBalanceCap?: number | null;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as LeaveBucketBody;
    const { bucketId } = await params;

    const leaveBucket = await updateLeaveBucket(
      {
        bucketId,
        tenantId: tenant.tenantId,
        name: body.name,
        code: body.code,
        status: body.status,
        creditFrequency: body.creditFrequency,
        creditTiming: body.creditTiming,
        creditCount: body.creditCount,
        carryForwardEnabled: body.carryForwardEnabled,
        carryForwardLimit: body.carryForwardLimit,
        yearlyBalanceCap: body.yearlyBalanceCap
      },
      session
    );

    return NextResponse.json({ leaveBucket });
  } catch (error) {
    return toErrorResponse(error);
  }
}
