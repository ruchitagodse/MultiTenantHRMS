import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import {
  getTenantHireNotificationSettings,
  upsertTenantHireNotificationSettings,
  type HireNotificationSettings
} from '@/modules/tenant-settings';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type Body = {
  firstSubmissionSlaDays?: number;
  firstSubmissionEscalationDays?: number;
  offerExpiryReminderDays?: number[];
  joiningReminderDays?: number[];
  contractEndReminderDays?: number[];
  conversionWindowReminderDays?: number[];
  invoiceOverdueEscalationDays?: number;
};

const toNumberArray = (values: unknown) =>
  Array.isArray(values) ? values.map((value) => Number(value)) : [];

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const settings = await getTenantHireNotificationSettings(tenant.tenantId, session);
    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as Body;
    const settings = await upsertTenantHireNotificationSettings(
      {
        tenantId: tenant.tenantId,
        hireNotificationSettings: {
          firstSubmissionSlaDays: Number(body.firstSubmissionSlaDays),
          firstSubmissionEscalationDays: Number(body.firstSubmissionEscalationDays),
          offerExpiryReminderDays: toNumberArray(body.offerExpiryReminderDays),
          joiningReminderDays: toNumberArray(body.joiningReminderDays),
          contractEndReminderDays: toNumberArray(body.contractEndReminderDays),
          conversionWindowReminderDays: toNumberArray(body.conversionWindowReminderDays),
          invoiceOverdueEscalationDays: Number(body.invoiceOverdueEscalationDays)
        } satisfies HireNotificationSettings
      },
      session
    );

    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
