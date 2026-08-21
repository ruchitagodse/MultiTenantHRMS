export type ExitCompletionInput = {
  confirmedLastWorkingDay: Date | null;
  clearanceComplete: boolean;
  settlementReady: boolean;
  documentsReady: boolean;
};

export const getExitCompletionBlockers = (input: ExitCompletionInput) => {
  const blockers: string[] = [];
  if (!input.confirmedLastWorkingDay) blockers.push('confirmed_last_working_day');
  if (!input.clearanceComplete) blockers.push('clearance');
  if (!input.settlementReady) blockers.push('settlement');
  if (!input.documentsReady) blockers.push('documents');
  return blockers;
};

export const canCompleteExitCase = (input: ExitCompletionInput) =>
  getExitCompletionBlockers(input).length === 0;

export type ExitRetentionCancellationInput = {
  clearanceComplete: boolean;
  settlementApprovedOrPaid: boolean;
  issuedDocumentCount: number;
  hrmsAccessDisabled: boolean;
};

/**
 * Retaining an employee is safe only before exit actions that require a
 * controlled reversal. The caller must present an approved reversal process
 * once any of these actions has happened.
 */
export const getExitRetentionCancellationBlockers = (
  input: ExitRetentionCancellationInput,
) => {
  const blockers: string[] = [];
  if (input.clearanceComplete) blockers.push('clearance_completed');
  if (input.hrmsAccessDisabled) blockers.push('hrms_access_disabled');
  if (input.settlementApprovedOrPaid) blockers.push('settlement_approved_or_paid');
  if (input.issuedDocumentCount > 0) blockers.push('documents_issued');
  return blockers;
};

export type ExitDateOrderInput = {
  resignationDate: Date | null;
  proposedLastWorkingDay: Date | null;
  confirmedLastWorkingDay: Date | null;
  exitInterviewAt: Date | null;
  exitInterviewCompletedAt: Date | null;
};

export const getExitDateOrderErrors = (input: ExitDateOrderInput) => {
  const errors: string[] = [];
  if (input.resignationDate && input.proposedLastWorkingDay && input.proposedLastWorkingDay < input.resignationDate) errors.push('proposed_lwd_before_resignation');
  if (input.resignationDate && input.confirmedLastWorkingDay && input.confirmedLastWorkingDay < input.resignationDate) errors.push('confirmed_lwd_before_resignation');
  if (input.exitInterviewAt && input.exitInterviewCompletedAt && input.exitInterviewCompletedAt < input.exitInterviewAt) errors.push('interview_completed_before_appointment');
  return errors;
};
