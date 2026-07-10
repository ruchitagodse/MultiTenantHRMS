import { NextRequest, NextResponse } from 'next/server';
import { listTenantAttendanceAuditEvents } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { requireTenantAttendanceSession, withTenantAttendanceRequestContext } from '../route-helpers';

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const auditEvents = await listTenantAttendanceAuditEvents(session, {
        fromDate: request.nextUrl.searchParams.get('fromDate'),
        toDate: request.nextUrl.searchParams.get('toDate'),
        action: request.nextUrl.searchParams.get('action'),
        limit: request.nextUrl.searchParams.get('limit')
      });

      return NextResponse.json({
        auditEvents
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
