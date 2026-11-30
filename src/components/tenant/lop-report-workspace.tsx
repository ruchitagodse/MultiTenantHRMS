'use client';

import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { LopReportSendButton } from '@/components/tenant/lop-report-send-button';
import { LopReportHistoryButton } from '@/components/tenant/lop-report-history-button';

export function LopReportWorkspace({ month }: { month: string }) {
  return <div className="space-y-4"><PageHeader label="Attendance" title="LOP" subtitle="Send monthly loss-of-pay reports and review delivery history." /><SectionCard title="LOP delivery" description="Preview and send the selected month’s reporting-manager emails." actions={<div className="flex flex-wrap gap-3"><LopReportSendButton month={month} /><LopReportHistoryButton /></div>}><p className="text-sm text-[color:var(--text-muted)]">Manager previews and history load only when you open their respective actions.</p></SectionCard></div>;
}
