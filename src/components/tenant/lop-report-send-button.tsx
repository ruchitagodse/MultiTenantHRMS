'use client';

import { useState, useTransition } from 'react';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';
import { ConfirmModal } from '@/components/ui/confirm-modal';

type Preview = {
  month: string;
  monthLabel: string;
  source: 'live' | 'payroll_frozen';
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
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selectedManagerIds, setSelectedManagerIds] = useState<string[]>([]);
  const [expandedManagerId, setExpandedManagerId] = useState<string | null>(null);
  const [managerPreviews, setManagerPreviews] = useState<Record<string, ManagerPreview>>({});
  const [previewLoadingIds, setPreviewLoadingIds] = useState<string[]>([]);
  const [managerPreviewErrors, setManagerPreviewErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const openPreview = () => {
    setError(null);
    startTransition(async () => {
      try {
        const nextPreview = await requestJson<Preview>(`/api/tenant/attendance/lop-report?month=${encodeURIComponent(month)}`);
        setSelectedManagerIds([]);
        setExpandedManagerId(null);
        setManagerPreviews({});
        setPreviewLoadingIds([]);
        setManagerPreviewErrors({});
        setPreview(nextPreview);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to preview the LOP report');
      }
    });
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
      `/api/tenant/attendance/lop-report?month=${encodeURIComponent(month)}&managerEmployeeId=${encodeURIComponent(managerEmployeeId)}`
    )
      .then((response) => {
        setManagerPreviews((current) => ({ ...current, [managerEmployeeId]: response }));
      })
      .catch((requestError) => {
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
          results: Array<{ status: 'sent' | 'failed' | 'skipped'; managerName: string; message: string | null }>;
          warnings: string[];
        }>('/api/tenant/attendance/lop-report', {
          method: 'POST',
          body: JSON.stringify({ month, managerEmployeeIds: selectedManagerIds })
        });
        const sent = response.results.filter((item) => item.status === 'sent').length;
        const failed = response.results.filter((item) => item.status === 'failed').length;
        setPreview(null);
        setSelectedManagerIds([]);
        setResult({
          kind: failed > 0 ? 'error' : 'success',
          message: `${sent} manager report${sent === 1 ? '' : 's'} sent${failed ? `; ${failed} failed` : ''}.${response.warnings.length ? ` ${response.warnings.length} assignment warning${response.warnings.length === 1 ? '' : 's'} require review.` : ''}`
        });
      } catch (requestError) {
        setPreview(null);
        setSelectedManagerIds([]);
        setResult({ kind: 'error', message: requestError instanceof Error ? requestError.message : 'Unable to send the LOP report' });
      }
    });
  };

  const selectedReports = preview?.reports.filter((report) => selectedManagerIds.includes(report.managerEmployeeId)) ?? [];
  const totalLopEmployees = selectedReports.reduce((sum, report) => sum + report.lopEmployeeCount, 0);
  const totalLopDays = selectedReports.reduce((sum, report) => sum + report.totalLopDays, 0);
  const allSelected = Boolean(preview?.reports.length) && selectedManagerIds.length === preview?.reports.length;

  return (
    <>
      <button type="button" className="btn-secondary" onClick={openPreview} disabled={pending}>
        {pending && !preview ? 'Preparing…' : 'Send LOP Report'}
      </button>
      {error ? <span className="text-sm text-rose-700">{error}</span> : null}
      <ConfirmModal
        open={Boolean(preview)}
        title={`Send ${preview?.monthLabel ?? ''} LOP report?`}
        message={
          <div className="space-y-3">
            <p>Select the reporting managers who should receive the complete LOP report table by email.</p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3">
              <span>Report source</span><strong>{preview?.source === 'payroll_frozen' ? 'Payroll-frozen' : 'Live / provisional'}</strong>
              <span>Managers selected</span><strong>{selectedManagerIds.length} of {preview?.reports.length ?? 0}</strong>
              <span>Employees with LOP</span><strong>{totalLopEmployees}</strong>
              <span>Total LOP days</span><strong>{Number(totalLopDays.toFixed(2))}</strong>
            </div>
            {preview?.previousDeliveries.some((item) => item.status === 'sent' && selectedManagerIds.includes(item.managerEmployeeId)) ? (
              <p className="rounded-xl bg-amber-50 p-3 text-amber-900">One or more managers have already received this month. Confirming will send a new copy.</p>
            ) : null}
            {preview?.warnings.length ? (
              <div className="rounded-xl bg-rose-50 p-3 text-rose-900">
                <strong>Assignment warnings</strong>
                <ul className="mt-1 list-disc pl-5">{preview.warnings.slice(0, 5).map((warning) => <li key={warning}>{warning}</li>)}</ul>
              </div>
            ) : null}
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(event) => {
                  setSelectedManagerIds(event.target.checked
                    ? preview?.reports.map((report) => report.managerEmployeeId) ?? []
                    : []);
                }}
                className="h-4 w-4 accent-[color:var(--brand)]"
              />
              Select all managers
            </label>
            <div className="max-h-[28rem] overflow-y-auto rounded-xl border border-slate-200">
              {preview?.reports.map((report) => {
                const details = managerPreviews[report.managerEmployeeId];
                const loadingDetails = previewLoadingIds.includes(report.managerEmployeeId);
                const detailsError = managerPreviewErrors[report.managerEmployeeId];
                const expanded = expandedManagerId === report.managerEmployeeId;

                return (
                  <div key={report.managerEmployeeId} className="border-b border-slate-100 last:border-0">
                    <div className="flex items-start justify-between gap-3 px-3 py-2 hover:bg-slate-50">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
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
                        <span className="min-w-0">
                          <strong className="text-slate-900">{report.managerName}</strong>
                          <span className="block text-xs">{report.teamName} · {report.lopEmployeeCount} employees · {report.totalLopDays} LOP days</span>
                        </span>
                      </label>
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-1.5 text-xs"
                        onClick={() => { toggleManagerPreview(report.managerEmployeeId); }}
                        aria-expanded={expanded}
                      >
                        {expanded ? 'Hide preview' : 'Preview'}
                      </button>
                    </div>
                    {expanded ? (
                      <div className="border-t border-slate-100 bg-slate-50 p-3">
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
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        }
        confirmLabel={selectedManagerIds.length === 1 ? 'Send 1 report' : `Send ${selectedManagerIds.length} reports`}
        confirmDisabled={selectedManagerIds.length === 0}
        pending={pending}
        onConfirm={send}
        onCancel={() => { if (!pending) { setPreview(null); setSelectedManagerIds([]); setExpandedManagerId(null); } }}
      />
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
