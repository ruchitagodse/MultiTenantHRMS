'use client';

import { useMemo, useState } from 'react';
import { StatCard } from '@/components/ui/workspace-primitives';

type AssetImportIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

type AssetImportPreviewRow = {
  rowNumber: number;
  action: 'create' | 'update' | 'skip';
  assetTag: string | null;
  assetName: string | null;
  status: string;
  itemType: string | null;
  assetCategory: string | null;
  conditionStatus: string;
};

type AssetImportPreviewResponse = {
  summary: {
    totalRows: number;
    validRows: number;
    createRows: number;
    updateRows: number;
    skippedRows: number;
    errorCount: number;
  };
  issues: AssetImportIssue[];
  rows: AssetImportPreviewRow[];
};

type AssetImportPanelProps = {
  onImported?: () => Promise<void> | void;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include'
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

const summaryCards: Array<{
  key: keyof AssetImportPreviewResponse['summary'];
  label: string;
  hint: string;
}> = [
  { key: 'totalRows', label: 'Rows', hint: 'Rows found in the uploaded CSV.' },
  { key: 'validRows', label: 'Valid', hint: 'Rows ready to import.' },
  { key: 'createRows', label: 'Create', hint: 'New asset records that will be created.' },
  { key: 'updateRows', label: 'Update', hint: 'Existing assets that will be updated.' }
];

export function AssetImportPanel({ onImported }: AssetImportPanelProps) {
  const templateHref = useMemo(() => '/api/tenant/assets/import/template', []);
  const importHref = useMemo(() => '/api/tenant/assets/import', []);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<AssetImportPreviewResponse | null>(null);
  const [loadingAction, setLoadingAction] = useState<'preview' | 'commit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(true);
  const [showImportConfirm, setShowImportConfirm] = useState(false);

  const hasInvalidRows = Boolean(preview && (preview.summary.skippedRows > 0 || preview.summary.errorCount > 0));

  const loadPreview = async () => {
    if (!file) {
      setError('Choose a CSV file before previewing the import.');
      return;
    }

    setLoadingAction('preview');
    setError(null);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      formData.set('mode', 'preview');
      formData.set('file', file);

      const response = await requestJson<AssetImportPreviewResponse>(importHref, {
        method: 'POST',
        body: formData
      });

      setPreview(response);
      setStatusMessage('Preview loaded. Review the rows before importing.');
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : 'Unable to preview import');
    } finally {
      setLoadingAction(null);
    }
  };

  const commitImport = async () => {
    if (!file) {
      setError('Choose a CSV file before importing.');
      return;
    }

    if (!preview) {
      setError('Preview the CSV first so we can validate the rows.');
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
      formData.set('mode', 'apply');
      formData.set('file', file);

      const response = await requestJson<{ appliedRows: number; preview: AssetImportPreviewResponse }>(
        importHref,
        {
          method: 'POST',
          body: formData
        }
      );

      setPreview(response.preview);
      setFile(null);
      setStatusMessage(`Imported ${String(response.appliedRows)} asset row(s).`);

      if (onImported) {
        await onImported();
      }
    } catch (commitError) {
      setError(commitError instanceof Error ? commitError.message : 'Unable to import assets');
    } finally {
      setLoadingAction(null);
    }
  };

  const requestImportCommit = () => {
    if (!file) {
      setError('Choose a CSV file before importing.');
      return;
    }

    if (!preview) {
      setError('Preview the CSV first so we can validate the rows.');
      return;
    }

    if (hasInvalidRows) {
      setError('Fix the invalid preview rows before importing.');
      return;
    }

    setShowImportConfirm(true);
  };

  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Import assets</h3>
          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
            Download the sample workbook, prepare your asset CSV using the same columns, preview the
            results, and then import.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setShowHelp((current) => !current);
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
      </div>

      <div className="mt-5 space-y-5">
        {error ? <p className="feedback-error">{error}</p> : null}
        {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}

        {showHelp ? (
          <>
            <div className="rounded-[var(--radius-lg)] border border-sky-200 bg-sky-50/80 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">Import help</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Download the sample Excel workbook and review the Guide sheet first.</li>
                <li>Fill the required asset fields exactly in the same column layout shown in the sample sheet.</li>
                <li>Use existing vendor references where vendor details are provided.</li>
                <li>Preview the CSV before import and fix any invalid rows.</li>
                <li>Import only after the preview shows the expected create and update counts.</li>
                <li>Imported rows update existing assets when the same Asset Tag already exists.</li>
                <li>Employee allocation and common-space allocation are not imported by this CSV flow.</li>
              </ol>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div>
                  <p className="section-label">Step 1: Download template</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Use the sample workbook to keep the supported asset import columns in the correct order.
                  </p>
                </div>
                <div>
                  <p className="section-label">Step 2: Fill asset information</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Required fields are Asset Tag, Asset Description, and Asset type.
                  </p>
                </div>
                <div>
                  <p className="section-label">Step 3: Validate data</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    If vendor columns are used, Vendor, Vendor Code, or Vendor ID must resolve to an active vendor.
                  </p>
                </div>
                <div>
                  <p className="section-label">Step 4: Upload file</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Prepare your final upload as `.csv`, preview the rows, and import only when the results look correct.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div>
                  <p className="section-label">Required fields</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Asset Tag, Asset Description, Asset type.
                  </p>
                </div>
                <div>
                  <p className="section-label">Date format</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Use ISO-style dates like <strong>2026-06-15</strong> to avoid ambiguous parsing.
                  </p>
                </div>
                <div>
                  <p className="section-label">Lookup validation</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Vendor references are validated when supplied. Use existing active vendor records only.
                  </p>
                </div>
                <div>
                  <p className="section-label">Allocation rules</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    This import creates or updates asset master data only. Allocate to employee or common space after import.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <p className="section-label">Supported columns</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Asset Tag, Asset Description, Asset type, Item Type, Serial number, Owner, Current user,
                    Previous user, Manufacturer, Model, Colour, Vendor, Vendor Name, Vendor Code,
                    Vendor ID, Vendor Details, Remarks, Purchase / Rental price, Purchase date/ Use Date, Status.
                  </p>
                </div>
                <div>
                  <p className="section-label">Duplicate handling</p>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Duplicate Asset Tag values already in the system are treated as updates. Duplicate Asset Tag values inside the same CSV are rejected in preview.
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : null}

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Upload CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
                setError(null);
                setStatusMessage(null);
              }}
              className="control-input"
            />
            <span className="text-xs text-[color:var(--text-soft)]">
              Upload the completed sample file as `.csv`.
            </span>
            <span className="text-xs font-medium text-rose-600">
              Review the preview carefully before importing. Imported rows cannot be reverted here.
            </span>
          </label>

          <div className="flex items-end gap-3">
            <button
              type="button"
              onClick={() => {
                void loadPreview();
              }}
              disabled={loadingAction !== null}
              className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingAction === 'preview' ? 'Previewing...' : 'Preview import'}
            </button>
            <button
              type="button"
              onClick={() => {
                requestImportCommit();
              }}
              disabled={loadingAction !== null || !preview || hasInvalidRows}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingAction === 'commit' ? 'Importing...' : 'Import rows'}
            </button>
          </div>
        </div>

        {showImportConfirm ? (
          <div className="rounded-[var(--radius-lg)] border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm">
            <p className="font-semibold text-amber-950">Confirm import</p>
            <p className="mt-2">
              You are about to import {preview?.summary.validRows ?? 0} validated asset row(s).
            </p>
            <p className="mt-2">
              Please review the preview carefully. This CSV flow updates matching Asset Tags and creates new ones when no match exists.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShowImportConfirm(false);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setShowImportConfirm(false);
                  void commitImport();
                }}
              >
                Confirm and import
              </button>
            </div>
          </div>
        ) : null}

        {preview ? (
          <div className="space-y-5">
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
                label="Skipped"
                value={preview.summary.skippedRows}
                hint="Rows blocked by validation issues."
              />
              <StatCard
                label="Issues"
                value={preview.summary.errorCount}
                hint="Validation errors found during preview."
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

              {preview.rows.length === 0 ? (
                <p className="text-sm text-[color:var(--text-muted)]">
                  No import rows were found in the CSV.
                </p>
              ) : (
                <div className="space-y-3">
                  {preview.rows.map((row) => {
                    const rowIssues = preview.issues.filter((issue) => issue.rowNumber === row.rowNumber);

                    return (
                      <div
                        key={row.rowNumber}
                        className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900">
                              Row {row.rowNumber} · {row.assetTag ?? 'No asset tag'} · {row.assetName ?? 'No asset name'}
                            </p>
                            <p className="text-sm text-[color:var(--text-muted)]">
                              {row.assetCategory ?? 'No category'} · {row.itemType ?? 'No item type'} · {row.status}
                            </p>
                          </div>
                          <div className="text-right text-sm text-[color:var(--text-muted)]">
                            <p className="capitalize">{row.action}</p>
                            <p>{row.conditionStatus}</p>
                          </div>
                        </div>

                        {rowIssues.length > 0 ? (
                          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">
                            {rowIssues.map((issue) => (
                              <li key={`${String(issue.rowNumber)}-${issue.field}-${issue.message}`}>
                                {issue.field}: {issue.message}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-3 text-sm text-emerald-700">
                            This row is ready to import as a {row.action} action.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
