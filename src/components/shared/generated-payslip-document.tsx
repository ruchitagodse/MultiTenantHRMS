import { formatDisplayDate } from '@/shared/config/date-display';

export type GeneratedPayslipLine = {
  componentId: string | null;
  componentName: string;
  componentCode: string;
  componentType: 'earning' | 'deduction';
  prorationMethod?: 'calendar_days' | 'working_days' | 'fixed_30_days';
  monthlyAmount?: number;
  lopDays?: number;
  divisor?: number;
  lopDeduction?: number;
  salaryEligibleDays?: number;
  joiningProrationApplied?: boolean;
  plannedAmount: number;
  creditedAmount: number;
};

export type GeneratedPayslipProfile = {
  companyName: string;
  companyLogoUrl: string | null;
  companyAddressLines: string[];
  employeeName: string;
  employeeCode: string | null;
  gender: string | null;
  joinDate: string | null;
  designation: string | null;
  department: string | null;
  location: string | null;
  panNumber: string | null;
  uanNumber: string | null;
  pfAccountNumber: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
};

export type GeneratedPayslipAttendance = {
  monthDays?: number;
  calendarDays?: number;
  scheduledWorkingDays?: number;
  fullPeriodScheduledWorkingDays?: number;
  workingDays?: number;
  payableDays?: number;
  lopDays?: number;
  workingDayPayableDays?: number;
  workingDayLopDays?: number;
  calendarDayPayableDays?: number;
  calendarDayLopDays?: number;
  employmentWindowStart?: string;
  employmentWindowEnd?: string;
  employmentWindowCalendarDays?: number;
  preJoiningNonServiceDays?: number;
  salaryEligibleCalendarDays?: number;
  salaryEligibleWorkingDays?: number;
  notes?: string;
};

type GeneratedPayslipDocumentProps = {
  profile: GeneratedPayslipProfile;
  periodLabel: string;
  payMonth: number;
  payYear: number;
  lines: GeneratedPayslipLine[];
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  attendance: GeneratedPayslipAttendance | null;
};

export const getGeneratedPayslipProrationDisplay = (
  lines: GeneratedPayslipLine[],
  attendance: GeneratedPayslipAttendance | null
) => {
  const prorationMethod = lines.find((line) => line.prorationMethod)?.prorationMethod ?? 'working_days';
  const calendarDays = attendance?.calendarDays ?? attendance?.monthDays;

  if (prorationMethod === 'fixed_30_days') {
    return {
      method: prorationMethod,
      basisLabel: 'Fixed Days',
      basisValue: 30
    };
  }

  if (prorationMethod === 'calendar_days') {
    return {
      method: prorationMethod,
      basisLabel: 'Calendar Days',
      basisValue: calendarDays
    };
  }

  return {
    method: prorationMethod,
    basisLabel: 'Working Days',
    basisValue:
      attendance?.fullPeriodScheduledWorkingDays ??
      attendance?.scheduledWorkingDays ??
      attendance?.workingDays
  };
};

const formatAmount = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);

const formatNetPayAmount = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);

const formatRoundOffAmount = (value: number) => {
  if (value === 0) {
    return '0.00';
  }

  const absoluteValue = formatAmount(Math.abs(value));
  return value > 0 ? `+${absoluteValue}` : `-${absoluteValue}`;
};

const smallNumbers = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const underThousandToWords = (value: number) => {
  const parts: string[] = [];
  let remaining = value;
  if (remaining >= 100) {
    parts.push(`${smallNumbers[Math.floor(remaining / 100)]} Hundred`);
    remaining %= 100;
  }
  if (remaining >= 20) {
    parts.push(tens[Math.floor(remaining / 10)]);
    remaining %= 10;
  }
  if (remaining > 0) parts.push(smallNumbers[remaining]);
  return parts.join(' ');
};

const amountInWords = (amount: number) => {
  const value = Math.max(0, Math.round(amount));
  if (value === 0) return 'Zero Rupees Only';
  const groups = [
    { divisor: 10_000_000, label: 'Crore' },
    { divisor: 100_000, label: 'Lakh' },
    { divisor: 1_000, label: 'Thousand' }
  ];
  const parts: string[] = [];
  let remaining = value;
  for (const group of groups) {
    const groupValue = Math.floor(remaining / group.divisor);
    if (groupValue > 0) {
      parts.push(`${underThousandToWords(groupValue)} ${group.label}`);
      remaining %= group.divisor;
    }
  }
  if (remaining > 0) parts.push(underThousandToWords(remaining));
  return `${parts.join(' ')} Rupees Only`;
};

function DetailCell({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="grid min-h-7 grid-cols-[44%_56%] border-b border-slate-700 last:border-b-0">
      <span className="border-r border-slate-700 px-2 py-1 font-semibold">{label}</span>
      <span className="px-2 py-1 text-center">{value === null || value === undefined || value === '' ? 'NA' : value}</span>
    </div>
  );
}

export function GeneratedPayslipDocument({
  profile,
  periodLabel,
  payMonth,
  payYear,
  lines,
  grossEarnings,
  totalDeductions,
  netPay,
  attendance
}: GeneratedPayslipDocumentProps) {
  const earnings = lines.filter((line) => line.componentType === 'earning');
  const deductions = lines.filter((line) => line.componentType === 'deduction');
  const rowCount = Math.max(earnings.length, deductions.length, 1);
  const netBeforeRoundOff = Number(netPay.toFixed(2));
  const finalNetPay = Math.max(0, Math.round(netBeforeRoundOff));
  const roundOffAmount = Number((finalNetPay - netBeforeRoundOff).toFixed(2));
  const gender = profile.gender
    ? profile.gender.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
    : 'NA';
  const prorationDisplay = getGeneratedPayslipProrationDisplay(lines, attendance);

  return (
    <div className="generated-payslip-document overflow-x-auto bg-white p-2">
      <div className="min-w-[900px] border-2 border-slate-800 bg-white text-[11px] leading-tight text-slate-950">
        <header className="grid min-h-24 grid-cols-[190px_1fr_190px] items-end border-b-2 border-slate-800 px-4 py-2">
          <div className="self-center">
            {profile.companyLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.companyLogoUrl} alt={`${profile.companyName} logo`} className="max-h-14 max-w-40 object-contain" />
            ) : (
              <p className="text-lg font-bold">{profile.companyName}</p>
            )}
          </div>
          <div className="self-center px-3 text-center">
            <h3 className="text-base font-bold">{profile.companyName}</h3>
            {profile.companyAddressLines.length > 0 ? (
              <div className="mt-1 space-y-0.5 text-[10px] font-normal leading-tight text-slate-600">
                {profile.companyAddressLines.slice(0, 2).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : null}
          </div>
          <p className="pb-1 text-right font-semibold">{periodLabel}</p>
        </header>

        <div className="grid grid-cols-[190px_1fr_190px] border-b border-slate-700 font-semibold">
          <p className="border-r border-slate-700 px-2 py-1">Payslip for the month of</p>
          <p className="border-r border-slate-700 px-2 py-1 text-center text-rose-600">Please contact HR in case of any discrepancy</p>
          <p className="px-2 py-1 text-center">{new Date(payYear, payMonth - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</p>
        </div>

        <section className="grid grid-cols-3 border-b-2 border-slate-800">
          <div className="border-r border-slate-700">
            <DetailCell label="Employee Name" value={profile.employeeName} />
            <DetailCell label="Employee Code" value={profile.employeeCode} />
            <DetailCell label="DOJ" value={profile.joinDate ? formatDisplayDate(profile.joinDate) : null} />
            <DetailCell label="UAN" value={profile.uanNumber} />
            <DetailCell label="PF Account No" value={profile.pfAccountNumber} />
          </div>
          <div className="border-r border-slate-700">
            <DetailCell label="PAN" value={profile.panNumber} />
            <DetailCell label="Gender" value={gender} />
            <DetailCell label="Designation" value={profile.designation} />
            <DetailCell label="Department" value={profile.department} />
            <DetailCell label="Location" value={profile.location} />
          </div>
          <div>
            <DetailCell label="Bank Name" value={profile.bankName} />
            <DetailCell label="Bank A/C No" value={profile.bankAccountNumber} />
            <DetailCell label={prorationDisplay.basisLabel} value={prorationDisplay.basisValue} />
            <DetailCell
              label="Working-day Payable"
              value={attendance?.workingDayPayableDays ?? attendance?.payableDays}
            />
            <DetailCell
              label="Working-day LOP"
              value={attendance?.workingDayLopDays ?? attendance?.lopDays}
            />
          </div>
        </section>

        <section>
          <div className="grid grid-cols-[1.35fr_0.8fr_0.8fr_1.15fr_0.7fr] border-b border-slate-700 bg-slate-50 text-center font-bold">
            {['Earnings', 'Monthly Rate', 'Current Month', 'Deductions', 'Total'].map((heading, index) => (
              <span key={`${heading}-${String(index)}`} className={`${index < 4 ? 'border-r border-slate-700 ' : ''}px-2 py-1.5`}>
                {heading}
              </span>
            ))}
          </div>
          {Array.from({ length: rowCount }, (_, index) => {
            const earning = earnings.at(index);
            const deduction = deductions.at(index);
            const earningMonthlyAmount = earning?.monthlyAmount ?? earning?.plannedAmount ?? 0;
            return (
              <div key={index} className="grid min-h-7 grid-cols-[1.35fr_0.8fr_0.8fr_1.15fr_0.7fr] border-b border-slate-700">
                <span className="border-r border-slate-700 px-2 py-1">{earning?.componentName ?? ''}</span>
                <span className="border-r border-slate-700 px-2 py-1 text-right">{earning ? formatAmount(earningMonthlyAmount) : ''}</span>
                <span className="border-r border-slate-700 px-2 py-1 text-right">
                  {earning ? formatAmount(earning.creditedAmount) : ''}
                </span>
                <span className="border-r border-slate-700 px-2 py-1">{deduction?.componentName ?? ''}</span>
                <span className="px-2 py-1 text-right">{deduction ? formatAmount(Math.abs(deduction.creditedAmount)) : ''}</span>
              </div>
            );
          })}
          <div className="grid grid-cols-[1.35fr_0.8fr_0.8fr_1.15fr_0.7fr] border-b border-slate-700 font-bold">
            <span className="border-r border-slate-700 px-2 py-1">Gross Earnings</span>
            <span className="border-r border-slate-700 px-2 py-1 text-right" />
            <span className="border-r border-slate-700 px-2 py-1 text-right">{formatAmount(grossEarnings)}</span>
            <span className="border-r border-slate-700 px-2 py-1">Total Deductions</span>
            <span className="px-2 py-1 text-right">{formatAmount(totalDeductions)}</span>
          </div>
          <div className="grid grid-cols-[4fr_1fr] border-b border-slate-700 font-bold">
            <span className="border-r border-slate-700 px-2 py-1">Net Before Round-Off</span>
            <span className="px-2 py-1 text-right">{formatAmount(netBeforeRoundOff)}</span>
          </div>
          <div className="grid grid-cols-[4fr_1fr] border-b border-slate-700 font-bold">
            <span className="border-r border-slate-700 px-2 py-1">Round Off</span>
            <span className="px-2 py-1 text-right">{formatRoundOffAmount(roundOffAmount)}</span>
          </div>
          <div className="grid grid-cols-[4fr_1fr] border-b border-slate-700 font-bold">
            <span className="border-r border-slate-700 px-2 py-1">Net Salary Payable</span>
            <span className="px-2 py-1 text-right">{formatNetPayAmount(finalNetPay)}</span>
          </div>
          <p className="px-2 py-1 font-bold">Net Salary Payable (In Words): {amountInWords(finalNetPay)}</p>
        </section>
      </div>
      <p className="mt-5 text-center text-[11px] font-bold">
        This is an autogenerated statement and does not require signature.
      </p>
    </div>
  );
}
