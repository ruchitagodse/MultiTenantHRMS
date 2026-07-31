import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { findRejoinCandidates } from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SearchBody = {
  query?: string;
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as SearchBody;
    const result = await findRejoinCandidates(
      {
        tenantId: tenant.tenantId,
        query: body.query ?? ''
      },
      session
    );

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
