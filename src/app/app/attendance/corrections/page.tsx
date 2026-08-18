import { AttendanceCorrectionReviewWorkspace } from '@/components/attendance/attendance-correction-review-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listReviewableAttendanceCorrectionRequests } from '@/modules/attendance';

type TenantAttendanceCorrectionsPageProps = {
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

export default async function TenantAttendanceCorrectionsPage({
  searchParams
}: TenantAttendanceCorrectionsPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const correctionData = await listReviewableAttendanceCorrectionRequests(session, {
    status: parseStatus(params.status),
    search: params.search,
    fromDate: params.fromDate,
    toDate: params.toDate,
    page: params.page ? Number(params.page) : 1,
    pageSize: params.pageSize ? Number(params.pageSize) : 25
  });

  return (
    <AttendanceCorrectionReviewWorkspace
      initialData={correctionData}
      title="Attendance correction requests"
      subtitle="Review employee correction requests, compare existing and requested attendance, and approve or decline with an audit trail."
    />
  );
}
