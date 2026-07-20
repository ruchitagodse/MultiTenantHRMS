import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { capturePayrollInput, deletePayrollInput } from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreatePayrollInputBody = {
  payrollPeriodId?: string;
  employeeId?: string;
  inputType?: string;
  amountOrValue?: number;
  notes?: string | null;
};

type DeletePayrollInputBody = {
  payrollPeriodId?: string;
  employeeId?: string;
  inputType?: string;
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreatePayrollInputBody;
    const payrollInput = await capturePayrollInput(
      {
        tenantId: tenant.tenantId,
        payrollPeriodId: body.payrollPeriodId ?? '',
        employeeId: body.employeeId ?? '',
        inputType: body.inputType ?? '',
        amountOrValue: body.amountOrValue ?? 0,
        notes: body.notes ?? null
      },
      session
    );

    return NextResponse.json({ payrollInput }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as DeletePayrollInputBody;
    const result = await deletePayrollInput(
      {
        tenantId: tenant.tenantId,
        payrollPeriodId: body.payrollPeriodId ?? '',
        employeeId: body.employeeId ?? '',
        inputType: body.inputType ?? ''
      },
      session
    );

    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
