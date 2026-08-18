import { AttendanceCorrectionReviewWorkspace } from '@/components/attendance/attendance-correction-review-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listReviewableAttendanceCorrectionRequests } from '@/modules/attendance';

type EssTeamAttendanceCorrectionsPageProps = {
  searchParams?: Promise<{
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    page?: string;
    pageSize?: string;
  }>;
};

const parseStatus = (value?: string) =>
  value === 'approved' || value === 'rejected' || value === 'all' ? value : 'pending';

export default async function EssTeamAttendanceCorrectionsPage({
  searchParams
}: EssTeamAttendanceCorrectionsPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const correctionRequests = await listReviewableAttendanceCorrectionRequests(session, {
    status: parseStatus(params.status),
    search: params.search,
    fromDate: params.fromDate,
    toDate: params.toDate,
    page: params.page ? Number(params.page) : 1,
    pageSize: params.pageSize ? Number(params.pageSize) : 25
  });

  return (
    <AttendanceCorrectionReviewWorkspace
      initialData={correctionRequests}
      title="Team attendance correction requests"
      subtitle="Review correction requests from your direct reports and approve or decline them with remarks."
    />
  );
}
