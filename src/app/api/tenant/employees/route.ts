import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createEmployee,
  getEmployeeEditorOptions,
  listEmployees
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type CreateEmployeeBody = {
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
  employmentStatus?: 'active' | 'inactive' | 'resigned' | 'terminated' | 'absconding';
  loginAccessEnabled?: boolean;
  loginEmail?: string | null;
  loginRole?: 'tenant_admin' | 'employee';
  allowPasswordLogin?: boolean;
  allowGoogleLogin?: boolean;
  allowMicrosoftLogin?: boolean;
  loginPassword?: string;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const searchParams = request.nextUrl.searchParams;
    const employees = await listEmployees(
      {
        tenantId: tenant.tenantId,
        search: searchParams.get('search') ?? undefined,
        office: searchParams.get('office') ?? undefined,
        jobTitle: searchParams.get('jobTitle') ?? undefined,
        employeeStatus:
          (searchParams.get('employeeStatus') as
            | 'active'
            | 'onboarding'
            | 'probation'
            | 'on_leave'
            | null) ?? undefined
      },
      session
    );
    const options = await getEmployeeEditorOptions(tenant.tenantId, session);

    return NextResponse.json({
      ...employees,
      options
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateEmployeeBody;
    const employee = await createEmployee(
      {
        tenantId: tenant.tenantId,
        firstName: body.firstName ?? '',
        lastName: body.lastName ?? '',
        joinDate: body.joinDate ?? null,
        departmentId: body.departmentId ?? null,
        employeeCode: body.employeeCode ?? null,
        email: body.email ?? '',
        designation: body.designation ?? null,
        office: body.office ?? null,
        managerEmployeeId: body.managerEmployeeId ?? null,
        lineManagerName: body.lineManagerName ?? null,
        phone: body.phone ?? null,
        timezone: body.timezone ?? null,
        address: body.address ?? null,
        employeeStatus: body.employeeStatus ?? 'active',
        employmentStatus: body.employmentStatus ?? 'active',
        loginAccessEnabled: body.loginAccessEnabled ?? false,
        loginEmail: body.loginEmail ?? null,
        loginRole: body.loginRole ?? 'employee',
        allowPasswordLogin: body.allowPasswordLogin ?? false,
        allowGoogleLogin: body.allowGoogleLogin ?? false,
        allowMicrosoftLogin: body.allowMicrosoftLogin ?? false,
        loginPassword: body.loginPassword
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
