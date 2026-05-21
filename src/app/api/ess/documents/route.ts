import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssTenantDocuments } from '@/modules/document-management';
import { listEssEmployeeDocuments } from '@/modules/employees';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const [documents, organizationDocuments] = await Promise.all([
      listEssEmployeeDocuments(session),
      listEssTenantDocuments(session)
    ]);
    return NextResponse.json({ documents, organizationDocuments });
  } catch (error) {
    return toErrorResponse(error);
  }
}
