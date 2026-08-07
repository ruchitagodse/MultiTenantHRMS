import { describe, expect, it } from 'vitest';
import {
  getPayrollPeriodCurrentStage,
  getPayrollPeriodJourney,
  getPayrollPeriodNextAction,
  getPayrollPeriodProgress,
  getPayrollPeriodStatusLabel
} from './payroll-workflow-utils';

describe('payroll period workflow', () => {
  const cases = [
    ['open', 'Not started', 'Finalize attendance', 'Finalize attendance', 1, 0],
    ['attendance_frozen', 'Attendance finalized', 'Lock adjustments', 'Lock adjustments', 2, 1],
    ['input_frozen', 'Adjustments locked', 'Generate payroll preview', 'Generate payroll preview', 3, 2],
    ['draft_calculated', 'Payroll preview ready', 'Approve payroll', 'Approve payroll', 4, 3],
    ['approved', 'Approved for closure', 'Close payroll', 'Close payroll', 5, 4],
    ['finalized', 'Payroll closed', 'Payroll closed', null, 5, -1]
  ] as const;

  it.each(cases)(
    'maps %s to the correct stage and progress',
    (status, statusLabel, currentStage, nextAction, progress, currentStepIndex) => {
      expect(getPayrollPeriodStatusLabel(status)).toBe(statusLabel);
      expect(getPayrollPeriodCurrentStage(status)).toBe(currentStage);
      expect(getPayrollPeriodNextAction(status)).toBe(nextAction);
      expect(getPayrollPeriodProgress(status)).toBe(progress);

      const journey = getPayrollPeriodJourney(status);
      if (currentStepIndex === -1) {
        expect(journey.every((step) => step.state === 'complete')).toBe(true);
      } else {
        expect(journey[currentStepIndex]?.state).toBe('current');
        expect(journey.slice(0, currentStepIndex).every((step) => step.state === 'complete')).toBe(true);
        expect(journey.slice(currentStepIndex + 1).every((step) => step.state === 'pending')).toBe(true);
      }
    }
  );
});
