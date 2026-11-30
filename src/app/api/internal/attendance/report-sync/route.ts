import { NextRequest, NextResponse } from 'next/server';
import { runAttendanceReportSyncJob } from '@/modules/attendance/attendance-report-sync-job.service';
import { toErrorResponse } from '@/shared/http/error-response';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

// The job stops starting new syncs after 45 seconds, so one slow night still ends inside this limit.
export const maxDuration = 60;

const handleRequest = async (request: NextRequest) => {
  try {
    assertInternalSchedulerRequest(request);
    return NextResponse.json({ result: await runAttendanceReportSyncJob() });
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
