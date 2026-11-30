'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LopReportSendButton } from '@/components/tenant/lop-report-send-button';

type LopRun = {
  id: string;
  periodYear: number;
  periodMonth: number;
  triggerType: string;
  status: string;
  recipientsTotal: number;
  recipientsSent: number;
  recipientsFailed: number;
  recipientsSkipped: number;
  startedAt: string;
  finishedAt: string | null;
};

type LopSettings = {
  automaticDeliveryEnabled: boolean;
  sendDayOfMonth: number;
};

type LopRecipient = {
  id: string;
  managerEmployeeId: string;
  managerName: string;
  managerEmail: string;
  triggerType: string;
  status: string;
  attemptCount: number | null;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
};

type LopReportTabPanelProps = {
  month: string;
  monthLabel: string;
  hasSavedReport: boolean;
  outOfDate: boolean;
  lastSyncedAt: string | null;
};

const formatDateTime = (value: string | null) => value
  ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : 'Never';

const formatStatus = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const statusClass = (value: string) => value === 'completed'
  ? 'status-pill-success'
  : value === 'failed' || value === 'outcome_unknown'
    ? 'status-pill-danger'
    : 'status-pill-warning';

export function LopReportTabPanel({
  month,
  monthLabel,
  hasSavedReport,
  outOfDate,
  lastSyncedAt
}: LopReportTabPanelProps) {
  const router = useRouter();
  const [runs, setRuns] = useState<LopRun[] | null>(null);
  const [selectedRun, setSelectedRun] = useState<LopRun | null>(null);
  const [selectedRunLoading, setSelectedRunLoading] = useState(true);
  const [recipients, setRecipients] = useState<LopRecipient[] | null>(null);
  const [settings, setSettings] = useState<LopSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'overview' | 'send' | 'history'>('overview');

  const changeMonth = (nextMonth: string) => {
    if (!nextMonth || nextMonth === month) return;
    router.push(`/app/attendance/report?month=${encodeURIComponent(nextMonth)}&tab=lop`);
  };

  const periodRun = selectedRun;

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch('/api/tenant/attendance/lop-report/history', { credentials: 'include' }),
      fetch('/api/tenant/attendance/lop-report/settings', { credentials: 'include' })
    ]).then(async ([historyResponse, settingsResponse]) => {
      if (!historyResponse.ok || !settingsResponse.ok) throw new Error('Unable to load LOP delivery details');
      return Promise.all([historyResponse.json() as Promise<LopRun[]>, settingsResponse.json() as Promise<LopSettings>]);
    }).then(([nextRuns, nextSettings]) => {
      if (!active) return;
      setRuns(nextRuns);
      setSettings(nextSettings);
    }).catch((error) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load LOP delivery details');
    });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setSelectedRun(null);
    setSelectedRunLoading(true);
    void fetch(`/api/tenant/attendance/lop-report/history?month=${encodeURIComponent(month)}`, { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load the selected month delivery run');
        return response.json() as Promise<LopRun[]>;
      })
      .then((monthRuns) => {
        if (active) setSelectedRun(monthRuns[0] ?? null);
      })
      .catch((error) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load the selected month delivery run');
      })
      .finally(() => {
        if (active) setSelectedRunLoading(false);
      });

    return () => { active = false; };
  }, [month]);

  useEffect(() => {
    let active = true;
    if (!periodRun) {
      setRecipients(null);
      return () => { active = false; };
    }

    void fetch(`/api/tenant/attendance/lop-report/history?runId=${encodeURIComponent(periodRun.id)}`, { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load report recipients');
        return response.json() as Promise<LopRecipient[]>;
      })
      .then((nextRecipients) => {
        if (active) setRecipients(nextRecipients);
      })
      .catch((error) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load report recipients');
      });

    return () => { active = false; };
  }, [periodRun?.id]);

  const attendanceStatus = !hasSavedReport
    ? 'Report not saved'
    : outOfDate
      ? 'Needs sync'
      : 'Ready to send';

  return (
    <div id="attendance-lop-panel" role="tabpanel" className="space-y-4">
      <section className="surface-card p-5 sm:p-6">
        <p className="section-label">LOP reporting</p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">{monthLabel}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-muted)]">
              Review attendance readiness, prepare the manager reports, or inspect prior delivery runs.
            </p>
          </div>
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-[.1em] text-slate-500">
            Reporting month
            <input
              type="month"
              value={month}
              onChange={(event) => { changeMonth(event.target.value); }}
              className="control-input normal-case tracking-normal"
            />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="LOP report actions">
          {[
            ['overview', 'Overview'],
            ['send', 'Send report'],
            ['history', 'History']
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeSection === key}
              onClick={() => setActiveSection(key as 'overview' | 'send' | 'history')}
              className={`tab-button ${activeSection === key ? 'tab-button-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {activeSection === 'overview' ? <>
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="LOP delivery summary">
          <div className="surface-card p-5">
            <p className="section-label">Attendance report</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{attendanceStatus}</p>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              {hasSavedReport ? `Last synced ${formatDateTime(lastSyncedAt)}.` : 'Generate the saved report before sending LOP emails.'}
            </p>
          </div>
          <div className="surface-card p-5">
            <p className="section-label">Automatic delivery</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">
              {settings ? (settings.automaticDeliveryEnabled ? 'Enabled' : 'Disabled') : 'Loading…'}
            </p>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              {settings?.automaticDeliveryEnabled ? `Scheduled on day ${settings.sendDayOfMonth} of each month.` : 'Configure automatic delivery in the Settings tab.'}
            </p>
          </div>
          <div className="surface-card p-5">
            <p className="section-label">Latest delivery</p>
            {selectedRunLoading ? <p className="mt-3 text-lg font-semibold text-slate-900">Loading…</p> : periodRun ? <><span className={`mt-3 inline-flex ${statusClass(periodRun.status)}`}>{formatStatus(periodRun.status)}</span><p className="mt-2 text-sm text-[color:var(--text-muted)]">Started {formatDateTime(periodRun.startedAt)}.</p></> : <><p className="mt-3 text-lg font-semibold text-slate-900">Not sent yet</p><p className="mt-2 text-sm text-[color:var(--text-muted)]">No delivery run exists for this reporting period.</p></>}
          </div>
          <div className="surface-card p-5">
            <p className="section-label">Recipients</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">
              {periodRun ? `${periodRun.recipientsSent} sent of ${periodRun.recipientsTotal}` : '—'}
            </p>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              {periodRun ? `${periodRun.recipientsFailed} failed · ${periodRun.recipientsSkipped} skipped` : 'Counts appear after a delivery run.'}
            </p>
          </div>
        </section>
        <section className="surface-card p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Report recipients</h2>
          <p className="mt-2 text-sm text-[color:var(--text-muted)]">Recipients for the latest {monthLabel} delivery run.</p>
          <div className="mt-5 overflow-x-auto rounded-2xl border border-[color:var(--border)]">
            {periodRun && recipients === null ? <div className="px-4 py-8 text-center text-sm text-[color:var(--text-muted)]">Loading recipients…</div> : recipients?.length ? (
              <table className="min-w-[620px] w-full text-left text-sm">
                <thead className="border-b border-[color:var(--border)] bg-slate-50 text-[10px] font-bold uppercase tracking-[.1em] text-slate-500">
                  <tr><th className="px-4 py-3">Manager</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Delivery type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Attempts</th><th className="px-4 py-3">Sent at</th><th className="px-4 py-3">Notes</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recipients.map((recipient) => <tr key={recipient.id} className="hover:bg-slate-50"><td className="px-4 py-4 font-semibold text-slate-900">{recipient.managerName}</td><td className="px-4 py-4 text-slate-600">{recipient.managerEmail}</td><td className="px-4 py-4 text-slate-700">{formatStatus(recipient.triggerType)}</td><td className="px-4 py-4"><span className={statusClass(recipient.status)}>{formatStatus(recipient.status)}</span></td><td className="px-4 py-4 text-slate-600">{recipient.attemptCount ?? 0}</td><td className="px-4 py-4 text-slate-600">{formatDateTime(recipient.sentAt)}</td><td className="px-4 py-4 text-rose-700">{recipient.errorMessage ?? '—'}</td></tr>)}
                </tbody>
              </table>
            ) : <div className="px-4 py-8 text-center text-sm text-[color:var(--text-muted)]">{periodRun ? 'No recipient records for this delivery run.' : 'No delivery run exists for this reporting month.'}</div>}
          </div>
        </section>
      </> : null}

      {activeSection === 'send' ? (
        <section className="surface-card p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Prepare manager reports</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-muted)]">
            Open the preview to choose managers, inspect their team details, and confirm delivery.
          </p>
          <div className="mt-5"><LopReportSendButton month={month} /></div>
        </section>
      ) : null}

      {activeSection === 'history' ? (
        <section className="surface-card p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Delivery history</h2>
          <p className="mt-2 text-sm text-[color:var(--text-muted)]">The latest 30 manual and scheduled delivery runs for this tenant.</p>
          <div className="mt-5 overflow-x-auto rounded-2xl border border-[color:var(--border)]">
            {runs === null ? <div className="px-4 py-8 text-center text-sm text-[color:var(--text-muted)]">Loading delivery history…</div> : runs.length ? (
              <table className="min-w-[760px] w-full text-left text-sm">
                <thead className="border-b border-[color:var(--border)] bg-slate-50 text-[10px] font-bold uppercase tracking-[.1em] text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reporting month</th>
                    <th className="px-4 py-3">Delivery type</th>
                    <th className="px-4 py-3">Started</th>
                    <th className="px-4 py-3">Recipients</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {runs.map((run) => (
                    <tr key={run.id} className="hover:bg-slate-50">
                      <td className="px-4 py-4 font-semibold text-slate-900">{run.periodYear}-{String(run.periodMonth).padStart(2, '0')}</td>
                      <td className="px-4 py-4 text-slate-700">{formatStatus(run.triggerType)}</td>
                      <td className="px-4 py-4 text-slate-600">{formatDateTime(run.startedAt)}</td>
                      <td className="px-4 py-4 text-slate-600">{run.recipientsSent}/{run.recipientsTotal} sent <span className="text-xs">· {run.recipientsFailed} failed · {run.recipientsSkipped} skipped</span></td>
                      <td className="px-4 py-4"><span className={statusClass(run.status)}>{formatStatus(run.status)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <div className="px-4 py-8 text-center text-sm text-[color:var(--text-muted)]">No LOP delivery runs have been recorded yet.</div>}
          </div>
        </section>
      ) : null}

      {loadError ? <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</p> : null}
    </div>
  );
}
