type PayrollKpiEmployee = {
  earningsTotal: number;
  deductionsTotal: number;
  netPay: number;
  calculationSummary: {
    lines?: Array<{
      componentCode: string;
      componentName: string;
      componentType: 'earning' | 'deduction';
      creditedAmount?: number;
      monthlyAmount?: number;
      lopDeduction?: number;
      amount: number;
    }>;
  } | null;
};

const toPaise = (amount: number) => Math.round(amount * 100);
const isProfessionalTax = (value: string) => {
  const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return normalized === 'PT' || normalized === 'PROFESSIONALTAX';
};

export const getPayrollRunKpis = (employees: PayrollKpiEmployee[]) => {
  let earnings = 0;
  let deductions = 0;
  let professionalTax = 0;
  let payable = 0;
  let gross = 0;
  let grossAvailable = true;

  for (const employee of employees) {
    earnings += toPaise(employee.earningsTotal);
    deductions += toPaise(employee.deductionsTotal);
    payable += toPaise(employee.netPay);
    const earningLines = employee.calculationSummary?.lines?.filter(line => line.componentType === 'earning') ?? [];
    if (earningLines.length === 0 && employee.earningsTotal !== 0) grossAvailable = false;
    for (const line of earningLines) {
      const originalAmount = line.monthlyAmount ?? (line.lopDeduction != null
        ? (line.creditedAmount ?? line.amount) + line.lopDeduction : null);
      if (originalAmount == null) grossAvailable = false;
      else gross += toPaise(Math.max(0, originalAmount));
    }
    for (const line of employee.calculationSummary?.lines ?? []) {
      if (line.componentType === 'deduction' &&
          (isProfessionalTax(line.componentCode) || isProfessionalTax(line.componentName))) {
        professionalTax += toPaise(Math.abs(line.creditedAmount ?? line.amount));
      }
    }
  }

  return {
    employees: employees.length,
    gross: grossAvailable ? gross / 100 : null,
    earnings: earnings / 100,
    deductions: deductions / 100,
    professionalTax: professionalTax / 100,
    payable: payable / 100
  };
};
