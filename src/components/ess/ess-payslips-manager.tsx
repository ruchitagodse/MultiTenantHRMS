'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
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

type EssPayslipsManagerProps = {
  initialPayslips?: EmployeePayslip[];
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? (data as { error: { message: string } }).error.message
        : 'Request failed';
    throw new Error(message);
  }

  return data as T;
};

export function EssPayslipsManager({ initialPayslips = [] }: EssPayslipsManagerProps) {
  const [payslips, setPayslips] = useState<EmployeePayslip[]>(initialPayslips);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPayslips.length > 0) {
      return;
    }

    requestJson<{ payslips: EmployeePayslip[] }>('/api/ess/payslips')
      .then((response) => {
        setPayslips(response.payslips);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load payslips');
      });
  }, [initialPayslips.length]);

  return (
    <div className="space-y-6">
      <PageHeader
        label="ESS payslips"
        title="My payslips"
        subtitle="Download published payslips by payroll period."
        actions={
          <>
            <Link href="/ess/profile?tab=payslips" className="btn-secondary no-underline">
              Open in profile
            </Link>
            <Link href="/ess/attendance" className="btn-secondary no-underline">
              Attendance
            </Link>
          </>
        }
      />

      {error ? <p className="feedback-error">{error}</p> : null}

      {payslips.length ? (
        <SectionCard title="Available payslips" description="Published by HR">
          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[1.2fr_0.8fr_0.9fr_0.7fr]">
              <span>Payslip</span>
              <span>Period</span>
              <span>Added</span>
              <span>Action</span>
            </div>
            {payslips.map((payslip) => (
              <div
                key={payslip.id}
                className="table-grid-row lg:grid-cols-[1.2fr_0.8fr_0.9fr_0.7fr]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{payslip.title}</p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {payslip.fileName ?? 'Payslip file'}
                </p>
              </div>
              <p className="text-sm text-slate-700">
                {String(payslip.payMonth).padStart(2, '0')}/{payslip.payYear}
              </p>
              <p className="text-sm text-slate-700">{formatDisplayDate(payslip.createdAt)}</p>
                <Link href={`/ess/profile/payslips/${payslip.id}`} className="btn-secondary no-underline">
                  View details
                </Link>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="No payslips yet"
          description="Your payroll team has not published any payslips for this account."
        >
          <div className="flex flex-wrap gap-3">
            <Link href="/ess/profile?tab=payslips" className="btn-primary no-underline">
              Check payslips in profile
            </Link>
            <Link href="/ess/attendance" className="btn-secondary no-underline">
              Review attendance
            </Link>
          </div>
          <p className="mt-4 text-sm text-[color:var(--text-muted)]">
            When HR publishes a payroll period, the payslip will appear here automatically.
          </p>
        </SectionCard>
      )}
    </div>
  );
}
