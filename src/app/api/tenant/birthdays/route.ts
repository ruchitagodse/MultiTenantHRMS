import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listTenantBirthdays } from '@/modules/birthdays';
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

    const birthdays = await listTenantBirthdays(
      {
        tenantId: session.tenantId,
        from: toOptionalString(searchParams.get('from')),
        to: toOptionalString(searchParams.get('to')),
        departmentId: toOptionalString(searchParams.get('departmentId')),
        office: toOptionalString(searchParams.get('office')),
        jobTitle: toOptionalString(searchParams.get('jobTitle'))
      },
      session
    );

    return NextResponse.json({
      birthdays
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
