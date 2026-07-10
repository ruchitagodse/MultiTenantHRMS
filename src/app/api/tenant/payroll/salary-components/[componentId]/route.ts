import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { deleteSalaryComponent, updateSalaryComponent } from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdateSalaryComponentBody = {
  name?: string;
  code?: string;
  componentType?: 'earning' | 'deduction';
  calculationMode?: 'fixed' | 'formula' | 'input_based';
  inputBehavior?: 'per_payroll' | 'employee_recurring' | null;
  isTaxable?: boolean;
  isActive?: boolean;
};

const toApiSalaryComponent = <
  T extends {
    isProratable?: boolean;
  }
>(
  component: T
) => {
  const { isProratable: _isProratable, ...rest } = component;
  void _isProratable;
  return rest;
};

type RouteParams = {
  params: Promise<{
    componentId: string;
  }>;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdateSalaryComponentBody;
    const { componentId } = await params;
    const salaryComponent = await updateSalaryComponent(
      {
        tenantId: tenant.tenantId,
        componentId,
        name: body.name,
        code: body.code,
        componentType: body.componentType,
        calculationMode: body.calculationMode,
        inputBehavior: body.inputBehavior,
        isTaxable: body.isTaxable,
        isActive: body.isActive
      },
      session
    );

    return NextResponse.json({ salaryComponent: toApiSalaryComponent(salaryComponent) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { componentId } = await params;
    await deleteSalaryComponent(componentId, tenant.tenantId, session);

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
