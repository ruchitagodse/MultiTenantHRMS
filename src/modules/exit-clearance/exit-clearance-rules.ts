export const hasIncompleteMandatoryClearanceItem = (
  items: Array<{ isMandatory: boolean; status: string }>,
) => items.some((item) => item.isMandatory && item.status !== 'completed');
