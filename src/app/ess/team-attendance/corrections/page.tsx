import { AttendanceCorrectionReviewWorkspace } from '@/components/attendance/attendance-correction-review-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listReviewableAttendanceCorrectionRequests } from '@/modules/attendance';

export default async function EssTeamAttendanceCorrectionsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const correctionRequests = await listReviewableAttendanceCorrectionRequests(session, {
    status: 'all'
  });

  return (
    <AttendanceCorrectionReviewWorkspace
      initialRequests={correctionRequests}
      title="Team attendance correction requests"
      subtitle="Review correction requests from your direct reports and approve or decline them with remarks."
    />
  );
}
