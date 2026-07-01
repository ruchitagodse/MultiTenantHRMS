import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  listTenantBirthdays,
  listTenantCelebrationReadiness
} from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

const toOptionalString = (value: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const searchParams = request.nextUrl.searchParams;

    const input = {
      tenantId: session.tenantId,
      from: toOptionalString(searchParams.get('from')),
      to: toOptionalString(searchParams.get('to')),
      departmentId: toOptionalString(searchParams.get('departmentId')),
      office: toOptionalString(searchParams.get('office')),
      jobTitle: toOptionalString(searchParams.get('jobTitle'))
    };
    const [birthdays, readiness] = await Promise.all([
      listTenantBirthdays(input, session),
      listTenantCelebrationReadiness(input, session)
    ]);

    return NextResponse.json({
      birthdays,
      readiness
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
