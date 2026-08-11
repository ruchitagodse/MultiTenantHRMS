import { describe, expect, it } from 'vitest';
import { canCompleteExitCase, getExitCompletionBlockers } from '@/modules/exit-cases/exit-case-rules';

describe('exit case completion rules', () => {
  it('blocks completion until every SSOT obligation is ready', () => {
    expect(getExitCompletionBlockers({
      confirmedLastWorkingDay: null,
      clearanceComplete: false,
      settlementReady: false,
      documentsReady: false
    })).toEqual(['confirmed_last_working_day', 'clearance', 'settlement', 'documents']);
  });

  it('allows completion only when LWD, clearance, settlement, and documents are ready', () => {
    expect(canCompleteExitCase({
      confirmedLastWorkingDay: new Date('2026-08-05T00:00:00.000Z'),
      clearanceComplete: true,
      settlementReady: true,
      documentsReady: true
    })).toBe(true);
  });
});
