import { NextRequest, NextResponse } from 'next/server';
import { runPerformanceReviewLifecycleJob } from '@/modules/performance-settings';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

export async function POST(request: NextRequest) {
  try {
    assertInternalSchedulerRequest(request);

    const result = await runPerformanceReviewLifecycleJob();

    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
