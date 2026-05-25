import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { closeHelpdeskTicket } from '@/modules/helpdesk';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    ticketId: string;
  }>;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { ticketId } = await params;
    const ticket = await closeHelpdeskTicket(
      {
        ticketId,
        tenantId: tenant.tenantId
      },
      session
    );

    return NextResponse.json({ ticket });
  } catch (error) {
    return toErrorResponse(error);
  }
}
