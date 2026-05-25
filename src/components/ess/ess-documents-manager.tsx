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

type OrganizationDocument = {
  id: string;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  visibleToEmployee: boolean;
  createdAt: string;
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
  const [organizationDocuments, setOrganizationDocuments] = useState<OrganizationDocument[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    requestJson<{
      documents: EmployeeDocument[];
      organizationDocuments?: OrganizationDocument[];
    }>('/api/ess/documents')
      .then((response) => {
        setDocuments(response.documents);
        setOrganizationDocuments(response.organizationDocuments ?? []);
      })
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
        title="Documents"
        subtitle="View HR-shared organization documents and your employee-specific documents."
      />

      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="HR Documents"
        description="Organization-wide documents published by HR and tenant admins."
      >
        <div className="table-shell overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Sr No</th>
                <th className="px-4 py-3 font-semibold">HR Document</th>
                <th className="px-4 py-3 font-semibold">View</th>
              </tr>
            </thead>
            <tbody>
              {organizationDocuments.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No HR documents have been shared yet.
                  </td>
                </tr>
              ) : (
                organizationDocuments.map((document, index) => (
                  <tr key={document.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">{index + 1}</td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">{document.title}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">{document.fileName}</p>
                    </td>
                    <td className="px-4 py-4">
                      <a
                        href={document.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-accent !rounded-full !px-5 !py-2 no-underline"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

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
