import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  createSalaryComponent,
  listSalaryComponents
} from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateSalaryComponentBody = {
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

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const salaryComponents = await listSalaryComponents(tenant.tenantId, session);
    return NextResponse.json({
      salaryComponents: salaryComponents.map(toApiSalaryComponent)
    });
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

    const body = (await request.json()) as CreateSalaryComponentBody;
    const salaryComponent = await createSalaryComponent(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        code: body.code ?? '',
        componentType: body.componentType ?? 'earning',
        calculationMode: body.calculationMode ?? 'fixed',
        inputBehavior: body.inputBehavior ?? null,
        isTaxable: body.isTaxable ?? false,
        isActive: body.isActive ?? true
      },
      session
    );

    return NextResponse.json(
      { salaryComponent: toApiSalaryComponent(salaryComponent) },
      { status: 201 }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
