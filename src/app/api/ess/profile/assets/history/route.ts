import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssMyAssetHistory } from '@/modules/asset-management';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const allocations = await listEssMyAssetHistory(session);
    return NextResponse.json({ allocations });
  } catch (error) {
    return toErrorResponse(error);
  }
}
