import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  listTenantBirthdays,
  listTenantCelebrationReadinessPage
} from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

const toOptionalString = (value: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const toOptionalNumber = (value: string | null) => {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const searchParams = request.nextUrl.searchParams;
    const view = searchParams.get('view') ?? 'celebrations';

    const input = {
      tenantId: session.tenantId,
      from: toOptionalString(searchParams.get('from')),
      to: toOptionalString(searchParams.get('to')),
      departmentId: toOptionalString(searchParams.get('departmentId')),
      office: toOptionalString(searchParams.get('office')),
      jobTitle: toOptionalString(searchParams.get('jobTitle')),
      search: toOptionalString(searchParams.get('search')),
      page: toOptionalNumber(searchParams.get('page')),
      pageSize: toOptionalNumber(searchParams.get('pageSize'))
    };
    if (view === 'readiness') {
      const readiness = await listTenantCelebrationReadinessPage(input, session);
      return NextResponse.json({ readiness: readiness.rows, readinessPagination: readiness.pagination });
    }

    const birthdays = await listTenantBirthdays(input, session);

    return NextResponse.json({
      birthdays
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
