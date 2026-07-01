import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listHrEmployeePerformanceReviews } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = new URL(request.url);
    const payload = await listHrEmployeePerformanceReviews(
      {
        tenantId: tenant.tenantId,
        employeeName: searchParams.get('employeeName') ?? undefined,
        employeeCode: searchParams.get('employeeCode') ?? undefined,
        departmentId: searchParams.get('departmentId') ?? undefined,
        managerEmployeeId: searchParams.get('managerEmployeeId') ?? undefined,
        performanceReviewName: searchParams.get('performanceReviewName') ?? undefined,
        cycleName: searchParams.get('cycleName') ?? undefined,
        periodStartFrom: searchParams.get('periodStartFrom') ?? undefined,
        periodEndTo: searchParams.get('periodEndTo') ?? undefined,
        status:
          (searchParams.get('status') as
            | 'awaiting_employee'
            | 'awaiting_manager'
            | 'awaiting_hr'
            | 'finalized'
            | 'unscored'
            | null) ?? undefined,
        ownedBy: (searchParams.get('ownedBy') as 'all' | 'hr' | 'manager' | null) ?? undefined
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
