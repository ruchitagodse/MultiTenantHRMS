import { AttendanceCorrectionReviewWorkspace } from '@/components/attendance/attendance-correction-review-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listReviewableAttendanceCorrectionRequests } from '@/modules/attendance';

export default async function TenantAttendanceCorrectionsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const correctionRequests = await listReviewableAttendanceCorrectionRequests(session, {
    status: 'all'
  });

  return (
    <AttendanceCorrectionReviewWorkspace
      initialRequests={correctionRequests}
      title="Attendance correction requests"
      subtitle="Review employee correction requests, compare existing and requested attendance, and approve or decline with an audit trail."
    />
  );
}
