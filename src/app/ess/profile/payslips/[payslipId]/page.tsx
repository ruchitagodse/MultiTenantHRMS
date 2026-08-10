import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PayslipPrintButton } from '@/components/ess/payslip-print-button';
import { GeneratedPayslipDocument } from '@/components/shared/generated-payslip-document';
import { InfoCard, PageHeader } from '@/components/ui/workspace-primitives';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssEmployeePayslipDetail } from '@/modules/employees';
import { NotFoundError } from '@/shared/errors';

type PayslipDetailPageProps = {
  params: Promise<{
    payslipId: string;
  }>;
};

export default async function EssPayslipDetailPage({ params }: PayslipDetailPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { payslipId } = await params;
  const detail = await getEssEmployeePayslipDetail(payslipId, session).catch((error: unknown) => {
    if (error instanceof NotFoundError) return null;
    throw error;
  });

  if (!detail) notFound();

  if (detail.source === 'legacy') {
    return (
      <div className="space-y-6">
        <PageHeader
          label="Payslip details"
          title={detail.title}
          subtitle="This payslip was uploaded as a document by your payroll team."
          actions={
            <Link href="/ess/profile?tab=payslips" className="btn-secondary no-underline">
              Back to payslips
            </Link>
          }
        />
        <InfoCard label="Legacy payslip">
          <p className="mb-4">Open the original uploaded document to review this payslip.</p>
          <a href={detail.fileUrl} target="_blank" rel="noreferrer" className="btn-primary no-underline">
            Open payslip
          </a>
        </InfoCard>
      </div>
    );
  }

  return (
    <div className="payslip-page space-y-5 print:space-y-0">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 12mm; }
          body:has(.payslip-page) { background: #fff !important; }
          body:has(.payslip-page) .app-shell-frame { display: block !important; }
          body:has(.payslip-page) .app-shell-frame > aside,
          body:has(.payslip-page) .app-shell-frame > div > header { display: none !important; }
          body:has(.payslip-page) .app-shell-frame > div > div { padding: 0 !important; background: #fff !important; }
          body:has(.payslip-page) .app-shell-frame section { break-inside: avoid; }
          body:has(.payslip-page) .generated-payslip-document { padding: 0 !important; overflow: visible !important; }
          body:has(.payslip-page) .generated-payslip-document > div { min-width: 0 !important; }
        }
      `}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/ess/profile?tab=payslips" className="btn-secondary no-underline">
          Back to payslips
        </Link>
        <PayslipPrintButton />
      </div>

      <article className="mx-auto max-w-6xl bg-white p-3 shadow-sm ring-1 ring-slate-200 print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <GeneratedPayslipDocument
          profile={{
            companyName: detail.company.name,
            companyLogoUrl: detail.company.logoUrl,
            companyAddressLines: detail.company.officeAddressLines,
            employeeName: detail.employee.name,
            employeeCode: detail.employee.code,
            gender: detail.employee.gender,
            joinDate: detail.employee.joinDate,
            designation: detail.employee.designation,
            department: detail.employee.department,
            location: detail.employee.location,
            panNumber: detail.employee.panNumber,
            uanNumber: detail.employee.uanNumber,
            pfAccountNumber: detail.employee.pfAccountNumber,
            bankName: detail.employee.bankName,
            bankAccountNumber: detail.employee.bankAccountNumber
          }}
          periodLabel={detail.periodLabel}
          payMonth={detail.payMonth}
          payYear={detail.payYear}
          lines={detail.lines}
          grossEarnings={detail.grossEarnings}
          totalDeductions={detail.totalDeductions}
          netPay={detail.netPay}
          attendance={detail.attendanceSummary}
        />
      </article>
    </div>
  );
}
