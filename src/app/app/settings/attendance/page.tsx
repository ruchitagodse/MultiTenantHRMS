import { AttendanceSettingsTabs } from '@/components/tenant/attendance-settings-tabs';
import { AttendanceReportSyncSettingsPanel } from '@/components/tenant/attendance-report-sync-settings-panel';
import { LopReportSettingsPanel } from '@/components/tenant/lop-report-settings-panel';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { LOP_REPORT_CRON_SCHEDULE } from '@/modules/lop-report';
import { getTenantSettings } from '@/modules/tenant-settings';

const getDailyCronWindow = (timeZone: string, schedule: string | null, now = new Date()) => {
  const [minuteText, hourText] = schedule?.split(/\s+/) ?? [];
  const minute = Number(minuteText);
  const hour = Number(hourText);
  if (!Number.isInteger(minute) || !Number.isInteger(hour)) return 'Unavailable';
  const start = new Date(now);
  start.setUTCHours(hour, minute, 0, 0);
  if (start <= now) start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start.getTime() + 59 * 60 * 1000 + 59 * 1000);
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  });
  return `${format.format(start)} – ${format.format(end)}`;
};

export default async function TenantSettingsAttendancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const settings = await getTenantSettings(session.tenantId, session);
  const localSchedulerWindow = getDailyCronWindow(settings.defaultTimezone, LOP_REPORT_CRON_SCHEDULE);

  return (
    <TenantSettingsWorkspace
      currentKey="attendance"
      title="Attendance"
      subtitle="Configure and monitor scheduled attendance jobs for your tenant."
      showSectionIntro={false}
    >
      <AttendanceSettingsTabs
        lopReportPanel={
          <LopReportSettingsPanel
            localSchedulerWindow={localSchedulerWindow}
          />
        }
        reportSyncPanel={<AttendanceReportSyncSettingsPanel />}
      />
    </TenantSettingsWorkspace>
  );
}
