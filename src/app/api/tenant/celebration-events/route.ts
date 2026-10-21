import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { createTenantCelebrationEvent } from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

type CelebrationEventBody = {
  title?: unknown;
  eventType?: unknown;
  description?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
  audienceScope?: unknown;
  departmentId?: unknown;
  officeId?: unknown;
};

const optionalString = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const body = (await request.json()) as CelebrationEventBody;
    const event = await createTenantCelebrationEvent({
      tenantId: session.tenantId,
      title: typeof body.title === 'string' ? body.title : '',
      eventType: typeof body.eventType === 'string' ? body.eventType : 'other',
      description: optionalString(body.description),
      startsAt: typeof body.startsAt === 'string' ? body.startsAt : '',
      endsAt: optionalString(body.endsAt),
      audienceScope: typeof body.audienceScope === 'string' ? body.audienceScope : 'company',
      departmentId: optionalString(body.departmentId),
      officeId: optionalString(body.officeId)
    }, session);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
