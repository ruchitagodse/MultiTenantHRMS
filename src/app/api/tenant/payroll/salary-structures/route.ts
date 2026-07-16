import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  createSalaryStructure,
  listSalaryStructures
} from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SalaryStructureComponentBody = {
  salaryComponentId?: string;
  amountOrPercent?: number;
  valueMode?: 'amount' | 'percent';
  sortOrder?: number;
};

type CreateSalaryStructureBody = {
  name?: string;
  description?: string | null;
  prorationMethod?: 'calendar_days' | 'working_days' | 'fixed_30_days';
  isActive?: boolean;
  components?: SalaryStructureComponentBody[];
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const salaryStructures = await listSalaryStructures(tenant.tenantId, session);
    return NextResponse.json({ salaryStructures });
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

    const body = (await request.json()) as CreateSalaryStructureBody;
    const salaryStructure = await createSalaryStructure(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        description: body.description ?? null,
        prorationMethod: body.prorationMethod ?? 'working_days',
        isActive: body.isActive ?? true,
        components: (body.components ?? []).map((component, index) => ({
          salaryComponentId: component.salaryComponentId ?? '',
          amountOrPercent: component.amountOrPercent ?? 0,
          valueMode: component.valueMode ?? 'amount',
          sortOrder: component.sortOrder ?? index
        }))
      },
      session
    );

    return NextResponse.json({ salaryStructure }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
