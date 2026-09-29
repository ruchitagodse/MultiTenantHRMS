import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { acknowledgeEmployeeDocument } from '@/modules/employees';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = { params: Promise<{ documentId: string }> };

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || !('version' in body) || !Number.isInteger(body.version) || !('confirmed' in body) || body.confirmed !== true) {
      throw new ValidationError('Confirm the acknowledgement and provide a valid document version');
    }
    const { documentId } = await params;
    const acknowledgement = await acknowledgeEmployeeDocument(documentId, Number(body.version), session);
    return NextResponse.json({ acknowledgement });
  } catch (error) {
    return toErrorResponse(error);
  }
}
