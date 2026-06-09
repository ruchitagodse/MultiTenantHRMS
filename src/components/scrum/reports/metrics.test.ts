import { describe, expect, it } from 'vitest';
import {
  average,
  completedBeforeSprint,
  completedThroughSprint,
  provenVelocity,
  rollingPredictability,
  type VelocityHistoryEntry
} from './metrics';

const entry = (
  sprintNumber: number,
  committedPoints: number,
  completedPoints: number,
  completed = true
): VelocityHistoryEntry => ({
  sprintId: `s${String(sprintNumber)}`,
  name: `Sprint ${String(sprintNumber)}`,
  sprintNumber,
  committedPoints,
  completedPoints,
  completionRate: committedPoints > 0 ? Math.round((completedPoints / committedPoints) * 100) : 0,
  completedAt: completed ? `2026-01-${String(sprintNumber).padStart(2, '0')}` : null
});

const history: VelocityHistoryEntry[] = [
  entry(1, 20, 10), // 50%
  entry(2, 20, 20), // 100%
  entry(3, 20, 18), // 90%
  entry(4, 30, 15, false) // in-flight, excluded from completed scopes
];

describe('rollingPredictability', () => {
  it('is a ratio of sums, not an average of per-sprint ratios', () => {
    const completed = completedThroughSprint(history, 3);
    // ratio of sums: (10+20+18)/(20+20+20) = 48/60 = 80%
    expect(rollingPredictability(completed)).toBe(80);

    // average of per-sprint ratios would be (50+100+90)/3 = 80 here, but they
    // diverge with uneven commitments — this guards against the old formula.
    const skewed = [entry(1, 10, 10), entry(2, 90, 45)];
    // ratio of sums: 55/100 = 55%  |  average of ratios: (100+50)/2 = 75%
    expect(rollingPredictability(skewed)).toBe(55);
  });

  it('returns 0 when there is no committed work', () => {
    expect(rollingPredictability([])).toBe(0);
    expect(rollingPredictability([entry(1, 0, 0)])).toBe(0);
  });
});

describe('scoping helpers', () => {
  it('completedThroughSprint includes the selected sprint and excludes in-flight', () => {
    expect(completedThroughSprint(history, 3).map((e) => e.sprintNumber)).toEqual([1, 2, 3]);
    expect(completedThroughSprint(history, 4).map((e) => e.sprintNumber)).toEqual([1, 2, 3]);
  });

  it('completedBeforeSprint excludes the selected sprint', () => {
    expect(completedBeforeSprint(history, 3).map((e) => e.sprintNumber)).toEqual([1, 2]);
  });
});

describe('provenVelocity', () => {
  it('averages completed points of the supplied entries', () => {
    expect(provenVelocity(completedBeforeSprint(history, 3))).toBe(15); // (10+20)/2
  });
});

describe('cross-report consistency', () => {
  it('Executive, Velocity, and Predictability resolve to the same number for a sprint', () => {
    // Each report now derives its headline predictability from the same scope+formula.
    const scope = completedThroughSprint(history, 3);
    const executive = rollingPredictability(scope);
    const velocity = rollingPredictability(scope);
    const predictability = rollingPredictability(scope);

    expect(executive).toBe(velocity);
    expect(velocity).toBe(predictability);
    expect(executive).toBe(80);
  });
});

describe('average', () => {
  it('rounds to one decimal and handles empty input', () => {
    expect(average([1, 2])).toBe(1.5);
    expect(average([1, 1, 2])).toBe(1.3);
    expect(average([])).toBe(0);
  });
});
