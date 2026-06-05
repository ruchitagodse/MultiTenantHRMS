'use client';

import { useEffect, useMemo, useState } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type LeaveTypeOption = {
  id: string;
  name: string;
  code: string;
  status: 'active' | 'archived';
};

type LeaveTypeListResponse = {
  leaveTypes: LeaveTypeOption[];
  seedLeaveTypes: LeaveTypeOption[];
};

type LeaveImportPreviewRow = {
  rowNumber: number;
  employeeCode: string;
  leaveCode: string;
  startDate: string;
  endDate: string;
  leavesDuration: number;
  status: 'approved' | 'pending' | 'declined' | 'cancelled';
  reason: string | null;
  employeeName: string | null;
  leaveTypeName: string | null;
  valid: boolean;
  warnings: string[];
  errors: string[];
  normalizedStartDate: string | null;
  normalizedEndDate: string | null;
};

type LeaveImportPreviewSummary = {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  approvedRows: number;
  pendingRows: number;
  declinedRows: number;
  cancelledRows: number;
  totalDuration: number;
  employeesAffected: number;
  leaveTypesUsed: number;
};

type LeaveImportPreviewResponse = {
  preview: {
    summary: LeaveImportPreviewSummary;
    rows: LeaveImportPreviewRow[];
    lossOfPayLeaveTypeCode: string | null;
    lossOfPayLeaveTypeName: string | null;
  };
  importedRows?: number;
};

type LeaveImportPanelProps = {
  employeeId: string;
  onImported?: () => Promise<void> | void;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });

  const raw = await response.text();
  const data = raw ? (JSON.parse(raw) as unknown) : null;

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? ((data as { error?: { message?: string } }).error?.message ?? 'Request failed')
        : 'Request failed';
    throw new Error(message);
  }

  return data as T;
};

const summaryCards: Array<{ key: keyof LeaveImportPreviewSummary; label: string; hint: string }> = [
  { key: 'totalRows', label: 'Rows', hint: 'Rows found in the uploaded workbook.' },
  { key: 'validRows', label: 'Valid', hint: 'Rows ready to import.' },
  { key: 'invalidRows', label: 'Invalid', hint: 'Rows that still need fixes.' },
  { key: 'totalDuration', label: 'Duration', hint: 'Net imported leave days.' }
];

export function LeaveImportPanel({ employeeId, onImported }: LeaveImportPanelProps) {
  const templateHref = useMemo(
    () => `/api/tenant/employees/${employeeId}/leave-import/template`,
    [employeeId]
  );
  const importHref = useMemo(() => `/api/tenant/employees/${employeeId}/leave-import`, [employeeId]);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<LeaveImportPreviewResponse['preview'] | null>(null);
  const [loadingAction, setLoadingAction] = useState<'preview' | 'commit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [loadingLeaveTypes, setLoadingLeaveTypes] = useState(false);
  const [selectedLossOfPayLeaveCode, setSelectedLossOfPayLeaveCode] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadLeaveTypes = async () => {
      setLoadingLeaveTypes(true);

      try {
        const response = await requestJson<LeaveTypeListResponse>(
          '/api/tenant/leave-settings/types'
        );
        if (!cancelled) {
          const combined = [...response.leaveTypes, ...response.seedLeaveTypes].filter(
            (leaveType) => leaveType.status === 'active'
          );
          setLeaveTypes(combined);
        }
      } catch {
        if (!cancelled) {
          setLeaveTypes([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingLeaveTypes(false);
        }
      }
    };

    void loadLeaveTypes();

    return () => {
      cancelled = true;
    };
  }, []);

  const hasInvalidRows = Boolean(preview?.rows.some((row) => !row.valid));
  const hasSelectedLossOfPayCode = Boolean(selectedLossOfPayLeaveCode);

  const loadPreview = async () => {
    if (!file) {
      setError('Choose an Excel file before previewing the import.');
      return;
    }

    if (!hasSelectedLossOfPayCode) {
      setError('Select a Loss of Pay leave code before previewing the workbook.');
      return;
    }

    setLoadingAction('preview');
    setError(null);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      formData.set('mode', 'preview');
      formData.set('file', file);
      if (selectedLossOfPayLeaveCode) {
        formData.set('lopLeaveCode', selectedLossOfPayLeaveCode);
      }

      const response = await requestJson<LeaveImportPreviewResponse>(importHref, {
        method: 'POST',
        body: formData
      });

      setPreview(response.preview);
      setStatusMessage('Preview loaded. Review the rows before importing.');
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : 'Unable to preview import');
    } finally {
      setLoadingAction(null);
    }
  };

  const commitImport = async () => {
    if (!file) {
      setError('Choose an Excel file before importing.');
      return;
    }

    if (!preview) {
      setError('Preview the workbook first so we can validate the rows.');
      return;
    }

    if (!hasSelectedLossOfPayCode) {
      setError('Select a Loss of Pay leave code before importing the workbook.');
      return;
    }

    if (hasInvalidRows) {
      setError('Fix the invalid preview rows before importing.');
      return;
    }

    setLoadingAction('commit');
    setError(null);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      formData.set('mode', 'commit');
      formData.set('file', file);
      if (selectedLossOfPayLeaveCode) {
        formData.set('lopLeaveCode', selectedLossOfPayLeaveCode);
      }

      const response = await requestJson<LeaveImportPreviewResponse>(importHref, {
        method: 'POST',
        body: formData
      });

      setPreview(response.preview);
      setFile(null);
      setStatusMessage(`Imported ${String(response.importedRows ?? response.preview.summary.validRows)} leave rows.`);

      if (onImported) {
        await onImported();
      }
    } catch (commitError) {
      setError(commitError instanceof Error ? commitError.message : 'Unable to import leave');
    } finally {
      setLoadingAction(null);
    }
  };

  const previewRows = preview?.rows ?? [];

  return (
    <SectionCard
      title="Import leave"
      description="Download the sample workbook, fill current-year leave rows using Employee Code and Leave Code, preview the file, then import it into the same leave workflow used by manual requests."
      actions={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setShowHelp((current) => {
                return !current;
              });
            }}
            aria-label="Import help"
            title="Import help"
            className="grid h-10 w-10 place-items-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--text-muted)] transition hover:border-[color:var(--accent)] hover:text-[color:var(--accent)]"
          >
            i
          </button>
          <a href={templateHref} download className="btn-secondary no-underline">
            Download sample Excel
          </a>
        </div>
      }
    >
      <div className="space-y-5">
        {error ? <p className="feedback-error">{error}</p> : null}
        {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}

        {showHelp ? (
          <div className="rounded-[var(--radius-lg)] border border-sky-200 bg-sky-50/80 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">Import help</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Before import make sure opening balance/carry-forward is added for the employee.</li>
              <li>Only this year leave will be added.</li>
            </ul>
          </div>
        ) : null}

        <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50/60 p-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <p className="section-label">Workbook columns</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Employee Code, Leave Code, DOL or Start Date, DOR or End Date, Leaves Duration,
                Status, Reason.
              </p>
            </div>
            <div>
              <p className="section-label">Employee code</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Use the unique code shown in Tenant Portal → Employees → Employment.
              </p>
            </div>
            <div>
              <p className="section-label">Leave code</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Use the code from Tenant Portal → Settings → Leave → Leave Types.
              </p>
            </div>
        </div>
        </div>

        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Loss of Pay leave code
          <select
            value={selectedLossOfPayLeaveCode}
            onChange={(event) => {
              setSelectedLossOfPayLeaveCode(event.target.value);
            }}
            required
            className="control-input"
          >
            <option value="">Select a leave code</option>
            {leaveTypes.map((leaveType) => (
              <option key={leaveType.id} value={leaveType.code}>
                {leaveType.code} — {leaveType.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-[color:var(--text-soft)]">
            {loadingLeaveTypes
              ? 'Loading tenant leave codes...'
              : 'Select a leave code before previewing or importing the workbook.'}
          </span>
        </label>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Upload workbook
            <input
              type="file"
              accept=".xlsx"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
                setError(null);
                setStatusMessage(null);
              }}
              className="control-input"
            />
            <span className="text-xs text-[color:var(--text-soft)]">
              Upload the completed sample workbook as `.xlsx`.
            </span>
          </label>

          <div className="flex items-end gap-3">
            <button
              type="button"
              onClick={() => {
                void loadPreview();
              }}
              disabled={loadingAction !== null || loadingLeaveTypes || !hasSelectedLossOfPayCode}
              className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingAction === 'preview' ? 'Previewing...' : 'Preview import'}
            </button>
            <button
              type="button"
              onClick={() => {
                void commitImport();
              }}
              disabled={
                loadingAction !== null ||
                loadingLeaveTypes ||
                !preview ||
                hasInvalidRows ||
                !hasSelectedLossOfPayCode
              }
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingAction === 'commit' ? 'Importing...' : 'Import rows'}
            </button>
          </div>
        </div>

        {preview ? (
          <div className="space-y-5">
            {preview.lossOfPayLeaveTypeCode ? (
              <div className="rounded-[var(--radius-lg)] border border-sky-200 bg-sky-50/70 p-4 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">Loss of Pay mapping</p>
                <p className="mt-1">
                  Selected fallback code: <strong>{preview.lossOfPayLeaveTypeCode}</strong>
                  {preview.lossOfPayLeaveTypeName ? ` — ${preview.lossOfPayLeaveTypeName}` : ''}
                </p>
              </div>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {summaryCards.map((card) => (
                <StatCard
                  key={card.key}
                  label={card.label}
                  value={preview.summary[card.key]}
                  hint={card.hint}
                />
              ))}
              <StatCard
                label="Employees"
                value={preview.summary.employeesAffected}
                hint="Employee codes affected by this upload."
              />
              <StatCard
                label="Leave codes"
                value={preview.summary.leaveTypesUsed}
                hint="Unique leave types used in the workbook."
              />
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Preview rows</h3>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    Review the row-level validation results before importing.
                  </p>
                </div>
                <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                  {preview.rows.length} rows
                </span>
              </div>

              {previewRows.length === 0 ? (
                <p className="text-sm text-[color:var(--text-muted)]">
                  No import rows were found in the workbook.
                </p>
              ) : (
                <div className="space-y-3">
                  {previewRows.map((row) => (
                    <div
                      key={row.rowNumber}
                      className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">
                            Row {row.rowNumber} · {row.employeeCode} · {row.leaveCode}
                          </p>
                          <p className="text-sm text-[color:var(--text-muted)]">
                            {row.normalizedStartDate ?? row.startDate} → {row.normalizedEndDate ?? row.endDate}
                            {' · '}
                            {row.status}
                          </p>
                        </div>
                        <div className="text-right text-sm text-[color:var(--text-muted)]">
                          <p>Duration {row.leavesDuration}</p>
                          <p>{row.employeeName ?? 'Employee not resolved yet'}</p>
                        </div>
                      </div>

                      {row.warnings.length > 0 ? (
                        <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                          {row.warnings.join(' ')}
                        </p>
                      ) : null}

                      {row.errors.length > 0 ? (
                        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">
                          {row.errors.map((message) => (
                            <li key={message}>{message}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm text-emerald-700">This row is ready to import.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
