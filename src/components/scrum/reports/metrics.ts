// Canonical report metrics. Every report must derive predictability and proven
// velocity from these helpers so the same labelled number cannot disagree between
// the Executive, Velocity, Predictability, and Forecast views.

import type { VelocityReport } from '../workspace/scrum-workspace.types';

export type VelocityHistoryEntry = VelocityReport['velocity']['history'][number];

/** Mean of a numeric list, rounded to one decimal. Empty list -> 0. */
export const average = (values: number[]) =>
  values.length
    ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
    : 0;

/**
 * Completed sprints up to and including a sprint number. Predictability is only
 * meaningful for finished sprints, so in-flight sprints are excluded.
 */
export const completedThroughSprint = (
  history: VelocityHistoryEntry[],
  sprintNumber: number
) => history.filter((entry) => entry.completedAt && entry.sprintNumber <= sprintNumber);

/** Completed sprints strictly before a sprint number (the planning baseline). */
export const completedBeforeSprint = (
  history: VelocityHistoryEntry[],
  sprintNumber: number
) => history.filter((entry) => entry.completedAt && entry.sprintNumber < sprintNumber);

/**
 * Rolling predictability as a ratio of sums (total completed / total committed),
 * expressed as a whole percent. This is the single definition used everywhere.
 */
export const rollingPredictability = (entries: VelocityHistoryEntry[]) => {
  const committedTotal = entries.reduce((sum, entry) => sum + entry.committedPoints, 0);
  const completedTotal = entries.reduce((sum, entry) => sum + entry.completedPoints, 0);

  if (committedTotal <= 0) {
    return 0;
  }

  return Math.round((completedTotal / committedTotal) * 100);
};

/** Average completed points across the supplied (already scoped) sprint entries. */
export const provenVelocity = (entries: VelocityHistoryEntry[]) =>
  average(entries.map((entry) => entry.completedPoints));
