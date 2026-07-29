import { describe, expect, it } from 'vitest';
import { hireInterviewUtils } from '@/modules/hire/hire-interviews.service';

describe('hireInterviewUtils', () => {
  it('marks submitted to client only for client-conductor rounds', () => {
    expect(hireInterviewUtils.shouldMarkSubmittedToClient('client', 'in_interview')).toBe(true);
    expect(hireInterviewUtils.shouldMarkSubmittedToClient('internal', 'in_interview')).toBe(false);
    expect(hireInterviewUtils.shouldMarkSubmittedToClient('client', 'submitted_to_client')).toBe(false);
  });

  it('parses a scheduled internal interview round', () => {
    const payload = hireInterviewUtils.scheduleInterviewRoundSchema.parse({
      sequence: '1',
      roundTypeId: 'round_1',
      conductor: 'internal',
      scheduledAt: '2026-08-01T10:00:00.000Z',
      internalInterviewerMembershipIds: ['mem_1']
    });

    expect(payload.sequence).toBe(1);
    expect(payload.scheduledAt).toBeInstanceOf(Date);
    expect(payload.clientPanelContactIds).toEqual([]);
  });

  it('requires valid outcome status and rating range', () => {
    expect(() =>
      hireInterviewUtils.interviewOutcomeSchema.parse({
        status: 'cleared',
        rating: 6
      })
    ).toThrow();
  });

  it('parses a reschedule payload', () => {
    const payload = hireInterviewUtils.rescheduleInterviewRoundSchema.parse({
      scheduledAt: '2026-08-02T12:00:00.000Z',
      reason: 'Panel unavailable'
    });

    expect(payload.scheduledAt).toBeInstanceOf(Date);
    expect(payload.reason).toBe('Panel unavailable');
  });
});
