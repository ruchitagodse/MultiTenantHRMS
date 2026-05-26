import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  listNotificationPreferences,
  upsertNotificationPreferences
} from '@/modules/notification-preferences';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdateNotificationPreferencesBody = {
  preferences?: Array<{
    category?: string;
    inAppEnabled?: boolean;
    emailEnabled?: boolean;
  }>;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const preferences = await listNotificationPreferences(tenant.tenantId, session);

    return NextResponse.json({ preferences });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdateNotificationPreferencesBody;
    const preferences = await upsertNotificationPreferences(
      {
        tenantId: tenant.tenantId,
        preferences: (body.preferences ?? []).map((preference) => ({
          category: preference.category ?? '',
          inAppEnabled: preference.inAppEnabled ?? true,
          emailEnabled: preference.emailEnabled ?? true
        }))
      },
      session
    );

    return NextResponse.json({ preferences });
  } catch (error) {
    return toErrorResponse(error);
  }
}
