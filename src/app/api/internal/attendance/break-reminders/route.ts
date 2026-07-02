import { NextRequest, NextResponse } from 'next/server';
import { runAttendanceBreakReminderJob } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

export async function POST(request: NextRequest) {
  try {
    assertInternalSchedulerRequest(request);

    const result = await runAttendanceBreakReminderJob();

    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
