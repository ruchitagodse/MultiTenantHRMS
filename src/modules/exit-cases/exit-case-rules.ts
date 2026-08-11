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
