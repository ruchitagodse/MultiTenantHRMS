import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { reviseEmployeeSalaryAssignment } from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    assignmentId: string;
  }>;
};

type ReviseSalaryAssignmentBody = {
  effectiveEndMonth?: string;
  salaryStructureId?: string;
  employeeBandId?: string | null;
  monthlyGross?: number;
  monthlyCtc?: number | null;
  recurringInputValues?: Array<{
    salaryComponentId?: string;
    amount?: number;
  }>;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assignmentId } = await params;
    const body = (await request.json()) as ReviseSalaryAssignmentBody;
    const assignment = await reviseEmployeeSalaryAssignment(
      {
        assignmentId,
        tenantId: tenant.tenantId,
        effectiveEndMonth: body.effectiveEndMonth ?? '',
        salaryStructureId: body.salaryStructureId ?? '',
        employeeBandId: body.employeeBandId ?? null,
        monthlyGross: body.monthlyGross ?? 0,
        monthlyCtc: body.monthlyCtc ?? null,
        recurringInputValues: (body.recurringInputValues ?? []).map((value) => ({
          salaryComponentId: value.salaryComponentId ?? '',
          amount: value.amount ?? 0
        }))
      },
      session
    );

    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
