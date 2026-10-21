import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { removeTenantCelebrationEvent, updateTenantCelebrationEvent } from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = { params: Promise<{ eventId: string }> };
type CelebrationEventBody = Record<string, unknown>;
const optionalString = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const { eventId } = await params;
    const body = (await request.json()) as CelebrationEventBody;
    const event = await updateTenantCelebrationEvent({
      tenantId: session.tenantId,
      eventId,
      ...(typeof body.title === 'string' ? { title: body.title } : {}),
      ...(typeof body.eventType === 'string' ? { eventType: body.eventType } : {}),
      ...(typeof body.description === 'string' || body.description === null ? { description: optionalString(body.description) } : {}),
      ...(typeof body.startsAt === 'string' ? { startsAt: body.startsAt } : {}),
      ...(typeof body.endsAt === 'string' || body.endsAt === null ? { endsAt: optionalString(body.endsAt) } : {}),
      ...(typeof body.audienceScope === 'string' ? { audienceScope: body.audienceScope } : {}),
      ...(typeof body.departmentId === 'string' || body.departmentId === null ? { departmentId: optionalString(body.departmentId) } : {}),
      ...(typeof body.officeId === 'string' || body.officeId === null ? { officeId: optionalString(body.officeId) } : {})
    }, session);
    return NextResponse.json({ event });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const { eventId } = await params;
    await removeTenantCelebrationEvent({ tenantId: session.tenantId, eventId }, session);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
