import Link from 'next/link';
import { notFound } from 'next/navigation';
import { InfoCard, PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssEmployeePayslipDetail } from '@/modules/employees';
import { formatDisplayDate } from '@/shared/config/date-display';
import { NotFoundError } from '@/shared/errors';

type PayslipDetailPageProps = {
  params: Promise<{
    payslipId: string;
  }>;
};

const formatMoney = (value: number | null) =>
  value === null ? 'Not available' : value.toFixed(2);

export default async function EssPayslipDetailPage({ params }: PayslipDetailPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { payslipId } = await params;
  const detail = await getEssEmployeePayslipDetail(payslipId, session).catch((error: unknown) => {
    if (error instanceof NotFoundError) {
      return null;
    }

    throw error;
  });

  if (!detail) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payslip details"
        title={detail.title}
        subtitle="Review your payroll summary, attendance context, and salary lines."
        actions={
          <Link href="/ess/profile?tab=payslips" className="btn-secondary no-underline">
            Back to payslips
          </Link>
        }
      />

      <SectionCard title="Pay summary" description="Key values for this payslip.">
        <div className="grid gap-4 md:grid-cols-3">
          <InfoCard label="Gross earnings">
            <p className="text-2xl font-semibold text-slate-900">{formatMoney(detail.grossEarnings)}</p>
          </InfoCard>
          <InfoCard label="Total deductions">
            <p className="text-2xl font-semibold text-slate-900">{formatMoney(detail.totalDeductions)}</p>
          </InfoCard>
          <InfoCard label="Net pay">
            <p className="text-2xl font-semibold text-emerald-700">{formatMoney(detail.netPay)}</p>
          </InfoCard>
        </div>
      </SectionCard>

      <SectionCard title="Payroll information" description="Period and payroll run details.">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 text-sm text-[color:var(--text-muted)]">
            <p>
              <strong className="text-slate-900">Period:</strong> {detail.periodLabel}
            </p>
            <p>
              <strong className="text-slate-900">Payroll month:</strong>{' '}
              {String(detail.payMonth).padStart(2, '0')}/{detail.payYear}
            </p>
            {detail.startDate && detail.endDate ? (
              <p>
                <strong className="text-slate-900">Period range:</strong>{' '}
                {formatDisplayDate(detail.startDate)} - {formatDisplayDate(detail.endDate)}
              </p>
            ) : null}
            <p>
              <strong className="text-slate-900">Published:</strong>{' '}
              {detail.publishedAt ? formatDisplayDate(detail.publishedAt) : 'Not published'}
            </p>
            <p>
              <strong className="text-slate-900">Generated on:</strong>{' '}
              {formatDisplayDate(detail.createdAt)}
            </p>
          </div>

          <div className="space-y-2 text-sm text-[color:var(--text-muted)]">
            <p>
              <strong className="text-slate-900">Source:</strong>{' '}
              {detail.source === 'payroll' ? 'Payroll run' : 'Legacy manual payslip'}
            </p>
            {detail.payrollRun ? (
              <p>
                <strong className="text-slate-900">Payroll run:</strong>{' '}
                {detail.payrollRun.status} ({detail.payrollRun.runType})
              </p>
            ) : null}
            <p>
              <strong className="text-slate-900">File name:</strong>{' '}
              {detail.fileName ?? 'Not set'}
            </p>
            {detail.assignment ? (
              <>
                <p>
                  <strong className="text-slate-900">Salary structure:</strong>{' '}
                  {detail.assignment.salaryStructureName}
                </p>
                <p>
                  <strong className="text-slate-900">Monthly gross:</strong>{' '}
                  {formatMoney(detail.assignment.monthlyGross)}
                </p>
                <p>
                  <strong className="text-slate-900">Monthly CTC:</strong>{' '}
                  {formatMoney(detail.assignment.monthlyCtc)}
                </p>
              </>
            ) : null}
          </div>
        </div>
      </SectionCard>

      {detail.attendanceSummary ? (
        <SectionCard title="Attendance summary" description="Attendance used for payroll calculation.">
          <div className="grid gap-4 md:grid-cols-4">
            <InfoCard label="Working days">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.workingDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="Off days">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.offDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="Present days">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.presentDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="Paid leave">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.paidLeaveDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="LOP days">
              <p className="text-2xl font-semibold text-rose-700">{detail.attendanceSummary.lopDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="Absent days">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.absentDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="Holiday days">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.holidayDays ?? '-'}</p>
            </InfoCard>
            <InfoCard label="Payable days">
              <p className="text-2xl font-semibold text-slate-900">{detail.attendanceSummary.payableDays ?? '-'}</p>
            </InfoCard>
          </div>
          {detail.attendanceSummary.notes ? (
            <p className="mt-4 text-sm text-[color:var(--text-muted)]">{detail.attendanceSummary.notes}</p>
          ) : null}
        </SectionCard>
      ) : null}

      {detail.source === 'payroll' ? (
        <SectionCard title="Salary lines" description="Component-by-component payroll breakdown.">
          {detail.lines.length ? (
            <div className="table-shell">
              <div className="table-grid-header lg:grid-cols-[1.5fr_0.75fr_0.8fr_0.8fr_0.6fr_0.6fr]">
                <span>Component</span>
                <span>Code</span>
                <span>Type</span>
                <span>Mode</span>
                <span>Planned</span>
                <span>Credited</span>
              </div>
              {detail.lines.map((line) => (
                <div
                  key={`${line.componentCode}-${line.componentId ?? 'custom'}`}
                  className="table-grid-row lg:grid-cols-[1.5fr_0.75fr_0.8fr_0.8fr_0.6fr_0.6fr]"
                >
                  <span className="font-medium text-slate-900">{line.componentName}</span>
                  <span className="text-[color:var(--text-muted)]">{line.componentCode}</span>
                  <span>
                    <span
                      className={line.componentType === 'earning' ? 'status-pill-success' : 'status-pill-neutral'}
                    >
                      {line.componentType}
                    </span>
                  </span>
                  <span className="text-[color:var(--text-muted)]">{line.calculationMode}</span>
                  <span className="text-[color:var(--text-muted)]">
                    {line.plannedAmount.toFixed(2)}
                  </span>
                  <span className={line.creditedAmount < 0 ? 'font-semibold text-rose-700' : 'font-semibold text-slate-900'}>
                    {line.creditedAmount.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <InfoCard label="No lines">No salary lines were captured for this payslip.</InfoCard>
          )}
        </SectionCard>
      ) : (
        <InfoCard label="Legacy payslip">
          This older payslip was uploaded manually, so detailed payroll lines are not available here.
        </InfoCard>
      )}
    </div>
  );
}
