import { HelpdeskStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateHelpdeskTicketStatus } from '@/modules/helpdesk';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    ticketId: string;
  }>;
};

type UpdateStatusBody = {
  status?: HelpdeskStatus;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const { ticketId } = await params;
    const body = (await request.json()) as UpdateStatusBody;

    if (!body.status) {
      throw new ValidationError('Status is required');
    }

    const ticket = await updateHelpdeskTicketStatus(
      {
        ticketId,
        tenantId: session.tenantId,
        status: body.status
      },
      session
    );

    return NextResponse.json({ ticket });
  } catch (error) {
    return toErrorResponse(error);
  }
}
