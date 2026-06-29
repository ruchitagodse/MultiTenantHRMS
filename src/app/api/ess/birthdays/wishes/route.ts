import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { sendBirthdayWish } from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

type SendBirthdayWishBody = {
  recipientEmployeeId?: string;
  celebrationType?: 'birthday' | 'work_anniversary';
  message?: string;
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const body = (await request.json()) as SendBirthdayWishBody;

    const wish = await sendBirthdayWish(
      {
        tenantId: session.tenantId,
        recipientEmployeeId: body.recipientEmployeeId ?? '',
        celebrationType: body.celebrationType ?? 'birthday',
        message: body.message ?? ''
      },
      session
    );

    return NextResponse.json({
      wish
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
