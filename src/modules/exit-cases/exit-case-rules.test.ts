import { describe, expect, it } from 'vitest';
import { canCompleteExitCase, getExitCompletionBlockers, getExitDateOrderErrors, getExitRetentionCancellationBlockers } from '@/modules/exit-cases/exit-case-rules';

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

  it('blocks retention cancellation after final exit actions', () => {
    expect(getExitRetentionCancellationBlockers({
      clearanceComplete: true,
      settlementApprovedOrPaid: true,
      issuedDocumentCount: 2,
      hrmsAccessDisabled: true
    })).toEqual([
      'clearance_completed',
      'hrms_access_disabled',
      'settlement_approved_or_paid',
      'documents_issued'
    ]);
  });

  it('allows retention cancellation before final exit actions', () => {
    expect(getExitRetentionCancellationBlockers({
      clearanceComplete: false,
      settlementApprovedOrPaid: false,
      issuedDocumentCount: 0,
      hrmsAccessDisabled: false
    })).toEqual([]);
  });

  it('rejects impossible exit date sequences', () => {
    expect(getExitDateOrderErrors({
      resignationDate: new Date('2026-08-10T00:00:00.000Z'),
      proposedLastWorkingDay: new Date('2026-08-09T00:00:00.000Z'),
      confirmedLastWorkingDay: new Date('2026-08-08T00:00:00.000Z'),
      exitInterviewAt: new Date('2026-08-12T10:00:00.000Z'),
      exitInterviewCompletedAt: new Date('2026-08-12T09:00:00.000Z')
    })).toEqual(['proposed_lwd_before_resignation', 'confirmed_lwd_before_resignation', 'interview_completed_before_appointment']);
  });
});
