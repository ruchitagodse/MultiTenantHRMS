export const exitSettlementAdjustmentTypes = [
  'Notice recovery',
  'Asset recovery',
  'Termination adjustment',
  'Other approved adjustment',
] as const;

export type ExitSettlementAdjustmentType = (typeof exitSettlementAdjustmentTypes)[number];
