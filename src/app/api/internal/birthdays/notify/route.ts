import { NextRequest, NextResponse } from 'next/server';
import { runBirthdayNotificationJob } from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

export async function POST(request: NextRequest) {
  try {
    assertInternalSchedulerRequest(request);

    const result = await runBirthdayNotificationJob();

    return NextResponse.json({
      result
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
