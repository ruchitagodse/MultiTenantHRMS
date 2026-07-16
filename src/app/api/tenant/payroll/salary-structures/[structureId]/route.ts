import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { deleteSalaryStructure, updateSalaryStructure } from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SalaryStructureComponentBody = {
  salaryComponentId?: string;
  amountOrPercent?: number;
  valueMode?: 'amount' | 'percent';
  sortOrder?: number;
};

type UpdateSalaryStructureBody = {
  name?: string;
  description?: string | null;
  prorationMethod?: 'calendar_days' | 'working_days' | 'fixed_30_days';
  isActive?: boolean;
  components?: SalaryStructureComponentBody[];
};

type RouteParams = {
  params: Promise<{
    structureId: string;
  }>;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdateSalaryStructureBody;
    const { structureId } = await params;
    const salaryStructure = await updateSalaryStructure(
      {
        tenantId: tenant.tenantId,
        structureId,
        name: body.name,
        description: body.description,
        prorationMethod: body.prorationMethod,
        isActive: body.isActive,
        components: body.components?.map((component, index) => ({
          salaryComponentId: component.salaryComponentId ?? '',
          amountOrPercent: component.amountOrPercent ?? 0,
          valueMode: component.valueMode ?? 'amount',
          sortOrder: component.sortOrder ?? index
        }))
      },
      session
    );

    return NextResponse.json({ salaryStructure });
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

    const { structureId } = await params;
    await deleteSalaryStructure(structureId, tenant.tenantId, session);

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
