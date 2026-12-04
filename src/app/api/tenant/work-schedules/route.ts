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
  fullDayMinimumMinutes?: number | null;
  halfDayMinimumMinutes?: number | null;
  startTime?: string | null;
  endTime?: string | null;
  breaks?: WorkScheduleDayBreakBody[];
};

type WorkScheduleDayBreakBody = {
  name?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  sortOrder?: number;
  autoApplyOnLogout?: boolean;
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

type CreateWorkScheduleBody = {
  name?: string;
  effectiveFrom?: string;
  timezone?: string;
  standardHoursPerDayMinutes?: number;
  fullDayMinimumMinutes?: number;
  halfDayMinimumMinutes?: number;
  scheduleType?: 'duration_based' | 'clock_based';
  lateMarkEnabled?: boolean;
  lateMarkGraceMinutes?: number | null;
  logoutGraceMinutes?: number;
  allowedLateMarksPerMonth?: number | null;
  lateMarkPenaltyMode?: 'lop' | 'lop_half_day' | null;
  isDefault?: boolean;
  days?: WorkScheduleDayBody[];
  occurrenceRules?: WorkScheduleOccurrenceRuleBody[];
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
                  fullDayMinimumMinutes: day.fullDayMinimumMinutes ?? null,
                  halfDayMinimumMinutes: day.halfDayMinimumMinutes ?? null,
                  startTime: day.startTime ?? null,
                  endTime: day.endTime ?? null,
                  breaks: Array.isArray(day.breaks)
                    ? day.breaks.flatMap((workBreak, index) =>
                        workBreak.name && workBreak.startTime && workBreak.endTime
                          ? [
                              {
                                name: workBreak.name,
                                startTime: workBreak.startTime,
                                endTime: workBreak.endTime,
                                durationMinutes: workBreak.durationMinutes,
                                sortOrder: workBreak.sortOrder ?? index,
                                autoApplyOnLogout: workBreak.autoApplyOnLogout ?? true
                              }
                            ]
                          : []
                      )
                    : []
                }
              ]
            : []
        )
      : [];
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
      : [];

    const workSchedule = await createWorkSchedule(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        effectiveFrom: body.effectiveFrom ?? new Date().toISOString(),
        timezone: body.timezone ?? 'Asia/Kolkata',
        standardHoursPerDayMinutes: body.standardHoursPerDayMinutes ?? 480,
        fullDayMinimumMinutes: body.fullDayMinimumMinutes,
        halfDayMinimumMinutes: body.halfDayMinimumMinutes,
        scheduleType: body.scheduleType ?? 'duration_based',
        lateMarkEnabled: body.lateMarkEnabled,
        lateMarkGraceMinutes: body.lateMarkGraceMinutes,
        logoutGraceMinutes: body.logoutGraceMinutes,
        allowedLateMarksPerMonth: body.allowedLateMarksPerMonth,
        lateMarkPenaltyMode: body.lateMarkPenaltyMode,
        isDefault: body.isDefault ?? false,
        days,
        occurrenceRules
      },
      session
    );

    return NextResponse.json({ workSchedule }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
