import { NextRequest, NextResponse } from 'next/server';
import { runAttendanceCheckoutReminderJob } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

export async function POST(request: NextRequest) {
  try {
    assertInternalSchedulerRequest(request);

    const result = await runAttendanceCheckoutReminderJob();

    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
