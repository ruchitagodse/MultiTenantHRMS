'use client';

import { useEffect, useState } from 'react';

type SettingsResponse = {
  configured: boolean;
  timezone: string;
  settings: { automaticDeliveryEnabled: boolean; sendDayOfMonth: number | null; sendOnMonthEnd: boolean; updatedAt: string; updatedBy: { displayName: string | null; email: string } | null } | null;
  nextDueDate: string | null;
  lastScheduledRun: { status: string; startedAt: string; finishedAt: string | null } | null;
};
type Run = { id: string; periodYear: number; periodMonth: number; triggerType: string; recipientMode: string; status: string; recipientsTotal: number; recipientsSent: number; recipientsFailed: number; recipientsSkipped: number; startedAt: string; finishedAt: string | null };
type RunsResponse = { runs: Run[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };

const formatOrdinalDay = (day: number) => {
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? 'th' : day % 10 === 1 ? 'st' : day % 10 === 2 ? 'nd' : day % 10 === 3 ? 'rd' : 'th';
  return `${day}${suffix}`;
};
const formatDateTime = (value: string | null, timeZone?: string) => value ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone }) : '—';
const formatDate = (value: string | null) => {
  if (!value) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const formatStatus = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export function LopReportSettingsPanel({ localSchedulerWindow }: { localSchedulerWindow?: string }) {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [automaticDelivery, setAutomaticDelivery] = useState(false);
  const [sendDay, setSendDay] = useState('1');
  const [sendOnMonthEnd, setSendOnMonthEnd] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<RunsResponse | null>(null);
  const [runPage, setRunPage] = useState(1);
  const [runQuery, setRunQuery] = useState('');
  const [runStatus, setRunStatus] = useState('');
  const [runsLoading, setRunsLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/tenant/attendance/lop-report/settings', { credentials: 'include' });
      const next = await response.json().catch(() => null) as SettingsResponse | { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(next && 'error' in next ? next.error?.message ?? 'Unable to load LOP settings' : 'Unable to load LOP settings');
      const settings = next as SettingsResponse;
      setData(settings);
      if (settings.settings) {
        setAutomaticDelivery(settings.settings.automaticDeliveryEnabled);
        setSendOnMonthEnd(settings.settings.sendOnMonthEnd);
        setSendDay(settings.settings.sendDayOfMonth ? String(settings.settings.sendDayOfMonth) : '1');
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load LOP settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadRuns = async () => {
      setRunsLoading(true);
      try {
        const params = new URLSearchParams({ page: String(runPage), pageSize: '10' });
        if (runQuery.trim()) params.set('query', runQuery.trim());
        if (runStatus) params.set('status', runStatus);
        const response = await fetch(`/api/tenant/attendance/lop-report/history?${params}`, { credentials: 'include', signal: controller.signal });
        if (!response.ok) throw new Error('Unable to load report runs');
        setRuns(await response.json() as RunsResponse);
      } catch (loadError) {
        if (!(loadError instanceof DOMException && loadError.name === 'AbortError')) setError(loadError instanceof Error ? loadError.message : 'Unable to load report runs');
      } finally { setRunsLoading(false); }
    };
    void loadRuns();
    return () => controller.abort();
  }, [runPage, runQuery, runStatus]);

  const beginEdit = () => {
    if (!data?.settings) {
      setAutomaticDelivery(false);
      setSendDay('1');
    }
    setError(null);
    setEditing(true);
  };

  const cancelEdit = () => {
    if (data?.settings) {
      setAutomaticDelivery(data.settings.automaticDeliveryEnabled);
      setSendOnMonthEnd(data.settings.sendOnMonthEnd);
      setSendDay(data.settings.sendDayOfMonth ? String(data.settings.sendDayOfMonth) : '1');
    }
    setError(null);
    setEditing(false);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/tenant/attendance/lop-report/settings', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ automaticDeliveryEnabled: automaticDelivery, sendDayOfMonth: sendOnMonthEnd ? null : Number(sendDay), sendOnMonthEnd }) });
      const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(body?.error?.message ?? 'Unable to save LOP settings');
      await load();
      setEditing(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save LOP settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="surface-card p-5 text-sm text-[color:var(--text-muted)]">Loading LOP settings…</div>;

  if (editing) return (
    <div className="surface-card max-w-3xl p-5 sm:p-6">
      <p className="section-label">Edit LOP report settings</p>
      <h2 className="mt-2 text-xl font-semibold text-slate-900">Automatic delivery</h2>
      <p className="mt-2 text-sm text-[color:var(--text-muted)]">Changes are applied only after you select Save.</p>
      <div className="mt-6 space-y-5">
        <div className="flex items-center justify-between rounded-2xl border border-[color:var(--border)] px-4 py-4"><div><p className="font-semibold text-slate-900">Automatic LOP report delivery</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">{automaticDelivery ? 'The daily scheduler may send reports.' : 'The daily scheduler will not send reports.'}</p></div><button type="button" role="switch" aria-checked={automaticDelivery} aria-label="Enable automatic LOP report delivery" onClick={() => { setAutomaticDelivery((current) => !current); }} className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${automaticDelivery ? 'bg-[color:var(--brand)]' : 'bg-slate-300'}`}><span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${automaticDelivery ? 'translate-x-5' : 'translate-x-1'}`} /></button></div>
        <label className="grid gap-2 text-sm font-semibold text-slate-900">Send day<select value={sendOnMonthEnd ? 'month-end' : sendDay} onChange={(event) => { if (event.target.value === 'month-end') { setSendOnMonthEnd(true); } else { setSendOnMonthEnd(false); setSendDay(event.target.value); } }} disabled={!automaticDelivery} className="control-input w-full"><option value="month-end">End of the month</option>{Array.from({ length: 27 }, (_, index) => index + 1).map((day) => <option key={day} value={String(day)}>{formatOrdinalDay(day)}</option>)}</select><span className="text-xs font-normal text-[color:var(--text-muted)]">A later send day suits tenants whose corrections and leave approvals are still being completed at the start of the month.</span></label>
        {!automaticDelivery ? <p className="text-xs text-[color:var(--text-muted)]">The send day is disabled while automatic delivery is Off.</p> : null}
      </div>
      {error ? <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
      <div className="mt-6 flex flex-wrap gap-3"><button type="button" className="btn-primary" disabled={saving} onClick={() => { void save(); }}>{saving ? 'Saving…' : 'Save'}</button><button type="button" className="btn-secondary" disabled={saving} onClick={cancelEdit}>Cancel</button></div>
    </div>
  );

  const settings = data?.settings;
  return (
    <div className="surface-card max-w-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="section-label">LOP report</p><h2 className="mt-2 text-xl font-semibold text-slate-900">Automatic delivery</h2><p className="mt-2 text-sm text-[color:var(--text-muted)]">Automatically email reporting managers the previous month’s report.</p></div><button type="button" className="btn-secondary" onClick={beginEdit}>Edit</button></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[color:var(--border)] p-4"><p className="section-label">State</p><p className="mt-2 text-lg font-semibold text-slate-900">{!data?.configured ? 'Not set' : settings?.automaticDeliveryEnabled ? 'On' : 'Off'}</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">{!data?.configured ? 'Select Edit to configure automatic delivery.' : settings?.automaticDeliveryEnabled ? settings.sendOnMonthEnd ? 'Sends on the end of every month.' : `Sends on the ${formatOrdinalDay(settings.sendDayOfMonth ?? 1)} of every month.` : 'Automatic delivery is disabled.'}</p></div>
        <div className="rounded-2xl border border-[color:var(--border)] p-4"><p className="section-label">Next due date</p><p className="mt-2 text-lg font-semibold text-slate-900">{data?.nextDueDate ? formatDate(data.nextDueDate) : '—'}</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">Tenant timezone: {data?.timezone}</p></div>
        <div className="rounded-2xl border border-[color:var(--border)] p-4"><p className="section-label">Processing time</p><p className="mt-2 text-lg font-semibold text-slate-900">{localSchedulerWindow ?? '—'}</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">Daily scheduler time in the tenant’s local timezone.</p></div>
        <div className="rounded-2xl border border-[color:var(--border)] p-4"><p className="section-label">Last changed</p><p className="mt-2 text-sm font-semibold text-slate-900">{settings ? formatDateTime(settings.updatedAt, data?.timezone) : '—'}</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">{settings?.updatedBy?.displayName ?? settings?.updatedBy?.email ?? 'No saved change'}</p></div>
      </div>
      <div className="mt-5 space-y-2 rounded-2xl bg-slate-50 px-4 py-4 text-sm text-slate-700"><p>The report sent is always the previous month’s report.</p><p>{settings?.sendOnMonthEnd ? 'A failed end-of-month send is not retried automatically; missing managers are sent manually.' : 'A failed send is retried for up to 3 days after the send day, never past month end.'}</p></div>
      <div className="mt-5 rounded-2xl border border-[color:var(--border)] p-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="section-label">Report run history</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">Runs are loaded page by page from the server.</p></div><div className="flex flex-wrap gap-2"><input aria-label="Filter report runs" className="control-input w-52" placeholder="Filter runs" value={runQuery} onChange={(event) => { setRunPage(1); setRunQuery(event.target.value); }} /><select aria-label="Filter run status" className="control-input" value={runStatus} onChange={(event) => { setRunPage(1); setRunStatus(event.target.value); }}><option value="">All statuses</option><option value="completed">Completed</option><option value="completed_with_failures">Completed with failures</option><option value="failed">Failed</option><option value="running">Running</option></select></div></div>
        <div className="mt-4 overflow-x-auto">{runsLoading ? <p className="py-6 text-sm text-[color:var(--text-muted)]">Loading runs…</p> : runs?.runs.length ? <table className="min-w-full text-left text-sm"><thead><tr className="border-b border-[color:var(--border)] text-xs uppercase text-[color:var(--text-muted)]"><th className="px-3 py-2">Period</th><th className="px-3 py-2">Trigger</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Recipients</th><th className="px-3 py-2">Started</th><th className="px-3 py-2">Finished</th></tr></thead><tbody>{runs.runs.map((run) => <tr key={run.id} className="border-b border-[color:var(--border)] last:border-0"><td className="px-3 py-3 font-medium">{formatDate(`${run.periodYear}-${String(run.periodMonth).padStart(2, '0')}-01`)}</td><td className="px-3 py-3">{formatStatus(run.triggerType)}</td><td className="px-3 py-3">{formatStatus(run.status)}</td><td className="px-3 py-3">{run.recipientsSent}/{run.recipientsTotal} sent · {run.recipientsFailed} failed</td><td className="px-3 py-3 whitespace-nowrap">{formatDateTime(run.startedAt, data?.timezone)}</td><td className="px-3 py-3 whitespace-nowrap">{formatDateTime(run.finishedAt, data?.timezone)}</td></tr>)}</tbody></table> : <p className="py-6 text-sm text-[color:var(--text-muted)]">No matching report runs.</p>}</div>
        {runs?.pagination && runs.pagination.totalPages > 1 ? <div className="mt-4 flex items-center justify-between text-sm"><span>Page {runs.pagination.page} of {runs.pagination.totalPages} · {runs.pagination.total} runs</span><div className="flex gap-2"><button type="button" className="btn-secondary" disabled={runPage <= 1 || runsLoading} onClick={() => setRunPage((page) => page - 1)}>Previous</button><button type="button" className="btn-secondary" disabled={runPage >= runs.pagination.totalPages || runsLoading} onClick={() => setRunPage((page) => page + 1)}>Next</button></div></div> : null}
      </div>
      {error ? <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
    </div>
  );
}
