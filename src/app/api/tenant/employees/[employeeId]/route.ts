import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  changeEmploymentStatus,
  getEmployeeEditorOptions,
  getEmployeeById,
  updateEmployee
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type UpdateEmployeeBody = {
  firstName?: string;
  lastName?: string;
  joinDate?: string | null;
  departmentId?: string | null;
  employeeCode?: string | null;
  email?: string;
  designation?: string | null;
  office?: string | null;
  managerEmployeeId?: string | null;
  lineManagerName?: string | null;
  phone?: string | null;
  timezone?: string | null;
  address?: string | null;
  employeeStatus?: 'active' | 'onboarding' | 'probation' | 'on_leave';
  employmentStatus?: 'active' | 'inactive' | 'resigned' | 'terminated';
  loginAccessEnabled?: boolean;
  loginEmail?: string | null;
  loginRole?: 'tenant_admin' | 'employee';
  allowPasswordLogin?: boolean;
  allowGoogleLogin?: boolean;
  allowMicrosoftLogin?: boolean;
  loginPassword?: string;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const employee = await getEmployeeById(employeeId, tenant.tenantId, session);
    const options = await getEmployeeEditorOptions(tenant.tenantId, session);

    return NextResponse.json({
      employee,
      options
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as UpdateEmployeeBody;

    const employee =
      body.employmentStatus &&
      !body.firstName &&
      !body.lastName &&
      body.email === undefined &&
      body.joinDate === undefined &&
      body.departmentId === undefined &&
      body.employeeCode === undefined &&
      body.designation === undefined &&
      body.office === undefined &&
      body.managerEmployeeId === undefined &&
      body.lineManagerName === undefined &&
      body.phone === undefined &&
      body.timezone === undefined &&
      body.address === undefined &&
      body.employeeStatus === undefined &&
      body.loginAccessEnabled === undefined &&
      body.loginEmail === undefined &&
      body.loginRole === undefined &&
      body.allowPasswordLogin === undefined &&
      body.allowGoogleLogin === undefined &&
      body.allowMicrosoftLogin === undefined &&
      body.loginPassword === undefined
        ? await changeEmploymentStatus(
            employeeId,
            body.employmentStatus,
            tenant.tenantId,
            session
          )
        : await updateEmployee(
            {
              employeeId,
              tenantId: tenant.tenantId,
              firstName: body.firstName,
              lastName: body.lastName,
              joinDate: body.joinDate,
              departmentId: body.departmentId,
              employeeCode: body.employeeCode,
              email: body.email,
              designation: body.designation,
              office: body.office,
              managerEmployeeId: body.managerEmployeeId,
              lineManagerName: body.lineManagerName,
              phone: body.phone,
              timezone: body.timezone,
              address: body.address,
              employeeStatus: body.employeeStatus,
              employmentStatus: body.employmentStatus,
              loginAccessEnabled: body.loginAccessEnabled,
              loginEmail: body.loginEmail,
              loginRole: body.loginRole,
              allowPasswordLogin: body.allowPasswordLogin,
              allowGoogleLogin: body.allowGoogleLogin,
              allowMicrosoftLogin: body.allowMicrosoftLogin,
              loginPassword: body.loginPassword
            },
            session
          );

    return NextResponse.json({
      employee
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
