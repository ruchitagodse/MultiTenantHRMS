import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import {
  getTenantSettings,
  upsertTenantSettings
} from '@/modules/tenant-settings';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type UpsertTenantSettingsBody = {
  legalCompanyName?: string;
  industryType?: string;
  companySize?: string;
  registeredAddress?: string;
  adminMobileNumber?: string;
  brandingName?: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  panNumber?: string | null;
  gstNumber?: string | null;
  defaultTimezone?: string;
};

const toOptionalString = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
};

const toOptionalNullableString = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const settings = await getTenantSettings(tenant.tenantId, session);

    return NextResponse.json({
      settings
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpsertTenantSettingsBody;
    const settings = await upsertTenantSettings(
      {
        tenantId: tenant.tenantId,
        legalCompanyName: toOptionalString(body.legalCompanyName),
        industryType: toOptionalString(body.industryType),
        companySize: toOptionalString(body.companySize),
        registeredAddress: toOptionalString(body.registeredAddress),
        adminMobileNumber: toOptionalString(body.adminMobileNumber),
        brandingName: toOptionalString(body.brandingName),
        logoUrl: toOptionalNullableString(body.logoUrl),
        primaryColor: toOptionalNullableString(body.primaryColor),
        secondaryColor: toOptionalNullableString(body.secondaryColor),
        panNumber: toOptionalNullableString(body.panNumber),
        gstNumber: toOptionalNullableString(body.gstNumber),
        defaultTimezone: toOptionalString(body.defaultTimezone) ?? 'Asia/Calcutta'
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
