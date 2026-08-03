import { NextRequest, NextResponse } from 'next/server';
import { listEmployeesByBand } from '@/modules/employee-bands';
import { toErrorResponse } from '@/shared/http/error-response';
import { getEmployeeBandReportRouteContext } from '@/app/api/tenant/reports/employee-bands/_shared';

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId, filters } = await getEmployeeBandReportRouteContext(request);
    const employees = await listEmployeesByBand(tenantId, filters, session);

    return NextResponse.json({ employees });
  } catch (error) {
    return toErrorResponse(error);
  }
}
