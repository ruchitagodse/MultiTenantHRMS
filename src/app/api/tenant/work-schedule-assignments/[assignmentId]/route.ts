import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  endWorkScheduleAssignment,
  updateWorkScheduleAssignment
} from '@/modules/work-schedules';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdateAssignmentBody = {
  workScheduleId?: string;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  action?: 'end';
};

type RouteContext = {
  params: Promise<{
    assignmentId: string;
  }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assignmentId } = await context.params;
    const body = (await request.json()) as UpdateAssignmentBody;
    const assignment =
      body.action === 'end'
        ? await endWorkScheduleAssignment(
            {
              assignmentId,
              tenantId: tenant.tenantId,
              effectiveTo: body.effectiveTo ?? new Date().toISOString()
            },
            session
          )
        : await updateWorkScheduleAssignment(
            {
              assignmentId,
              tenantId: tenant.tenantId,
              workScheduleId: body.workScheduleId,
              effectiveFrom: body.effectiveFrom,
              effectiveTo: body.effectiveTo
            },
            session
          );

    return NextResponse.json({ assignment });
  } catch (error) {
    return toErrorResponse(error);
  }
}
