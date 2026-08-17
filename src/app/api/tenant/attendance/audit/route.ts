import { NextRequest, NextResponse } from 'next/server';
import { countTenantAttendanceAuditEvents, listTenantAttendanceAuditEvents } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { requireTenantAttendanceSession, withTenantAttendanceRequestContext } from '../route-helpers';

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const page = Math.max(1, Number(request.nextUrl.searchParams.get('page') ?? '1') || 1);
      const pageSizeValue = Number(request.nextUrl.searchParams.get('pageSize') ?? '25');
      const pageSize = [10, 25, 50].includes(pageSizeValue) ? pageSizeValue : 25;
      const filters = {
        fromDate: request.nextUrl.searchParams.get('fromDate'),
        toDate: request.nextUrl.searchParams.get('toDate'),
        action: request.nextUrl.searchParams.get('action'),
        employeeSearch: request.nextUrl.searchParams.get('employeeSearch'),
        actorSearch: request.nextUrl.searchParams.get('actorSearch'),
        entityType: request.nextUrl.searchParams.get('entityType')
      };
      const totalCount = await countTenantAttendanceAuditEvents(session, filters);
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(page, totalPages);
      const auditEvents = await listTenantAttendanceAuditEvents(session, {
        ...filters,
        limit: pageSize,
        offset: (safePage - 1) * pageSize
      });

      return NextResponse.json({
        auditEvents,
        pagination: {
          page: safePage,
          pageSize,
          totalCount,
          totalPages
        }
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
