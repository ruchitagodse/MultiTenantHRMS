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
import {
  DISPLAY_DATE_FORMATS,
  DISPLAY_TIME_FORMATS,
  type DisplayDateFormat,
  type DisplayTimeFormat
} from '@/shared/config/date-display';

type UpsertTenantSettingsBody = {
  legalCompanyName?: string;
  industryType?: string;
  companySize?: string;
  registeredAddress?: string;
  officeAddressStreetName?: string | null;
  officeAddressLandmark?: string | null;
  officeAddressCity?: string | null;
  officeAddressState?: string | null;
  officeAddressPostalCode?: string | null;
  officeAddressCountry?: string | null;
  commuteAddressStreetName?: string | null;
  commuteAddressLandmark?: string | null;
  commuteAddressCity?: string | null;
  commuteAddressState?: string | null;
  commuteAddressPostalCode?: string | null;
  commuteAddressCountry?: string | null;
  commuteAddressSameAsOffice?: boolean;
  adminMobileNumber?: string;
  brandingName?: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  panNumber?: string | null;
  gstNumber?: string | null;
  defaultTimezone?: string;
  dateFormat?: string;
  timeFormat?: string;
  timeLogEditRestrictionEnabled?: boolean;
  timeLogEditWindowDays?: number;
};

const toOptionalString = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
};

const toOptionalNullableString = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
};

const toDisplayDateFormat = (value: string | undefined): DisplayDateFormat => {
  const normalized = toOptionalString(value);
  return DISPLAY_DATE_FORMATS.includes(normalized as DisplayDateFormat)
    ? (normalized as DisplayDateFormat)
    : 'dd-mm-yyyy';
};

const toDisplayTimeFormat = (value: string | undefined): DisplayTimeFormat => {
  const normalized = toOptionalString(value);
  return DISPLAY_TIME_FORMATS.includes(normalized as DisplayTimeFormat)
    ? (normalized as DisplayTimeFormat)
    : '12h';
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
        officeAddressStreetName: toOptionalNullableString(body.officeAddressStreetName),
        officeAddressLandmark: toOptionalNullableString(body.officeAddressLandmark),
        officeAddressCity: toOptionalNullableString(body.officeAddressCity),
        officeAddressState: toOptionalNullableString(body.officeAddressState),
        officeAddressPostalCode: toOptionalNullableString(body.officeAddressPostalCode),
        officeAddressCountry: toOptionalNullableString(body.officeAddressCountry),
        commuteAddressStreetName: toOptionalNullableString(body.commuteAddressStreetName),
        commuteAddressLandmark: toOptionalNullableString(body.commuteAddressLandmark),
        commuteAddressCity: toOptionalNullableString(body.commuteAddressCity),
        commuteAddressState: toOptionalNullableString(body.commuteAddressState),
        commuteAddressPostalCode: toOptionalNullableString(body.commuteAddressPostalCode),
        commuteAddressCountry: toOptionalNullableString(body.commuteAddressCountry),
        commuteAddressSameAsOffice: body.commuteAddressSameAsOffice ?? true,
        adminMobileNumber: toOptionalString(body.adminMobileNumber),
        brandingName: toOptionalString(body.brandingName),
        logoUrl: toOptionalNullableString(body.logoUrl),
        primaryColor: toOptionalNullableString(body.primaryColor),
        secondaryColor: toOptionalNullableString(body.secondaryColor),
        panNumber: toOptionalNullableString(body.panNumber),
        gstNumber: toOptionalNullableString(body.gstNumber),
        defaultTimezone: toOptionalString(body.defaultTimezone) ?? 'Asia/Calcutta',
        dateFormat: toDisplayDateFormat(body.dateFormat),
        timeFormat: toDisplayTimeFormat(body.timeFormat),
        timeLogEditRestrictionEnabled: body.timeLogEditRestrictionEnabled,
        timeLogEditWindowDays: body.timeLogEditWindowDays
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
