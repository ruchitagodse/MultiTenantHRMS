import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createWorkScheduleAssignment,
  listWorkScheduleAssignments
} from '@/modules/work-schedules';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateAssignmentBody = {
  workScheduleId?: string;
  assigneeType?: 'employee' | 'department' | 'office' | 'tenant';
  assigneeId?: string | null;
  effectiveFrom?: string;
  effectiveTo?: string | null;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const assigneeType = request.nextUrl.searchParams.get('assigneeType');
    const assigneeId = request.nextUrl.searchParams.get('assigneeId');
    const activeOn = request.nextUrl.searchParams.get('activeOn') ?? new Date().toISOString();

    const assignments = await listWorkScheduleAssignments(
      {
        tenantId: tenant.tenantId,
        assigneeType:
          assigneeType === 'employee' ||
          assigneeType === 'department' ||
          assigneeType === 'office' ||
          assigneeType === 'tenant'
            ? assigneeType
            : undefined,
        assigneeId: assigneeId ?? undefined,
        activeOn
      },
      session
    );

    return NextResponse.json({ assignments });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateAssignmentBody;
    const assignment = await createWorkScheduleAssignment(
      {
        tenantId: tenant.tenantId,
        workScheduleId: body.workScheduleId ?? '',
        assigneeType: body.assigneeType ?? 'employee',
        assigneeId: body.assigneeId ?? null,
        effectiveFrom: body.effectiveFrom ?? new Date().toISOString(),
        effectiveTo: body.effectiveTo ?? null
      },
      session
    );

    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
