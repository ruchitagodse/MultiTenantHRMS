'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { LeaveAccrualKpis } from '@/components/tenant/leave/leave-accrual-kpis';

type Bucket = { id: string; name: string; code: string };
type RowStatus = 'pending' | 'processed' | 'not_applicable' | 'processing' | 'failed';
type Row = { id: string; displayName: string; employeeCode: string | null; actualConfirmationDate: string | null; status: 'pending' | 'processed' | 'not_applicable'; reason: string | null; amount: number; bucketAmounts: Record<string, number>; processingStatus?: RowStatus; error?: string | null };
type Preview = { accrualMonthKey: string; postingDate: string; buckets: Bucket[]; rows: Row[]; eligibleCount: number; pendingCount: number; excludedCount: number };
type HistoryMonth = {
  accrualMonthKey: string;
  accrualCount: number;
  totalAmount: number;
};
type HistoryDetailRow = {
  employeeId: string;
  displayName: string;
  employeeCode: string | null;
  bucketName: string;
  bucketCode: string;
  amount: number;
  status: string;
  processedAt: string;
};
type HistoryDetailState = {
  open: boolean;
  loading: boolean;
  error: string | null;
  rows: HistoryDetailRow[];
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(data?.error?.message ?? 'Request failed');
  return data as T;
};

export function LeaveAccrualManager() {
  const today = new Date();
  const [month, setMonth] = useState(String(today.getUTCMonth() + 1).padStart(2, '0'));
  const [year, setYear] = useState(today.getUTCFullYear());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'eligible' | RowStatus>('all');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState<'preview' | 'run' | null>(null);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryMonth[]>([]);
  const [historyFinancialYear, setHistoryFinancialYear] = useState<string | null>(null);
  const [historyDetails, setHistoryDetails] = useState<Record<string, HistoryDetailState>>({});
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const monthKey = `${year}-${month}`;
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(Date.UTC(year, Number(month) - 1, 1)));
  const years = Array.from({ length: 5 }, (_, index) => today.getUTCFullYear() - 2 + index);
  const months = Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1).padStart(2, '0'), label: new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(Date.UTC(2020, index, 1))) }));

  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
      requestJson<{ history: { financialYear: string; months: HistoryMonth[] } }>('/api/tenant/leave-settings/accrual-history')
      .then((response) => {
        if (active) {
          setHistory(response.history.months);
          setHistoryFinancialYear(response.history.financialYear);
        }
      })
      .catch((caught) => {
        if (active) setHistoryError(caught instanceof Error ? caught.message : 'Unable to load accrual history');
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => { active = false; };
  }, []);

  const loadPreview = async () => {
    setLoading('preview'); setError(null); setMessage(null);
    try {
      const response = await requestJson<{ preview: Preview }>('/api/tenant/leave-settings/accrual-preview', { method: 'POST', body: JSON.stringify({ accrualMonthKey: monthKey }) });
      setPreview(response.preview);
      setRows(response.preview.rows.map((row) => ({ ...row, processingStatus: row.status })));
      setSelectedEmployeeIds(new Set(response.preview.rows.filter((row) => row.status === 'pending').map((row) => row.id)));
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to preview accrual'); }
    finally { setLoading(null); }
  };

  const runAccrual = async () => {
    if (!preview) return;
    setConfirmOpen(false); setLoading('run'); setError(null); setMessage(null);
    const pendingRows = rows.filter((row) => row.status === 'pending' && selectedEmployeeIds.has(row.id));
    setProgress({ completed: 0, total: pendingRows.length });
    for (const row of pendingRows) {
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, processingStatus: 'processing' } : item));
      try {
        const response = await requestJson<{ result: { runs: Array<{ amount: number }> } }>('/api/tenant/leave-settings/accrual-run/employee', { method: 'POST', body: JSON.stringify({ employeeId: row.id, accrualMonthKey: monthKey }) });
        setRows((current) => current.map((item) => item.id === row.id ? { ...item, processingStatus: response.result.runs.length ? 'processed' : 'pending', error: null } : item));
      } catch (caught) {
        setRows((current) => current.map((item) => item.id === row.id ? { ...item, processingStatus: 'failed', error: caught instanceof Error ? caught.message : 'Unable to process employee' } : item));
      } finally { setProgress((current) => ({ ...current, completed: current.completed + 1 })); }
    }
    setMessage(`Accrual processing completed for ${monthLabel}.`); setLoading(null);
  };

  const filteredRows = useMemo(() => rows.filter((row) => {
    const query = search.trim().toLowerCase();
    return (!query || row.displayName.toLowerCase().includes(query) || (row.employeeCode ?? '').toLowerCase().includes(query)) &&
      (statusFilter === 'all' ||
        (statusFilter === 'eligible' ? row.status !== 'not_applicable' : row.processingStatus === statusFilter));
  }), [rows, search, statusFilter]);
  const summary = { processed: rows.filter((row) => row.processingStatus === 'processed').length, failed: rows.filter((row) => row.processingStatus === 'failed').length, notApplicable: rows.filter((row) => row.processingStatus === 'not_applicable').length };
  const gridStyle = { gridTemplateColumns: `minmax(70px,.7fr) minmax(100px,.9fr) minmax(170px,1.5fr) minmax(85px,.7fr) repeat(${preview?.buckets.length ?? 0},minmax(80px,1fr)) minmax(130px,1.4fr)` };

  const formatHistoryMonth = (monthKey: string) => {
    const [historyYear, historyMonth] = monthKey.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
      new Date(Date.UTC(historyYear, historyMonth - 1, 1))
    );
  };

  const toggleHistoryDetails = async (monthKey: string) => {
    const existing = historyDetails[monthKey];
    if (existing?.rows.length) {
      setHistoryDetails((current) => ({
        ...current,
        [monthKey]: { ...existing, open: !existing.open }
      }));
      return;
    }

    setHistoryDetails((current) => ({
      ...current,
      [monthKey]: { open: true, loading: true, error: null, rows: [] }
    }));
    try {
      const response = await requestJson<{ details: { rows: HistoryDetailRow[] } }>(
        `/api/tenant/leave-settings/accrual-history?month=${encodeURIComponent(monthKey)}`
      );
      setHistoryDetails((current) => ({
        ...current,
        [monthKey]: { open: true, loading: false, error: null, rows: response.details.rows }
      }));
    } catch (caught) {
      setHistoryDetails((current) => ({
        ...current,
        [monthKey]: {
          open: true,
          loading: false,
          error: caught instanceof Error ? caught.message : 'Unable to load accrual details',
          rows: []
        }
      }));
    }
  };

  return <>
  <SectionCard title="Bulk accrual processing" description="Preview and process monthly accrual for all eligible employees.">
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-2 text-sm font-medium text-slate-700">Month<select value={month} onChange={(event) => { setMonth(event.target.value); setPreview(null); }} className="control-input">{months.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <label className="grid gap-2 text-sm font-medium text-slate-700">Year<select value={year} onChange={(event) => { setYear(Number(event.target.value)); setPreview(null); }} className="control-input">{years.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <button type="button" onClick={() => void loadPreview()} disabled={loading !== null} className="btn-secondary">{loading === 'preview' ? 'Previewing...' : 'Preview accrual'}</button>
        <button type="button" onClick={() => setConfirmOpen(true)} disabled={loading !== null || !preview || !rows.some((row) => row.status === 'pending' && selectedEmployeeIds.has(row.id))} className="btn-primary">{loading === 'run' ? 'Running...' : 'Run accrual'}</button>
      </div>
      {loading === 'run' ? <p className="text-sm text-[color:var(--text-muted)]">{progress.completed} of {progress.total} employees processed.</p> : null}
      {message ? <p className="feedback-success">{message}</p> : null}{error ? <p className="feedback-error">{error}</p> : null}
      {preview ? <>
        <LeaveAccrualKpis
          considered={rows.length}
          eligible={preview.eligibleCount}
          processed={summary.processed}
          notApplicable={summary.notApplicable}
          failed={summary.failed}
          statusFilter={statusFilter}
          onStatusFilterChange={(value) => setStatusFilter(value as typeof statusFilter)}
        />
        <div className="filter-bar">
          <label className="grid gap-1 xl:col-span-2">
            <span className="sr-only">Search employee or code</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="control-input" placeholder="Search employee or code" />
          </label>
          <label className="grid gap-1">
            <span className="sr-only">Filter accrual status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="control-input">
              <option value="all">All statuses</option><option value="eligible">Eligible</option><option value="pending">Pending</option><option value="processing">Processing</option><option value="processed">Processed</option><option value="failed">Failed</option><option value="not_applicable">Not applicable</option>
            </select>
          </label>
        </div>
        <div className="table-shell overflow-x-auto"><div className="table-grid-header min-w-[900px]" style={gridStyle}><span>Select</span><span>Date</span><span>Employee</span><span>Eligible</span>{preview.buckets.map((bucket) => <span key={bucket.id}>{bucket.name}</span>)}<span>Status</span></div>{filteredRows.map((row) => <div key={row.id} className="table-grid-row min-w-[900px] items-center" style={gridStyle}><span><input type="checkbox" checked={selectedEmployeeIds.has(row.id)} onChange={() => { if (row.status !== 'pending') return; setSelectedEmployeeIds((current) => { const next = new Set(current); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next; }); }} disabled={row.status !== 'pending' || loading !== null} aria-label={`Select ${row.displayName}`} className="h-5 w-5 accent-[color:var(--brand-primary)]" /></span><span>{preview.postingDate.slice(0, 10)}</span><span className="font-semibold text-slate-900">{row.displayName}<small className="block font-normal text-[color:var(--text-muted)]">{row.employeeCode ?? '-'}</small></span><span>{row.status !== 'not_applicable' ? 'Yes' : 'No'}</span>{preview.buckets.map((bucket) => <span key={bucket.id}>{row.bucketAmounts[bucket.id] ?? 0}</span>)}<span><span className={row.processingStatus === 'processed' ? 'status-pill-success' : row.processingStatus === 'failed' ? 'status-pill-danger' : row.processingStatus === 'pending' ? 'status-pill-warning' : 'status-pill-neutral'}>{String(row.processingStatus ?? 'pending').replace('_', ' ')}</span>{row.error ? <small className="block text-rose-700">{row.error}</small> : null}</span></div>)}{filteredRows.length === 0 ? <p className="px-5 py-8 text-sm text-[color:var(--text-muted)]">No employees match the current filters.</p> : null}</div>
      </> : <p className="text-sm text-[color:var(--text-muted)]">Select a month and preview the employees before running accrual.</p>}
    </div>
    <ConfirmModal open={confirmOpen} title="Run bulk accrual" message={`Are you sure you want to run the accrual process for all eligible employees for ${monthLabel}?`} confirmLabel="Run accrual" pending={loading === 'run'} onConfirm={() => void runAccrual()} onCancel={() => setConfirmOpen(false)} />
  </SectionCard>
  <SectionCard title="Accrual history" description={historyFinancialYear ? `Monthly accrual totals for FY ${historyFinancialYear}.` : 'Monthly accrual totals for the current financial year.'}>
    {historyLoading ? <p className="text-sm text-[color:var(--text-muted)]">Loading accrual history...</p> : null}
    {historyError ? <p className="feedback-error">{historyError}</p> : null}
    {!historyLoading && !historyError && history.length === 0 ? (
      <p className="text-sm text-[color:var(--text-muted)]">No accrual runs have been recorded yet.</p>
    ) : null}
    {!historyLoading && !historyError && history.length > 0 ? (
      <div className="space-y-3">
        {history.map((monthHistory) => {
          const detailState = historyDetails[monthHistory.accrualMonthKey];
          return (
          <div key={monthHistory.accrualMonthKey} className="employee-accrual-history-card">
            <button type="button" onClick={() => { void toggleHistoryDetails(monthHistory.accrualMonthKey); }} className="w-full text-left">
              <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">{formatHistoryMonth(monthHistory.accrualMonthKey)}</p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">{monthHistory.accrualCount} accrual entries</p>
              </div>
                <div className="flex items-center gap-2">
                  <span className="status-pill-success">{monthHistory.totalAmount} days credited</span>
                  <span className="text-sm text-[color:var(--text-muted)]">{detailState?.open ? 'Hide details' : 'View details'}</span>
                </div>
              </div>
            </button>
            {detailState?.open ? (
              <div className="mt-4 border-t border-[color:var(--border)] pt-4">
                {detailState.loading ? <p className="text-sm text-[color:var(--text-muted)]">Loading details...</p> : null}
                {detailState.error ? <p className="feedback-error">{detailState.error}</p> : null}
                {!detailState.loading && !detailState.error ? (
                  <div className="table-shell overflow-x-auto">
                    <div className="table-grid-header min-w-[760px] grid-cols-[minmax(180px,1.4fr)_minmax(150px,1fr)_minmax(80px,.6fr)_minmax(120px,.8fr)_minmax(130px,.9fr)]">
                      <span>Employee</span><span>Leave bucket</span><span>Days</span><span>Status</span><span>Processed</span>
                    </div>
                    {detailState.rows.map((row) => (
                      <div key={`${monthHistory.accrualMonthKey}-${row.employeeId}-${row.bucketCode}`} className="table-grid-row min-w-[760px] grid-cols-[minmax(180px,1.4fr)_minmax(150px,1fr)_minmax(80px,.6fr)_minmax(120px,.8fr)_minmax(130px,.9fr)] items-center">
                        <span className="font-semibold text-slate-900">{row.displayName}<small className="block font-normal text-[color:var(--text-muted)]">{row.employeeCode ?? '-'}</small></span>
                        <span>{row.bucketName} ({row.bucketCode})</span>
                        <span>{row.amount}</span>
                        <span><span className="status-pill-success">{row.status}</span></span>
                        <span>{new Date(row.processedAt).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          );
        })}
      </div>
    ) : null}
  </SectionCard>
  </>;
}
