import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssEmployeeDocuments } from '@/modules/employees';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const documents = await listEssEmployeeDocuments(session);
    return NextResponse.json({ documents });
  } catch (error) {
    return toErrorResponse(error);
  }
}
