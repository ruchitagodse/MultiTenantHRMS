import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createWorkSchedule,
  listWorkSchedules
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

type CreateWorkScheduleBody = {
  name?: string;
  effectiveFrom?: string;
  standardHoursPerDayMinutes?: number;
  scheduleType?: 'duration_based' | 'clock_based';
  isDefault?: boolean;
  days?: WorkScheduleDayBody[];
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

    const workSchedules = await listWorkSchedules(tenant.tenantId, session);

    return NextResponse.json({
      workSchedules
    });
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

    const body = (await request.json()) as CreateWorkScheduleBody;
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
      : [];

    const workSchedule = await createWorkSchedule(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        effectiveFrom: body.effectiveFrom ?? new Date().toISOString(),
        standardHoursPerDayMinutes: body.standardHoursPerDayMinutes ?? 480,
        scheduleType: body.scheduleType ?? 'duration_based',
        isDefault: body.isDefault ?? false,
        days
      },
      session
    );

    return NextResponse.json({ workSchedule }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
