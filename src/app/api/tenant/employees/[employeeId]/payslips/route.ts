import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createEmployeePayslip, listEmployeePayslips } from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const payslips = await listEmployeePayslips(employeeId, tenant.tenantId, session);
    return NextResponse.json({ payslips });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as {
      payMonth: number;
      payYear: number;
      title: string;
      fileName?: string | null;
      fileUrl: string;
      visibleToEmployee?: boolean;
    };

    const payslip = await createEmployeePayslip(
      {
        tenantId: tenant.tenantId,
        employeeId,
        payMonth: body.payMonth,
        payYear: body.payYear,
        title: body.title,
        fileName: body.fileName,
        fileUrl: body.fileUrl,
        visibleToEmployee: body.visibleToEmployee
      },
      session
    );

    return NextResponse.json({ payslip });
  } catch (error) {
    return toErrorResponse(error);
  }
}
