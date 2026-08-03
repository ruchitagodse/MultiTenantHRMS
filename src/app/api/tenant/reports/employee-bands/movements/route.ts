import { NextRequest, NextResponse } from 'next/server';
import { listEmployeeBandMovements } from '@/modules/employee-bands';
import { toErrorResponse } from '@/shared/http/error-response';
import { getEmployeeBandReportRouteContext } from '@/app/api/tenant/reports/employee-bands/_shared';

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId, filters } = await getEmployeeBandReportRouteContext(request);
    const movements = await listEmployeeBandMovements(tenantId, filters, session);

    return NextResponse.json({ movements });
  } catch (error) {
    return toErrorResponse(error);
  }
}
