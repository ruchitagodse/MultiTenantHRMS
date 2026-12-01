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

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch('/api/tenant/attendance/report/sync-status', { credentials: 'include' });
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
  }, []);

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
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.months.map((item) => (
            <div key={item.month} className="rounded-xl border border-[color:var(--border)] bg-white px-4 py-4">
              <p className="text-sm font-semibold text-slate-900">{formatMonth(item.month)}</p>
              <p className={`mt-2 text-sm font-semibold ${item.status === 'failed' ? 'text-red-700' : item.status === 'skipped' ? 'text-amber-700' : 'text-emerald-700'}`}>
                {item.status ? STATUS_LABELS[item.status] ?? item.status : '—'}
              </p>
              {item.message ? <p className="mt-1 text-sm text-[color:var(--text-muted)]">{item.message}</p> : null}
              <p className="mt-3 text-xs text-[color:var(--text-muted)]">
                Last {item.source === 'manual' ? 'manual sync' : 'automatic run'}: {formatDateTime(item.attemptedAt, data.timezone)}
              </p>
              <p className="mt-1 text-xs text-[color:var(--text-muted)]">Report last updated: {formatDateTime(item.lastSyncedAt, data.timezone)}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
