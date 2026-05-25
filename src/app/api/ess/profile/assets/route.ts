import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getEssMyAssetWorkspace } from '@/modules/asset-management';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const workspace = await getEssMyAssetWorkspace(session);
    return NextResponse.json(workspace);
  } catch (error) {
    return toErrorResponse(error);
  }
}
