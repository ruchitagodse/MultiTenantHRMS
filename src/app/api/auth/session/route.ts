import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSessionFromRequest } from '@/modules/auth-session/request';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = await getCurrentSessionFromRequest(request);
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!session) {
      return NextResponse.json({
        session: null,
        tenant
      });
    }

    return NextResponse.json({
      session,
      tenant
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
