'use client';

import { useEffect, useState } from 'react';
import { InfoCard, PageHeader, SectionCard } from '@/components/ui/workspace-primitives';

type EmployeeDocument = {
  id: string;
  title: string;
  fileName: string | null;
  fileUrl: string;
  notes: string | null;
  createdAt: string;
  category: {
    id: string;
    name: string;
  };
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include'
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

export function EssDocumentsManager() {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    requestJson<{ documents: EmployeeDocument[] }>('/api/ess/documents')
      .then((response) => setDocuments(response.documents))
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : 'Unable to load documents')
      );
  }, []);

  const grouped = documents.reduce<Record<string, EmployeeDocument[]>>((accumulator, document) => {
    accumulator[document.category.name] = accumulator[document.category.name] ?? [];
    accumulator[document.category.name].push(document);
    return accumulator;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        label="ESS documents"
        title="My documents"
        subtitle="Download employee-visible documents grouped by the HR document category master."
      />

      {error ? <p className="feedback-error">{error}</p> : null}

      {Object.keys(grouped).length ? (
        Object.entries(grouped).map(([category, items]) => (
          <SectionCard key={category} title={category} description="Available downloads">
            <div className="table-shell divide-y divide-[color:var(--border)]">
              {items.map((document) => (
                <div
                  key={document.id}
                  className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{document.title}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {document.fileName ?? 'Document file'} | Added{' '}
                      {document.createdAt.slice(0, 10)}
                    </p>
                    {document.notes ? (
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {document.notes}
                      </p>
                    ) : null}
                  </div>
                  <a
                    href={document.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary no-underline"
                  >
                    Download
                  </a>
                </div>
              ))}
            </div>
          </SectionCard>
        ))
      ) : (
        <InfoCard label="No documents">
          HR has not published any employee-visible documents for you yet.
        </InfoCard>
      )}
    </div>
  );
}
