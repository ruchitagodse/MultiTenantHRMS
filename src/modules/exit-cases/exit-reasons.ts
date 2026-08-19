export const exitReasonOptions = [
  { value: 'resignation', label: 'Resignation' },
  { value: 'termination', label: 'Termination' },
  { value: 'absconding', label: 'Absconding' }
] as const;

export type ExitReason = (typeof exitReasonOptions)[number]['value'];

const allowedReasons = new Set<ExitReason>(exitReasonOptions.map((option) => option.value));

/** Converts pre-existing case variants such as "Resignation" to their approved value. */
export const normalizeExitReason = (value: string): ExitReason | null => {
  const normalized = value.trim().toLowerCase();
  return allowedReasons.has(normalized as ExitReason) ? normalized as ExitReason : null;
};
