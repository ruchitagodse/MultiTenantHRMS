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

const parseOptionalNumber = (value: string | null) =>
  value === null ? undefined : Number(value);

type CreateEmployeeBody = {
  firstName?: string;
  lastName?: string;
  joinDate?: string | null;
  departmentId?: string | null;
  employeeCode?: string | null;
  email?: string;
  designation?: string | null;
  employmentType?: 'full_time' | 'part_time' | 'temporary' | 'contractual' | 'inter';
  office?: string | null;
  managerEmployeeId?: string | null;
  lineManagerName?: string | null;
  phone?: string | null;
  timezone?: string | null;
  currentAddressStreetName?: string | null;
  currentAddressLandmark?: string | null;
  currentAddressCity?: string | null;
  currentAddressState?: string | null;
  currentAddressPostalCode?: string | null;
  currentAddressCountry?: string | null;
  commuteAddressStreetName?: string | null;
  commuteAddressLandmark?: string | null;
  commuteAddressCity?: string | null;
  commuteAddressState?: string | null;
  commuteAddressPostalCode?: string | null;
  commuteAddressCountry?: string | null;
  commuteAddressSameAsCurrent?: boolean;
  employeeStatus?:
    | 'active'
    | 'onboarding'
    | 'probation'
    | 'on_leave'
    | 'inactive'
    | 'resigned'
    | 'terminated'
    | 'absconding';
  employmentStatus?: 'active' | 'inactive' | 'resigned' | 'terminated' | 'absconding';
  loginAccessEnabled?: boolean;
  loginEmail?: string | null;
  loginRole?: 'tenant_admin' | 'employee';
  allowPasswordLogin?: boolean;
  allowGoogleLogin?: boolean;
  allowMicrosoftLogin?: boolean;
  loginPassword?: string;
};

const parseBooleanFlag = (value: string | null) =>
  value === '1' ||
  value === 'true' ||
  value === 'yes' ||
  value === 'on';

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
        includeOtherStatuses: parseBooleanFlag(
          searchParams.get('includeOtherStatuses')
        ),
        employeeStatus:
          (searchParams.get('employeeStatus') as
            | 'active'
            | 'onboarding'
            | 'probation'
            | 'on_leave'
            | 'inactive'
            | 'resigned'
            | 'terminated'
            | 'absconding'
            | 'present'
            | null) ?? undefined,
        accountState:
          (searchParams.get('accountState') as
            | 'activated'
            | 'need_invitation'
            | 'disabled'
            | null) ?? undefined,
        page: parseOptionalNumber(searchParams.get('page')),
        pageSize: parseOptionalNumber(searchParams.get('pageSize'))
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
        employmentType: body.employmentType ?? 'full_time',
        office: body.office ?? null,
        managerEmployeeId: body.managerEmployeeId ?? null,
        lineManagerName: body.lineManagerName ?? null,
        phone: body.phone ?? null,
        timezone: body.timezone ?? null,
        currentAddressStreetName: body.currentAddressStreetName ?? null,
        currentAddressLandmark: body.currentAddressLandmark ?? null,
        currentAddressCity: body.currentAddressCity ?? null,
        currentAddressState: body.currentAddressState ?? null,
        currentAddressPostalCode: body.currentAddressPostalCode ?? null,
        currentAddressCountry: body.currentAddressCountry ?? null,
        commuteAddressStreetName: body.commuteAddressStreetName ?? null,
        commuteAddressLandmark: body.commuteAddressLandmark ?? null,
        commuteAddressCity: body.commuteAddressCity ?? null,
        commuteAddressState: body.commuteAddressState ?? null,
        commuteAddressPostalCode: body.commuteAddressPostalCode ?? null,
        commuteAddressCountry: body.commuteAddressCountry ?? null,
        commuteAddressSameAsCurrent: body.commuteAddressSameAsCurrent ?? true,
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

