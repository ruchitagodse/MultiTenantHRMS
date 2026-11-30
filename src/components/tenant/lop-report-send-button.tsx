'use client';

import { Fragment, useEffect, useState, useTransition } from 'react';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';

type Preview = {
  month: string;
  monthLabel: string;
  source: 'live' | 'payroll_frozen';
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  reports: Array<{
    managerEmployeeId: string;
    managerName: string;
    teamName: string;
    totalTeamMembers: number;
    lopEmployeeCount: number;
    totalLopDays: number;
  }>;
  warnings: string[];
  previousDeliveries: Array<{
    managerEmployeeId: string;
    status: string;
    sentAt: string | null;
  }>;
};

type ManagerPreview = {
  month: string;
  monthLabel: string;
  startDate: string;
  endDate: string;
  source: 'live' | 'payroll_frozen';
  report: {
    managerEmployeeId: string;
    managerName: string;
    managerEmail: string;
    teamName: string;
    totalTeamMembers: number;
    lopEmployeeCount: number;
    totalLopDays: number;
    employees: Array<{
      employeeId: string;
      employeeCode: string | null;
      employeeName: string;
      lopDays: number;
      lopDates: string[];
      reasons: string[];
    }>;
  };
};

const requestJson = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers
  });
  const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(body?.error?.message ?? 'Request failed');
  return body as T;
};

export function LopReportSendButton({ month }: { month: string }) {
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selectedManagerIds, setSelectedManagerIds] = useState<string[]>([]);
  const [reportSummaries, setReportSummaries] = useState<Record<string, Preview['reports'][number]>>({});
  const [expandedManagerId, setExpandedManagerId] = useState<string | null>(null);
  const [managerPreviews, setManagerPreviews] = useState<Record<string, ManagerPreview>>({});
  const [previewLoadingIds, setPreviewLoadingIds] = useState<string[]>([]);
  const [managerPreviewErrors, setManagerPreviewErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [pageSize, setPageSize] = useState(25);
  const [loadingReport, setLoadingReport] = useState(false);

  useEffect(() => {
    setSelectedMonth(month);
  }, [month]);

  const loadPreview = (requestedPage: number, requestedPageSize: number, resetSelection: boolean) => {
    setError(null);
    setLoadingReport(true);
    startTransition(async () => {
      try {
        const nextPreview = await requestJson<Preview>(`/api/tenant/attendance/lop-report?month=${encodeURIComponent(selectedMonth)}&page=${requestedPage}&pageSize=${requestedPageSize}`);
        if (resetSelection) {
          setSelectedManagerIds([]);
          setReportSummaries(Object.fromEntries(nextPreview.reports.map((report) => [report.managerEmployeeId, report])));
        } else {
          setReportSummaries((current) => ({
            ...current,
            ...Object.fromEntries(nextPreview.reports.map((report) => [report.managerEmployeeId, report]))
          }));
        }
        setExpandedManagerId(null);
        setManagerPreviews({});
        setPreviewLoadingIds([]);
        setManagerPreviewErrors({});
        setPageSize(nextPreview.pagination.pageSize);
        setPreview(nextPreview);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to preview the LOP report');
      } finally {
        setLoadingReport(false);
      }
    });
  };

  const openPreview = () => { loadPreview(1, pageSize, true); };

  const changePage = (nextPage: number) => {
    if (!preview || nextPage < 1 || nextPage > preview.pagination.totalPages || pending) return;
    loadPreview(nextPage, preview.pagination.pageSize, false);
  };

  const changePageSize = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    if (preview) loadPreview(1, nextPageSize, false);
  };

  const toggleManagerPreview = (managerEmployeeId: string) => {
    if (expandedManagerId === managerEmployeeId) {
      setExpandedManagerId(null);
      return;
    }

    setExpandedManagerId(managerEmployeeId);
    if (managerPreviews[managerEmployeeId] || previewLoadingIds.includes(managerEmployeeId)) {
      return;
    }

    setPreviewLoadingIds((current) => [...current, managerEmployeeId]);
    setManagerPreviewErrors((current) => {
      const next = { ...current };
      Reflect.deleteProperty(next, managerEmployeeId);
      return next;
    });

    void requestJson<ManagerPreview>(
      `/api/tenant/attendance/lop-report?month=${encodeURIComponent(selectedMonth)}&managerEmployeeId=${encodeURIComponent(managerEmployeeId)}`
    )
      .then((response) => {
        setManagerPreviews((current) => ({ ...current, [managerEmployeeId]: response }));
      })
      .catch((requestError: unknown) => {
        setManagerPreviewErrors((current) => ({
          ...current,
          [managerEmployeeId]: requestError instanceof Error
            ? requestError.message
            : 'Unable to load this manager preview'
        }));
      })
      .finally(() => {
        setPreviewLoadingIds((current) => current.filter((managerId) => managerId !== managerEmployeeId));
      });
  };

  const send = () => {
    if (!preview) return;
    startTransition(async () => {
      try {
        const response = await requestJson<{
          results: Array<{ status: 'sent' | 'failed' | 'skipped' | 'deferred'; managerName: string; message: string | null }>;
          warnings: string[];
        }>('/api/tenant/attendance/lop-report', {
          method: 'POST',
          body: JSON.stringify({ month: selectedMonth, managerEmployeeIds: selectedManagerIds })
        });
        const sent = response.results.filter((item) => item.status === 'sent').length;
        const failed = response.results.filter((item) => item.status === 'failed').length;
        const deferred = response.results.filter((item) => item.status === 'deferred').length;
        setPreview(null);
        setSelectedManagerIds([]);
        setReportSummaries({});
        setResult({
          kind: failed > 0 || deferred > 0 ? 'error' : 'success',
          message: `${sent} manager report${sent === 1 ? '' : 's'} sent${failed ? `; ${failed} failed` : ''}${deferred ? `; ${deferred} not sent because the time limit was reached, please send them again` : ''}.${response.warnings.length ? ` ${response.warnings.length} assignment warning${response.warnings.length === 1 ? '' : 's'} require review.` : ''}`
        });
      } catch (requestError) {
        setPreview(null);
        setSelectedManagerIds([]);
        setReportSummaries({});
        setResult({ kind: 'error', message: requestError instanceof Error ? requestError.message : 'Unable to send the LOP report' });
      }
    });
  };

  const selectedReports = Object.values(reportSummaries).filter((report) => selectedManagerIds.includes(report.managerEmployeeId));
  const totalLopEmployees = selectedReports.reduce((sum, report) => sum + report.lopEmployeeCount, 0);
  const totalLopDays = selectedReports.reduce((sum, report) => sum + report.totalLopDays, 0);
  const allVisibleSelected = Boolean(preview?.reports.length) && Boolean(preview?.reports.every((report) => selectedManagerIds.includes(report.managerEmployeeId)));

  return (
    <>
      <button type="button" className="btn-primary" onClick={openPreview} disabled={pending || !selectedMonth}>
        {pending && !preview ? 'Preparing…' : 'Send LOP Report'}
      </button>
      <label className="mt-4 block max-w-xs text-sm font-semibold text-slate-900">
        Reporting month
        <input
          type="month"
          value={selectedMonth}
          onChange={(event) => { setSelectedMonth(event.target.value); }}
          className="control-input mt-1 w-full"
        />
      </label>
      {error ? <p className="mt-2 text-sm text-rose-700">{error}</p> : null}
      {preview ? (
        <section className="mt-5 overflow-hidden rounded-3xl border border-[color:var(--border)] bg-white text-left shadow-sm" aria-label={`Send ${preview.monthLabel} LOP report`}>
            <div className="flex w-full flex-col">
              <div className="border-b border-slate-200 px-5 py-5 sm:px-7">
                <p className="section-label">Send report</p>
                <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
                  <div><h2 className="text-2xl font-semibold tracking-tight text-slate-900">{preview.monthLabel} LOP report</h2><p className="mt-1 text-sm text-[color:var(--text-muted)]">Select managers and review their report tables before sending.</p></div>
                  <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-sm"><span className="text-slate-500">Source</span><strong>{preview.source === 'payroll_frozen' ? 'Payroll-frozen' : 'Live / provisional'}</strong><span className="text-slate-500">Selected</span><strong>{selectedManagerIds.length} / {preview.pagination.total}</strong><span className="text-slate-500">LOP days</span><strong>{Number(totalLopDays.toFixed(2))}</strong><span className="text-slate-500">Employees</span><strong>{totalLopEmployees}</strong></div>
                </div>
                {preview.previousDeliveries.some((item) => item.status === 'sent' && selectedManagerIds.includes(item.managerEmployeeId)) ? <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">One or more managers have already received this month. Sending will deliver a new copy.</p> : null}
                {preview.warnings.length ? <div className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-900"><strong>Assignment warnings</strong><ul className="mt-1 list-disc pl-5">{preview.warnings.slice(0, 5).map((warning) => <li key={warning}>{warning}</li>)}</ul></div> : null}
              </div>
              <div className="px-5 py-5 sm:px-7">
                <label className="mb-5 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900">
                  <input type="checkbox" checked={allVisibleSelected} onChange={(event) => { setSelectedManagerIds((current) => event.target.checked ? [...new Set([...current, ...preview.reports.map((report) => report.managerEmployeeId)])] : current.filter((managerId) => !preview.reports.some((report) => report.managerEmployeeId === managerId))); }} className="h-4 w-4 accent-[color:var(--brand)]" />
                  Select all managers on this page
                </label>
                <div className="relative overflow-x-auto rounded-2xl border border-slate-200">
                  {loadingReport ? <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/75" role="status"><div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-800 shadow-sm"><span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" aria-hidden="true" />Loading report data…</div></div> : null}
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="w-12 px-4 py-3" aria-label="Select manager" />
                        <th className="px-4 py-3">Manager</th>
                        <th className="px-4 py-3">Team</th>
                        <th className="px-4 py-3 text-right">Employees</th>
                        <th className="px-4 py-3 text-right">LOP days</th>
                        <th className="px-4 py-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
              {preview.reports.map((report) => {
                const details = managerPreviews[report.managerEmployeeId];
                const loadingDetails = previewLoadingIds.includes(report.managerEmployeeId);
                const detailsError = managerPreviewErrors[report.managerEmployeeId];
                const expanded = expandedManagerId === report.managerEmployeeId;

                return (
                  <Fragment key={report.managerEmployeeId}>
                    <tr className="align-middle hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedManagerIds.includes(report.managerEmployeeId)}
                          onChange={(event) => {
                            setSelectedManagerIds((current) => event.target.checked
                              ? [...current, report.managerEmployeeId]
                              : current.filter((managerId) => managerId !== report.managerEmployeeId));
                          }}
                          className="mt-1 h-4 w-4 shrink-0 accent-[color:var(--brand)]"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{report.managerName}</td>
                      <td className="px-4 py-3 text-slate-600">{report.teamName}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{report.lopEmployeeCount}</td>
                      <td className="px-4 py-3 text-right font-semibold text-rose-700">{report.totalLopDays}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                        type="button"
                        className="btn-secondary !px-3 !py-1.5 text-xs"
                        onClick={() => { toggleManagerPreview(report.managerEmployeeId); }}
                        aria-expanded={expanded}
                      >
                        {expanded ? 'Hide preview' : 'Preview'}
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr>
                        <td colSpan={6} className="bg-slate-50 p-4">
                        {loadingDetails ? <p className="text-xs text-slate-500">Loading employee details…</p> : null}
                        {detailsError ? <p className="text-xs text-rose-700">{detailsError}</p> : null}
                        {details ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                              <span>Reporting period</span><strong>{details.startDate} to {details.endDate}</strong>
                              <span>Team members</span><strong>{details.report.totalTeamMembers}</strong>
                              <span>Employees with LOP</span><strong>{details.report.lopEmployeeCount}</strong>
                              <span>Total LOP days</span><strong>{details.report.totalLopDays}</strong>
                            </div>
                            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                              <table className="min-w-full text-left text-xs">
                                <thead className="bg-slate-100 text-slate-700">
                                  <tr>
                                    <th className="px-2 py-2">Emp ID</th>
                                    <th className="px-2 py-2">Employee</th>
                                    <th className="px-2 py-2">LOP days</th>
                                    <th className="px-2 py-2">LOP dates</th>
                                    <th className="px-2 py-2">Reason</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {details.report.employees.length ? details.report.employees.map((employee) => (
                                    <tr key={employee.employeeId} className="border-t border-slate-100 align-top">
                                      <td className="px-2 py-2">{employee.employeeCode ?? '--'}</td>
                                      <td className="px-2 py-2 font-medium text-slate-900">{employee.employeeName}</td>
                                      <td className="px-2 py-2">{employee.lopDays}</td>
                                      <td className="min-w-52 px-2 py-2">{employee.lopDates.join(', ')}</td>
                                      <td className="px-2 py-2">{employee.reasons.join(', ')}</td>
                                    </tr>
                                  )) : (
                                    <tr><td colSpan={5} className="px-2 py-4 text-center text-slate-500">No LOP recorded for this period.</td></tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
                  <p>Showing {preview.pagination.total ? (preview.pagination.page - 1) * preview.pagination.pageSize + 1 : 0}–{Math.min(preview.pagination.page * preview.pagination.pageSize, preview.pagination.total)} of {preview.pagination.total} managers</p>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2">Rows <select className="control-input !w-auto !py-1.5" value={preview.pagination.pageSize} onChange={(event) => { changePageSize(Number(event.target.value)); }}><option value="10">10</option><option value="25">25</option><option value="50">50</option></select></label>
                    <button type="button" className="btn-secondary !px-3 !py-1.5" disabled={pending || preview.pagination.page <= 1} onClick={() => { changePage(preview.pagination.page - 1); }}>Previous</button>
                    <span className="min-w-20 text-center">Page {preview.pagination.page} of {preview.pagination.totalPages}</span>
                    <button type="button" className="btn-secondary !px-3 !py-1.5" disabled={pending || preview.pagination.page >= preview.pagination.totalPages} onClick={() => { changePage(preview.pagination.page + 1); }}>Next</button>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-slate-200 px-5 py-4 sm:px-7"><button type="button" className="btn-secondary" disabled={pending} onClick={() => { setPreview(null); setSelectedManagerIds([]); setReportSummaries({}); setExpandedManagerId(null); }}>Cancel</button><button type="button" className="btn-primary" disabled={pending || selectedManagerIds.length === 0} onClick={send}>{pending ? 'Sending…' : selectedManagerIds.length === 1 ? 'Send 1 report' : `Send ${selectedManagerIds.length} reports`}</button></div>
            </div>
          </section>
      ) : null}
      <ActionFeedbackModal
        open={Boolean(result)}
        kind={result?.kind ?? 'success'}
        title={result?.kind === 'error' ? 'LOP report completed with errors' : 'LOP report sent'}
        message={result?.message ?? ''}
        onClose={() => { setResult(null); }}
      />
    </>
  );
}
