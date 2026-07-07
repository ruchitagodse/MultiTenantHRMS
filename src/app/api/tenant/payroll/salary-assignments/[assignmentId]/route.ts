import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  deleteEmployeeSalaryAssignment,
  updateEmployeeSalaryAssignment
} from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    assignmentId: string;
  }>;
};

type UpdateSalaryAssignmentBody = {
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

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assignmentId } = await params;
    await deleteEmployeeSalaryAssignment(assignmentId, tenant.tenantId, session);

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assignmentId } = await params;
    const body = (await request.json()) as UpdateSalaryAssignmentBody;
    const assignment = await updateEmployeeSalaryAssignment(
      {
        assignmentId,
        tenantId: tenant.tenantId,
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

    return NextResponse.json({ assignment });
  } catch (error) {
    return toErrorResponse(error);
  }
}
