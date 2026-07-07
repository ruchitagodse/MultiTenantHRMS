import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  assignEmployeeSalaryStructure,
  listEmployeeSalaryAssignments
} from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateSalaryAssignmentBody = {
  employeeId?: string;
  salaryStructureId?: string;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  monthlyGross?: number;
  monthlyCtc?: number | null;
  isActive?: boolean;
  recurringInputValues?: Array<{
    salaryComponentId?: string;
    amount?: number;
  }>;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const employeeId = request.nextUrl.searchParams.get('employeeId');
    if (!employeeId) {
      throw new ValidationError('employeeId is required');
    }

    const data = await listEmployeeSalaryAssignments(employeeId, tenant.tenantId, session);
    return NextResponse.json(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateSalaryAssignmentBody;
    const assignment = await assignEmployeeSalaryStructure(
      {
        tenantId: tenant.tenantId,
        employeeId: body.employeeId ?? '',
        salaryStructureId: body.salaryStructureId ?? '',
        effectiveFrom: body.effectiveFrom ?? '',
        effectiveTo: body.effectiveTo ?? null,
        monthlyGross: body.monthlyGross ?? 0,
        monthlyCtc: body.monthlyCtc ?? null,
        isActive: body.isActive ?? true,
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
