import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssEmployeeDocuments } from '@/modules/employees';
import { listEssHrDocuments } from '@/modules/hr-documents';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const [documents, organizationDocuments] = await Promise.all([
      listEssEmployeeDocuments(session),
      listEssHrDocuments(session)
    ]);
    return NextResponse.json({ documents, organizationDocuments });
  } catch (error) {
    return toErrorResponse(error);
  }
}
