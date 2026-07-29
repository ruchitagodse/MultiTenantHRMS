import { NextRequest, NextResponse } from 'next/server';
import { runHireFinanceNotificationJob } from '@/modules/hire';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

const handleRequest = async (request: NextRequest) => {
  try {
    assertInternalSchedulerRequest(request);

    const result = await runHireFinanceNotificationJob();

    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
};

export async function GET(request: NextRequest) {
  return handleRequest(request);
}

export async function POST(request: NextRequest) {
  return handleRequest(request);
}
