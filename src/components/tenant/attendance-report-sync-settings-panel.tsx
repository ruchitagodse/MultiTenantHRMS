'use client';

import { useEffect, useState } from 'react';

type SyncStatusResponse = {
  timezone: string;
  months: Array<{
    month: string;
    status: string | null;
    message: string | null;
    source: string | null;
    attemptedAt: string | null;
    lastSyncedAt: string | null;
  }>;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

const STATUS_LABELS: Record<string, string> = {
  synced: 'Updated',
  up_to_date: 'Already up to date',
  skipped: 'Skipped',
  failed: 'Failed'
};

const formatMonth = (value: string) => {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1, 12)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

const formatDateTime = (value: string | null, timeZone: string) =>
  value
    ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short' })
    : 'Never';

export function AttendanceReportSyncSettingsPanel() {
  const [data, setData] = useState<SyncStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: '10' });
        if (query.trim()) params.set('query', query.trim());
        if (status) params.set('status', status);
        const response = await fetch(`/api/tenant/attendance/report/sync-status?${params}`, { credentials: 'include' });
        const body = await response.json().catch(() => null) as SyncStatusResponse | { error?: { message?: string } } | null;
        if (!response.ok) {
          throw new Error(body && 'error' in body ? body.error?.message ?? 'Unable to load the sync status' : 'Unable to load the sync status');
        }
        setData(body as SyncStatusResponse);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load the sync status');
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [page, query, status]);

  return (
    <div className="surface-card p-5 sm:p-6">
      <div>
        <p className="section-label">Scheduled attendance job</p>
        <h2 className="mt-2 text-xl font-semibold text-slate-900">Attendance report sync</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[color:var(--text-muted)]">
          The saved attendance report is updated automatically every morning, up to yesterday. There is nothing to
          switch on or configure. This shows what happened the last time it ran for each month.
        </p>
      </div>

      {error ? <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

      {loading ? (
        <p className="mt-5 text-sm text-[color:var(--text-muted)]">Loading…</p>
      ) : data && data.months.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-8 text-center">
          <p className="font-semibold text-slate-900">The automatic sync has not run yet</p>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-muted)]">
            The first result appears here after the next morning run.
          </p>
        </div>
      ) : data ? (
        <div className="mt-5">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="section-label">Sync run history</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">Each page is fetched from the server.</p></div><div className="flex flex-wrap gap-2"><input aria-label="Filter sync runs" className="control-input w-52" placeholder="Filter sync runs" value={query} onChange={(event) => { setPage(1); setQuery(event.target.value); }} /><select aria-label="Filter sync status" className="control-input" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="">All statuses</option><option value="synced">Updated</option><option value="up_to_date">Already up to date</option><option value="skipped">Skipped</option><option value="failed">Failed</option></select></div></div>
          <div className="mt-4 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-[color:var(--border)] text-xs uppercase text-[color:var(--text-muted)]"><th className="px-3 py-2">Month</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Source</th><th className="px-3 py-2">Attempted</th><th className="px-3 py-2">Last updated</th><th className="px-3 py-2">Message</th></tr></thead><tbody>{data.months.map((item) => <tr key={item.month} className="border-b border-[color:var(--border)] last:border-0"><td className="px-3 py-3 font-medium">{formatMonth(item.month)}</td><td className={`px-3 py-3 font-semibold ${item.status === 'failed' ? 'text-red-700' : item.status === 'skipped' ? 'text-amber-700' : 'text-emerald-700'}`}>{item.status ? STATUS_LABELS[item.status] ?? item.status : '—'}</td><td className="px-3 py-3">{item.source === 'manual' ? 'Manual' : 'Automatic'}</td><td className="px-3 py-3 whitespace-nowrap">{formatDateTime(item.attemptedAt, data.timezone)}</td><td className="px-3 py-3 whitespace-nowrap">{formatDateTime(item.lastSyncedAt, data.timezone)}</td><td className="max-w-sm px-3 py-3">{item.message ?? '—'}</td></tr>)}</tbody></table></div>
          {data.pagination.totalPages > 1 ? <div className="mt-4 flex items-center justify-between text-sm"><span>Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} runs</span><div className="flex gap-2"><button type="button" className="btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button><button type="button" className="btn-secondary" disabled={page >= data.pagination.totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</button></div></div> : null}
        </div>
      ) : null}
    </div>
  );
}
