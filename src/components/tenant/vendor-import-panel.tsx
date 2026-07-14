'use client';

import { useMemo, useState } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type VendorImportPreviewIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

type VendorImportPreviewRow = {
  rowNumber: number;
  action: 'create' | 'update' | 'skip';
  vendorCode: string | null;
  vendorName: string | null;
  serviceCategory: string | null;
  subCategory: string | null;
  contactPerson: string | null;
  currentCity: string | null;
  gstNumber: string | null;
  vendorRating: number | null;
  establishedYear: number | null;
  valid: boolean;
  errors: string[];
  warnings: string[];
};

type VendorImportPreviewResponse = {
  preview: {
    summary: {
      totalRows: number;
      validRows: number;
      createRows: number;
      updateRows: number;
      skippedRows: number;
      errorCount: number;
    };
    rows: VendorImportPreviewRow[];
    issues: VendorImportPreviewIssue[];
  };
  importedRows?: number;
};

type VendorImportPanelProps = {
  onImported?: () => Promise<void> | void;
  onClose?: () => void;
  variant?: 'card' | 'plain';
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
  key: keyof VendorImportPreviewResponse['preview']['summary'];
  label: string;
  hint: string;
}> = [
  { key: 'totalRows', label: 'Rows', hint: 'Rows found in the uploaded CSV.' },
  { key: 'validRows', label: 'Valid', hint: 'Rows ready to import.' },
  { key: 'createRows', label: 'Create', hint: 'New vendors that will be created.' },
  { key: 'updateRows', label: 'Update', hint: 'Existing vendors that will be updated.' }
];

export function VendorImportPanel({
  onImported,
  onClose,
  variant = 'card'
}: VendorImportPanelProps) {
  const templateHref = useMemo(() => '/api/tenant/vendors/import/template', []);
  const importHref = useMemo(() => '/api/tenant/vendors/import', []);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<VendorImportPreviewResponse['preview'] | null>(null);
  const [loadingAction, setLoadingAction] = useState<'preview' | 'commit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(true);
  const [showImportConfirm, setShowImportConfirm] = useState(false);

  const hasInvalidRows = Boolean(preview?.rows.some((row) => !row.valid));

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

      const response = await requestJson<VendorImportPreviewResponse>(importHref, {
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
      formData.set('mode', 'commit');
      formData.set('file', file);

      const response = await requestJson<VendorImportPreviewResponse>(importHref, {
        method: 'POST',
        body: formData
      });

      setPreview(response.preview);
      setFile(null);
      setStatusMessage(
        `Imported ${String(response.importedRows ?? response.preview.summary.validRows)} vendor row(s).`
      );

      if (onImported) {
        await onImported();
      }

      if (onClose) {
        onClose();
      }
    } catch (commitError) {
      setError(commitError instanceof Error ? commitError.message : 'Unable to import vendors');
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

  const actions = (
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
        Download sample CSV
      </a>
    </div>
  );

  const content = (
    <div className="space-y-5">
      {error ? <p className="feedback-error">{error}</p> : null}
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}

      {showHelp ? (
        <>
          <div className="rounded-[var(--radius-lg)] border border-sky-200 bg-sky-50/80 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">Import help</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Download the sample CSV template.</li>
              <li>Fill only Vendor ID and Vendor Name if that is all you have.</li>
              <li>Leave the other fields blank when you do not have them yet.</li>
              <li>Upload the completed CSV, preview it, and review row-level validation first.</li>
              <li>Existing vendors are matched by Vendor ID and updated in place.</li>
              <li>Vendor names stay unique across the tenant.</li>
              <li>Archived vendors stay read-only and cannot be updated through import.</li>
            </ol>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="section-label">Step 1: Download template</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Use the sample file so the import columns stay in the supported order.
                </p>
              </div>
              <div>
                <p className="section-label">Step 2: Fill required fields</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Vendor ID and Vendor Name are required. Everything else can stay empty.
                </p>
              </div>
              <div>
                <p className="section-label">Step 3: Keep optional fields empty</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Service, contact, compliance, banking, and remarks fields are optional in v1.
                </p>
              </div>
              <div>
                <p className="section-label">Step 4: Preview and import</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Upload the CSV, review the preview, and import only when the rows look right.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="section-label">Required fields</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Vendor ID, Vendor Name.
                </p>
              </div>
              <div>
                <p className="section-label">Optional fields</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Service Category, Sub category, Owner Name, Owner Number, Contact Person, Email,
                  POC Phone number, GST Number, PAN, Bank Account No., Account Name, IFSC Code,
                  Payment Terms, Rate Card Reference, TDS Percentage Applicable, Billing Address,
                  Current City, Service location, Established Year, Vendor Rating, Introduced by,
                  Remarks.
                </p>
              </div>
              <div>
                <p className="section-label">Update behavior</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Matching Vendor IDs update existing active vendors. New IDs create new records.
                </p>
              </div>
              <div>
                <p className="section-label">Validation rules</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Vendor Rating stays between 1 and 5, and TDS Percentage stays between 0 and 100.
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
            You are about to import {preview?.summary.validRows ?? 0} validated vendor row(s).
          </p>
          <p className="mt-2">
            Please review the preview carefully. Matching Vendor IDs will update active vendors and
            new Vendor IDs will create new records.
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
                {preview.rows.map((row) => (
                  <div
                    key={row.rowNumber}
                    className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          Row {row.rowNumber} · {row.vendorCode ?? 'No vendor ID'} ·{' '}
                          {row.vendorName ?? 'No vendor name'}
                        </p>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          {row.serviceCategory ?? 'No service category'} ·{' '}
                          {row.subCategory ?? 'No sub category'} ·{' '}
                          {row.currentCity ?? 'No city'} · {row.gstNumber ?? 'No GST'}
                        </p>
                      </div>
                      <div className="text-right text-sm text-[color:var(--text-muted)]">
                        <p className="capitalize">{row.action}</p>
                        <p>{row.vendorRating === null ? 'No rating' : `${String(row.vendorRating)}/5`}</p>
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
  );

  if (variant === 'plain') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Download the sample CSV, fill the required vendor fields, preview the file, and import
            only when the results look correct.
          </p>
          {actions}
        </div>
        {content}
      </div>
    );
  }

  return (
    <SectionCard
      title="Import vendors"
      description="Download the sample CSV, fill the required vendor fields, preview the file, and import only when the results look correct."
      actions={actions}
    >
      {content}
    </SectionCard>
  );
}
