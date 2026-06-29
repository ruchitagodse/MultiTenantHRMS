import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  getBirthdaySettings,
  updateBirthdaySettings
} from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

type BirthdaySettingsBody = {
  birthdayFeatureEnabled?: boolean;
  birthdayEmployeeVisibility?: 'hidden' | 'name_day_month' | 'name_day_month_department_office';
  birthdayHrVisibilityEnabled?: boolean;
  birthdayUpcomingDays?: number;
  birthdayInAppNotificationsEnabled?: boolean;
  birthdayEmailGreetingsEnabled?: boolean;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const settings = await getBirthdaySettings(session.tenantId, session);

    return NextResponse.json({
      settings
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const body = (await request.json()) as BirthdaySettingsBody;
    const settings = await updateBirthdaySettings(
      {
        tenantId: session.tenantId,
        birthdayFeatureEnabled: body.birthdayFeatureEnabled ?? true,
        birthdayEmployeeVisibility:
          body.birthdayEmployeeVisibility ?? 'name_day_month_department_office',
        birthdayHrVisibilityEnabled: body.birthdayHrVisibilityEnabled ?? true,
        birthdayUpcomingDays: body.birthdayUpcomingDays ?? 30,
        birthdayInAppNotificationsEnabled:
          body.birthdayInAppNotificationsEnabled ?? false,
        birthdayEmailGreetingsEnabled: body.birthdayEmailGreetingsEnabled ?? false
      },
      session
    );

    return NextResponse.json({
      settings
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
