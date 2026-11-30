import { NextRequest, NextResponse } from 'next/server';
import { runMonthlyLopReportJob } from '@/modules/lop-report';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

export const maxDuration = 60;

const handleRequest = async (request: NextRequest) => {
  try {
    assertInternalSchedulerRequest(request);
    return NextResponse.json({ result: await runMonthlyLopReportJob() });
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
