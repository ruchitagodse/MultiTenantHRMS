import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantAttendanceWorkspaceData } from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import { withTenantAttendanceRequestContext } from '../route-helpers';

const normalizeSearch = (value: string | null) => value?.trim().toLowerCase() ?? '';

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const session = assertTenantSession(
        await getCurrentSessionFromRequest(request)
      );
      const tenant = await getTenantContextFromRequest(request);

      if (!tenant) {
        throw new ValidationError('Tenant context is required');
      }

      const searchParams = request.nextUrl.searchParams;
      const fromDate = searchParams.get('fromDate') ?? undefined;
      const toDate = searchParams.get('toDate') ?? undefined;
      const search = normalizeSearch(searchParams.get('search'));
      const department = searchParams.get('department')?.trim() ?? '';
      const attendanceState = searchParams.get('attendanceState')?.trim() ?? '';
      const employeeIds = searchParams
        .getAll('employeeId')
        .map((value) => value.trim())
        .filter((value) => value.length > 0);

      const data = await getTenantAttendanceWorkspaceData(session, {
        fromDate,
        toDate
      });

      const reports = data.reports.filter((report) => {
        const matchesEmployee =
          employeeIds.length === 0 || employeeIds.includes(report.employeeId);
        const matchesSearch =
          !search ||
          (report.employeeCode ?? '').toLowerCase().includes(search) ||
          report.displayName.toLowerCase().includes(search) ||
          (report.phone ?? '').toLowerCase().includes(search) ||
          report.email.toLowerCase().includes(search);

        const matchesDepartment =
          !department || report.departmentName === department;

        const matchesAttendanceState =
          !attendanceState || report.attendanceState === attendanceState;

        return matchesEmployee && matchesSearch && matchesDepartment && matchesAttendanceState;
      });

      return NextResponse.json({
        filters: data.filters,
        reports
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
