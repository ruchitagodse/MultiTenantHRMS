import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveWorkSchedule,
  getWorkScheduleById,
  restoreWorkSchedule,
  setDefaultWorkSchedule,
  updateWorkSchedule
} from '@/modules/work-schedules';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type WorkScheduleDayBody = {
  dayOfWeek?:
    | 'monday'
    | 'tuesday'
    | 'wednesday'
    | 'thursday'
    | 'friday'
    | 'saturday'
    | 'sunday';
  enabled?: boolean;
  dailyMinutes?: number | null;
  startTime?: string | null;
  endTime?: string | null;
};

type WorkScheduleOccurrenceRuleBody = {
  dayOfWeek?:
    | 'monday'
    | 'tuesday'
    | 'wednesday'
    | 'thursday'
    | 'friday'
    | 'saturday'
    | 'sunday';
  occurrenceNumber?: number;
  enabled?: boolean;
};

type UpdateWorkScheduleBody = {
  name?: string;
  effectiveFrom?: string;
  timezone?: string;
  standardHoursPerDayMinutes?: number;
  scheduleType?: 'duration_based' | 'clock_based';
  isDefault?: boolean;
  days?: WorkScheduleDayBody[];
  occurrenceRules?: WorkScheduleOccurrenceRuleBody[];
  action?: 'set_default' | 'restore';
};

type RouteContext = {
  params: Promise<{
    scheduleId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { scheduleId } = await context.params;
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const workSchedule = await getWorkScheduleById(scheduleId, tenant.tenantId, session);
    return NextResponse.json({ workSchedule });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { scheduleId } = await context.params;
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdateWorkScheduleBody;
    const days = Array.isArray(body.days)
      ? body.days.flatMap((day) =>
          day.dayOfWeek && typeof day.enabled === 'boolean'
            ? [
                {
                  dayOfWeek: day.dayOfWeek,
                  enabled: day.enabled,
                  dailyMinutes: day.dailyMinutes ?? null,
                  startTime: day.startTime ?? null,
                  endTime: day.endTime ?? null
                }
              ]
            : []
        )
      : undefined;
    const occurrenceRules = Array.isArray(body.occurrenceRules)
      ? body.occurrenceRules.flatMap((rule) =>
          rule.dayOfWeek && typeof rule.occurrenceNumber === 'number' && typeof rule.enabled === 'boolean'
            ? [
                {
                  dayOfWeek: rule.dayOfWeek,
                  occurrenceNumber: rule.occurrenceNumber,
                  enabled: rule.enabled
                }
              ]
            : []
        )
      : undefined;

    const workSchedule =
      body.action === 'set_default'
        ? await setDefaultWorkSchedule(scheduleId, tenant.tenantId, session)
        : body.action === 'restore'
          ? await restoreWorkSchedule(scheduleId, tenant.tenantId, session)
        : await updateWorkSchedule(
            {
              scheduleId,
              tenantId: tenant.tenantId,
              name: body.name,
              effectiveFrom: body.effectiveFrom,
              timezone: body.timezone,
              standardHoursPerDayMinutes: body.standardHoursPerDayMinutes,
              scheduleType: body.scheduleType,
              isDefault: body.isDefault,
              days
              ,
              occurrenceRules
            },
            session
          );

    return NextResponse.json({ workSchedule });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { scheduleId } = await context.params;
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const workSchedule = await archiveWorkSchedule(scheduleId, tenant.tenantId, session);
    return NextResponse.json({ workSchedule });
  } catch (error) {
    return toErrorResponse(error);
  }
}
