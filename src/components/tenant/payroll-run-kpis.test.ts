import { describe, expect, it } from 'vitest';
import { getPayrollRunKpis } from './payroll-run-kpis';

describe('payroll run KPIs', () => {
  it('aggregates saved net pay without subtracting PT again', () => {
    expect(getPayrollRunKpis([
      { earningsTotal: 10000, deductionsTotal: 1200, netPay: 8800, calculationSummary: {
        lines: [
          { componentCode: 'PT', componentName: 'Professional tax', componentType: 'deduction', creditedAmount: 200, amount: 200 },
          { componentCode: 'TDS', componentName: 'Income tax', componentType: 'deduction', creditedAmount: 1000, amount: 1000 }
        ]
      } },
      { earningsTotal: 12000, deductionsTotal: 200, netPay: 11800, calculationSummary: {
        lines: [{ componentCode: 'PROFESSIONAL_TAX', componentName: 'Tax', componentType: 'deduction', creditedAmount: -200, amount: -200 }]
      } }
    ])).toEqual({ employees: 2, gross: null, earnings: 22000, deductions: 1400, professionalTax: 400, payable: 20600 });
  });

  it('recognizes PT by name, uses credited amounts and excludes earning lines', () => {
    expect(getPayrollRunKpis([{ earningsTotal: 1000, deductionsTotal: 150, netPay: 850, calculationSummary: {
      lines: [
        { componentCode: 'TAX_1', componentName: 'Professional Tax', componentType: 'deduction', creditedAmount: 150, amount: 200 },
        { componentCode: 'PT', componentName: 'Refund', componentType: 'earning', creditedAmount: 200, amount: 200 }
      ]
    } }]).professionalTax).toBe(150);
  });

  it('handles missing breakdowns, legacy PT amounts and paise without floating point drift', () => {
    expect(getPayrollRunKpis([
      { earningsTotal: 0.1, deductionsTotal: 0, netPay: 0.1, calculationSummary: null },
      { earningsTotal: 0.4, deductionsTotal: 0.2, netPay: 0.2, calculationSummary: {
        lines: [{ componentCode: 'P.T.', componentName: 'PT', componentType: 'deduction', amount: 0.2 }]
      } }
    ])).toEqual({ employees: 2, gross: null, earnings: 0.5, deductions: 0.2, professionalTax: 0.2, payable: 0.3 });
    expect(getPayrollRunKpis([])).toEqual({ employees: 0, gross: 0, earnings: 0, deductions: 0, professionalTax: 0, payable: 0 });
  });

  it('uses actual monthly earnings and bonuses before attendance adjustments, excluding deductions', () => {
    const totals = getPayrollRunKpis([{ earningsTotal: 8500, deductionsTotal: 200, netPay: 8300,
      calculationSummary: { lines: [
        { componentCode: 'BASIC', componentName: 'Basic', componentType: 'earning', monthlyAmount: 10000, creditedAmount: 7500, amount: 7500 },
        { componentCode: 'BONUS', componentName: 'Bonus', componentType: 'earning', monthlyAmount: 1000, creditedAmount: 1000, amount: 1000 },
        { componentCode: 'PT', componentName: 'Professional tax', componentType: 'deduction', monthlyAmount: 200, amount: 200 }
      ] } }]);
    expect(totals).toMatchObject({ gross: 11000, earnings: 8500, deductions: 200, payable: 8300 });
  });

  it('reconstructs an original amount only when its saved adjustment is available', () => {
    const employee = { earningsTotal: 7500, deductionsTotal: 0, netPay: 7500, calculationSummary: { lines: [
      { componentCode: 'BASIC', componentName: 'Basic', componentType: 'earning' as const, creditedAmount: 7500, amount: 7500, lopDeduction: 2500 }
    ] } };
    expect(getPayrollRunKpis([employee]).gross).toBe(10000);
    expect(getPayrollRunKpis([{ ...employee, calculationSummary: null }]).gross).toBeNull();
  });
});
