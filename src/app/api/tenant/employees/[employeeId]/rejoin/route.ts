import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { confirmEmployeeRejoin } from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type RejoinBody = {
  firstName?: string;
  lastName?: string;
  email?: string;
  employeeCode?: string | null;
  joinDate?: string | null;
  departmentId?: string | null;
  designation?: string | null;
  office?: string | null;
  managerEmployeeId?: string | null;
  lineManagerName?: string | null;
  timezone?: string | null;
  employmentType?: 'full_time' | 'part_time' | 'temporary' | 'contractual' | 'inter';
  rejoinReason?: string | null;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as RejoinBody;
    const employee = await confirmEmployeeRejoin(
      {
        tenantId: tenant.tenantId,
        employeeId,
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        employeeCode: body.employeeCode,
        joinDate: body.joinDate,
        departmentId: body.departmentId,
        designation: body.designation,
        office: body.office,
        managerEmployeeId: body.managerEmployeeId,
        lineManagerName: body.lineManagerName,
        timezone: body.timezone,
        employmentType: body.employmentType,
        rejoinReason: body.rejoinReason
      },
      session
    );

    return NextResponse.json(
      {
        employee
      },
      {
        status: 201
      }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
