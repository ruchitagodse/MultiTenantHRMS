import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createLeaveBucket,
  listLeaveBuckets
} from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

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

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const buckets = await listLeaveBuckets(tenant.tenantId, session);

    return NextResponse.json({ buckets });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as LeaveBucketBody;
    const leaveBucket = await createLeaveBucket(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        code: body.code ?? '',
        status: body.status ?? 'active',
        creditFrequency: body.creditFrequency ?? 'none',
        creditTiming: body.creditTiming ?? 'period_start',
        creditCount: body.creditCount ?? 0,
        carryForwardEnabled: body.carryForwardEnabled ?? false,
        carryForwardLimit: body.carryForwardLimit ?? null,
        yearlyBalanceCap: body.yearlyBalanceCap ?? null
      },
      session
    );

    return NextResponse.json({ leaveBucket }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
