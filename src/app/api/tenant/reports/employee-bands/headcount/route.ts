import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeBandHeadcountReport } from '@/modules/employee-bands';
import { toErrorResponse } from '@/shared/http/error-response';
import { getEmployeeBandReportRouteContext } from '@/app/api/tenant/reports/employee-bands/_shared';

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId, filters } = await getEmployeeBandReportRouteContext(request);
    const headcount = await getEmployeeBandHeadcountReport(tenantId, filters, session);

    return NextResponse.json({ headcount });
  } catch (error) {
    return toErrorResponse(error);
  }
}
