import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssEmployeePayslips } from '@/modules/employees';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const payslips = await listEssEmployeePayslips(session);
    return NextResponse.json({ payslips });
  } catch (error) {
    return toErrorResponse(error);
  }
}
