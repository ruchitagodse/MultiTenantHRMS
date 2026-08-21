'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';

type Item = {
  documentType: string;
  status: string;
  documentId: string | null;
  isGenerated: boolean;
  issuedAt: string | null;
  archivedAt: string | null;
  document: { id: string; fileName: string; fileUrl: string } | null;
  isRequired: boolean;
};

const documentTooltips: Record<string, string> = {
  resignation_letter: 'The employee’s formal resignation submitted to begin the exit process.',
  resignation_acceptance_letter: 'The employer’s written acknowledgement and acceptance of the resignation.',
  termination_letter: 'Formal notice confirming the termination decision and effective date.',
  absconding_no_contact_notice: 'Documents the no-contact process and the employee’s absconding status.',
  relieving_letter: 'Confirms the employee has been released from duties after completing exit requirements.',
  experience_letter: 'Summarises the employee’s role and employment period.',
  final_settlement_sheet: 'Records final salary, deductions, recoveries, and net settlement.',
  asset_handover_form: 'Confirms return or handover of company assets.',
  exit_interview_form: 'Records the exit interview and employee feedback.',
  no_dues_acknowledgement: 'Confirms relevant departments have no outstanding dues.',
  payment_acknowledgement: 'Confirms the employee received the final settlement payment.',
  cheque_copy: 'Supporting proof of final settlement payment when paid by cheque.'
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers }
  });
  const data: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    throw new Error(
      typeof data === 'object' &&
        data &&
        'error' in data &&
        typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? (data as { error: { message: string } }).error.message
        : 'Request failed'
    );
  }
  return data as T;
}

export function ExitDocumentsWorkspace({ exitCaseId, onBack }: { exitCaseId: string; onBack?: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [archiveTarget, setArchiveTarget] = useState<string | null>(null);
  const [uploadingDocumentType, setUploadingDocumentType] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = async () => {
    setLoading(true);
    try {
      const response = await api<{ documents: Item[] }>(`/api/tenant/exit/cases/${exitCaseId}/documents`);
      setItems(response.documents);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [exitCaseId]);

  const uploadSelectedDocuments = () => {
    const selectedDocuments = Object.entries(files).filter((entry): entry is [string, File] => Boolean(entry[1]));
    if (!selectedDocuments.length) {
      setError('Choose at least one file first.');
      return;
    }
    startTransition(async () => {
      const uploadedTypes: string[] = [];
      const failures: string[] = [];
      try {
        for (const [documentType, file] of selectedDocuments) {
          setUploadingDocumentType(documentType);
          const form = new FormData();
          form.append('file', file);
          form.append('documentType', documentType);
          const response = await fetch(`/api/tenant/exit/cases/${exitCaseId}/documents`, {
            method: 'POST',
            credentials: 'include',
            body: form
          });
          const created = await response.json();
          if (!response.ok) {
            failures.push(`${documentType.replaceAll('_', ' ')}: ${created?.error?.message ?? 'upload failed'}`);
            continue;
          }
          uploadedTypes.push(documentType);
        }
        setFiles((current) => Object.fromEntries(Object.entries(current).filter(([documentType]) => !uploadedTypes.includes(documentType))));
        setError(null);
        setNotice(uploadedTypes.length ? `${uploadedTypes.length} document${uploadedTypes.length === 1 ? '' : 's'} uploaded and linked successfully.` : null);
        if (failures.length) setError(`Some uploads could not be completed: ${failures.join('; ')}`);
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to upload the selected documents.');
      } finally {
        setUploadingDocumentType(null);
      }
    });
  };

  const archiveDocument = (documentType: string) => {
    setArchiveTarget(null);
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await api(`/api/tenant/exit/cases/${exitCaseId}/documents`, {
          method: 'POST',
          body: JSON.stringify({ action: 'archive', documentType })
        });
        setNotice('Document archived. Its file and audit history have been preserved.');
        load();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to archive document.');
      }
    });
  };

  const issue = (documentType: string) =>
    startTransition(async () => {
      try {
        await api(`/api/tenant/exit/cases/${exitCaseId}/documents`, {
          method: 'POST',
          body: JSON.stringify({ action: 'issue', documentType })
        });
        setNotice('Document issued successfully.');
        load();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to issue document.');
      }
    });

  return (
    <div className="space-y-6">
      <PageHeader
        label="Exit"
        title="Exit documents"
        subtitle="Upload, link, and issue required exit paperwork."
        actions={
          onBack ? (
            <button type="button" onClick={onBack} className="btn-secondary" title="Return to the exit cases list">
              Back to cases
            </button>
          ) : (
            <Link href="/app/exit/cases" className="btn-secondary no-underline" title="Return to the exit cases list">
              Back to cases
            </Link>
          )
        }
      />
      {notice ? <p className="feedback-success">{notice}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      <SectionCard
        title="Exit documents"
        description="Required documents block readiness; optional documents can still be uploaded when relevant."
      >
        {loading ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-[color:var(--text-muted)]" role="status" aria-live="polite">
            <span className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-[color:var(--brand)]" aria-hidden="true" />
            Loading exit documents...
          </div>
        ) : <div className="space-y-3">
          {Object.values(files).some(Boolean) ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4"><p className="text-sm text-blue-900">{Object.values(files).filter(Boolean).length} document{Object.values(files).filter(Boolean).length === 1 ? '' : 's'} queued for upload.</p><button type="button" className="btn-primary" disabled={pending} onClick={uploadSelectedDocuments}>{uploadingDocumentType ? `Uploading ${uploadingDocumentType.replaceAll('_', ' ')}...` : 'Upload selected documents'}</button></div> : null}
          {items.map((item) => (
            <div key={item.documentType} className="rounded-xl border border-[color:var(--border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1 font-semibold capitalize text-slate-900">{item.documentType.replaceAll('_', ' ')}{item.isRequired ? <span className="text-red-600" title="Required to complete this exit case" aria-label="Required">*</span> : null}<span className="inline-flex size-4 cursor-help items-center justify-center rounded-full border border-slate-400 text-[10px] font-bold text-slate-600" title={documentTooltips[item.documentType] ?? 'Required document for this exit case.'} aria-label={`About ${item.documentType.replaceAll('_', ' ')}`}>i</span></p>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    Status: <span className="capitalize font-medium" title="Shows whether this document is missing, ready, issued, or archived.">{item.status.replaceAll('_', ' ')}</span>
                  </p>
                  {!item.isRequired ? <p className="mt-1 text-xs font-medium text-slate-500">Optional document</p> : null}
                  {item.document ? (
                    <p className="mt-1 flex items-center gap-2 text-sm">
                      <a
                        href={item.document.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand hover:underline font-semibold"
                        title={`Open ${item.document.fileName} in a new tab`}
                      >
                        📄 View File: {item.document.fileName}
                      </a>
                      <button type="button" className="inline-flex size-6 items-center justify-center rounded-full text-lg leading-none text-amber-700 hover:bg-amber-50" aria-label={`Archive ${item.document.fileName}`} title="Archive this document while preserving its record" disabled={pending} onClick={() => setArchiveTarget(item.documentType)}>×</button>
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  {item.status !== 'issued' && (
                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        type="file"
                        aria-label={`Choose file for ${item.documentType}`}
                        title="Choose the file to attach to this required document."
                        className="control-input w-64 text-xs"
                        onChange={(e) =>
                          setFiles({ ...files, [item.documentType]: e.target.files?.[0] ?? null })
                        }
                      />
                      {files[item.documentType] ? <span className="max-w-48 truncate text-xs font-medium text-blue-800" title={files[item.documentType]?.name}>Queued: {files[item.documentType]?.name}</span> : null}
                      {item.documentId && (
                        <button
                          className="btn-primary"
                          disabled={pending}
                          onClick={() => issue(item.documentType)}
                          title="Mark this linked document as formally issued."
                        >
                          Issue
                        </button>
                      )}
                    </div>
                  )}
                  {item.status === 'issued' && (
                    <span className="text-sm font-semibold text-emerald-700" title="This document has been formally issued.">Issued</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>}
      </SectionCard>
      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive document?"
        message="This preserves the document file and audit history. You can upload a replacement afterwards."
        confirmLabel="Archive document"
        confirmButtonClassName="btn-secondary"
        pending={pending}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => { if (archiveTarget) archiveDocument(archiveTarget); }}
      />
    </div>
  );
}
