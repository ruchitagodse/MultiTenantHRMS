import { describe, expect, it } from 'vitest';
import {
  getGeneratedPayslipProrationDisplay,
  type GeneratedPayslipLine
} from './generated-payslip-document';

const buildLine = (prorationMethod: GeneratedPayslipLine['prorationMethod']): GeneratedPayslipLine => ({
  componentId: 'basic',
  componentName: 'Basic',
  componentCode: 'BASIC',
  componentType: 'earning',
  prorationMethod,
  plannedAmount: 30_000,
  creditedAmount: 30_000
});

const attendance = {
  monthDays: 31,
  calendarDays: 31,
  scheduledWorkingDays: 25,
  workingDays: 24,
  workingDayPayableDays: 20,
  workingDayLopDays: 4,
  calendarDayPayableDays: 26,
  calendarDayLopDays: 5
};

describe('getGeneratedPayslipProrationDisplay', () => {
  it('shows the fixed divisor and fixed-day payable values', () => {
    expect(getGeneratedPayslipProrationDisplay([buildLine('fixed_30_days')], attendance)).toEqual({
      method: 'fixed_30_days',
      basisLabel: 'Fixed Days',
      basisValue: 30
    });
  });

  it('shows the actual month length for calendar-day proration', () => {
    expect(getGeneratedPayslipProrationDisplay([buildLine('calendar_days')], attendance)).toEqual({
      method: 'calendar_days',
      basisLabel: 'Calendar Days',
      basisValue: 31
    });
  });

  it('shows scheduled working days for working-day proration', () => {
    expect(getGeneratedPayslipProrationDisplay([buildLine('working_days')], attendance)).toEqual({
      method: 'working_days',
      basisLabel: 'Working Days',
      basisValue: 25
    });
  });
});
