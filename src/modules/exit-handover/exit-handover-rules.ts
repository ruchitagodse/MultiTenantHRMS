export const unfinishedTaskStatuses = ['pending', 'in_progress', 'on_hold', 'awaiting_review'] as const;

export type HandoverItems = {
  projects: Array<{ id: string }>;
  reportees: Array<{ id: string }>;
  ownTasks: Array<{ id: string }>;
  reviews: Array<{ id: string }>;
};

export const getHandoverKeys = (items: HandoverItems) => [
  ...items.projects.map(({ id }) => `project:${id}`),
  ...items.reportees.map(({ id }) => `reportee:${id}`),
  ...items.ownTasks.map(({ id }) => `task:${id}`),
  ...items.reviews.map(({ id }) => `review:${id}`),
];

export const getHandoverBlockers = (keys: string[], exceptionKeys: string[] = []) => {
  const waived = new Set(exceptionKeys);
  return keys.filter((key) => !waived.has(key));
};

/** Validate the proposed final organisation chart, including bulk changes. */
export const hasReportingCycle = (employeeId: string, managers: Map<string, string | null>) => {
  const visited = new Set<string>([employeeId]);
  let current = managers.get(employeeId);
  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    current = managers.get(current);
  }
  return false;
};
