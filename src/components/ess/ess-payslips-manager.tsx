'use client';

import { useEffect, useState } from 'react';
import { InfoCard, PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';

type EmployeePayslip = {
  id: string;
  payMonth: number;
  payYear: number;
  title: string;
  fileName: string | null;
  fileUrl: string;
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

export function EssPayslipsManager() {
  const [payslips, setPayslips] = useState<EmployeePayslip[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    requestJson<{ payslips: EmployeePayslip[] }>('/api/ess/payslips')
      .then((response) => setPayslips(response.payslips))
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : 'Unable to load payslips')
      );
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        label="ESS payslips"
        title="My payslips"
        subtitle="Download published payslips by payroll period."
      />

      {error ? <p className="feedback-error">{error}</p> : null}

      {payslips.length ? (
        <SectionCard title="Available payslips" description="Published by HR">
          <div className="table-shell divide-y divide-[color:var(--border)]">
            {payslips.map((payslip) => (
              <div
                key={payslip.id}
                className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{payslip.title}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    Period: {String(payslip.payMonth).padStart(2, '0')}/{payslip.payYear} | Added{' '}
                    {formatDisplayDate(payslip.createdAt)}
                  </p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {payslip.fileName ?? 'Payslip file'}
                  </p>
                </div>
                <a
                  href={payslip.fileUrl}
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
      ) : (
        <InfoCard label="No payslips">
          No payslips are published for your account yet.
        </InfoCard>
      )}
    </div>
  );
}
