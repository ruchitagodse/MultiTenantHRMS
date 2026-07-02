'use client';

import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';

export type OrganizationDocument = {
  id: string;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  visibleToEmployee: boolean;
  createdAt: string;
  versionNumber: number;
};

type EssHrPoliciesManagerProps = {
  initialData: {
    organizationDocuments: OrganizationDocument[];
  };
};

function OrganizationPoliciesSection({
  organizationDocuments
}: {
  organizationDocuments: OrganizationDocument[];
}) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  return (
    <SectionCard
      title="HR Policies"
      description="Organization-wide policies published by HR and tenant admins."
    >
      <div className="table-shell overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Sr No</th>
              <th className="px-4 py-3 font-semibold">HR Policies</th>
              <th className="px-4 py-3 font-semibold">Version</th>
              <th className="px-4 py-3 font-semibold">Added</th>
              <th className="px-4 py-3 font-semibold">View</th>
            </tr>
          </thead>
          <tbody>
            {organizationDocuments.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-[color:var(--text-muted)]">
                  No HR Policies have been shared yet.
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
                  <td className="px-4 py-4 text-[color:var(--text-muted)]">
                    v{document.versionNumber}
                  </td>
                  <td className="px-4 py-4 text-[color:var(--text-muted)]">
                    {formatDisplayDate(document.createdAt, '--', dateDisplaySettings)}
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
  );
}

export function EssHrPoliciesManager({ initialData }: EssHrPoliciesManagerProps) {
  const { organizationDocuments } = initialData;

  return (
    <div className="space-y-6">
      <PageHeader
        label="ESS HR Policies"
        title="HR Policies"
        subtitle="View the policies and notices shared for employees in this tenant."
      />
      <OrganizationPoliciesSection organizationDocuments={organizationDocuments} />
    </div>
  );
}
