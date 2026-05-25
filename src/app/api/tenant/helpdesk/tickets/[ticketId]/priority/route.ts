import { HelpdeskPriority } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateHelpdeskTicketPriority } from '@/modules/helpdesk';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    ticketId: string;
  }>;
};

type UpdatePriorityBody = {
  priority?: HelpdeskPriority;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { ticketId } = await params;
    const body = (await request.json()) as UpdatePriorityBody;
    const ticket = await updateHelpdeskTicketPriority(
      {
        ticketId,
        tenantId: tenant.tenantId,
        priority: body.priority ?? HelpdeskPriority.medium
      },
      session
    );

    return NextResponse.json({ ticket });
  } catch (error) {
    return toErrorResponse(error);
  }
}
