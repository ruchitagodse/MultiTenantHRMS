import { NextRequest, NextResponse } from 'next/server';
import type { CelebrationAssetType } from '@prisma/client';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  removeTenantCelebrationAsset,
  uploadTenantCelebrationAsset
} from '@/modules/birthdays';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const parseAssetType = (value: FormDataEntryValue | string | null): CelebrationAssetType => {
  if (value === 'birthday_card' || value === 'work_anniversary_card') {
    return value;
  }

  throw new ValidationError('Celebration card type is required');
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const formData = await request.formData();
    const employeeIdValue = formData.get('employeeId');
    const employeeId = typeof employeeIdValue === 'string' ? employeeIdValue.trim() : '';
    const file = formData.get('file');

    if (!employeeId) {
      throw new ValidationError('Employee is required');
    }

    if (!(file instanceof File)) {
      throw new ValidationError('Celebration card image is required');
    }

    const readiness = await uploadTenantCelebrationAsset(
      {
        tenantId: session.tenantId,
        employeeId,
        assetType: parseAssetType(formData.get('assetType')),
        file
      },
      session
    );

    return NextResponse.json({
      readiness
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const body = (await request.json().catch(() => null)) as {
      employeeId?: unknown;
      assetType?: unknown;
    } | null;
    const employeeId = typeof body?.employeeId === 'string' ? body.employeeId.trim() : '';

    if (!employeeId) {
      throw new ValidationError('Employee is required');
    }

    const readiness = await removeTenantCelebrationAsset(
      {
        tenantId: session.tenantId,
        employeeId,
        assetType: parseAssetType(
          typeof body?.assetType === 'string' ? body.assetType : null
        )
      },
      session
    );

    return NextResponse.json({
      readiness
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
