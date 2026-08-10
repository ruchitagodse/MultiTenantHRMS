export type PayrollJourneyStepState = 'complete' | 'current' | 'pending';

type JourneyStep = {
  key: string;
  label: string;
  description: string;
};

const PERIOD_STEPS: JourneyStep[] = [
  {
    key: 'attendance',
    label: 'Finalize attendance',
    description: 'Open the monthly attendance report, review the month, and finalize it into payroll.'
  },
  {
    key: 'adjustments',
    label: 'Lock adjustments',
    description: 'Capture bonuses, deductions, and other payroll inputs.'
  },
  {
    key: 'preview',
    label: 'Generate payroll preview',
    description: "Calculate the month's payroll preview from frozen data."
  },
  {
    key: 'approval',
    label: 'Approve payroll',
    description: 'Review totals and approve the payroll for closure.'
  },
  {
    key: 'closure',
    label: 'Close payroll',
    description: 'Finalize payroll and make payslips available.'
  }
];

const PERIOD_STATUS_LABELS: Record<string, string> = {
  open: 'Not started',
  attendance_frozen: 'Attendance finalized',
  input_frozen: 'Adjustments locked',
  draft_calculated: 'Payroll preview ready',
  approved: 'Approved for closure',
  finalized: 'Payroll closed'
};

const PERIOD_CURRENT_STAGES: Record<string, string> = {
  open: 'Finalize attendance',
  attendance_frozen: 'Lock adjustments',
  input_frozen: 'Generate payroll preview',
  draft_calculated: 'Approve payroll',
  approved: 'Close payroll',
  finalized: 'Payroll closed'
};

const PERIOD_NEXT_ACTIONS: Record<string, string | null> = {
  open: 'Finalize attendance',
  attendance_frozen: 'Lock adjustments',
  input_frozen: 'Generate payroll preview',
  draft_calculated: 'Approve payroll',
  approved: 'Close payroll',
  finalized: null
};

const RUN_STATUS_LABELS: Record<string, string> = {
  draft: 'Payroll preview ready',
  reviewed: 'Approved for closure',
  finalized: 'Payroll closed'
};

const STATUS_INDEX: Record<string, number> = {
  open: 0,
  attendance_frozen: 1,
  input_frozen: 2,
  draft_calculated: 3,
  approved: 4,
  finalized: 5
};

export const getPayrollPeriodStatusLabel = (status: string) =>
  PERIOD_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');

export const getPayrollPeriodCurrentStage = (status: string) =>
  PERIOD_CURRENT_STAGES[status] ?? 'Finalize attendance';

export const getPayrollPeriodNextAction = (status: string) =>
  PERIOD_NEXT_ACTIONS[status] ?? null;

export const getPayrollPeriodProgress = (status: string) =>
  Math.min((STATUS_INDEX[status] ?? 0) + 1, PERIOD_STEPS.length);

export const getPayrollPeriodJourney = (status: string) => {
  const currentIndex = STATUS_INDEX[status] ?? 0;

  return PERIOD_STEPS.map((step, index) => ({
    ...step,
    state:
      currentIndex >= PERIOD_STEPS.length
        ? 'complete'
        : index < currentIndex
          ? 'complete'
          : index === currentIndex
            ? 'current'
            : 'pending'
  })) as Array<JourneyStep & { state: PayrollJourneyStepState }>;
};

export const getPayrollRunStatusLabel = (status: string) =>
  RUN_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');

export const getPayrollRunNextAction = (status: string) => {
  if (status === 'draft') {
    return 'Approve payroll';
  }

  if (status === 'reviewed') {
    return 'Close payroll';
  }

  return null;
};
