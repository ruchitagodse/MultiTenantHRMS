import { describe, expect, it } from 'vitest';
import { hireScreeningUtils } from '@/modules/hire/hire-screenings.service';

describe('hireScreeningUtils', () => {
  it('maps screening outcomes to candidate-requisition statuses', () => {
    expect(hireScreeningUtils.resolveScreeningLinkStatus('shortlisted')).toBe('in_interview');
    expect(hireScreeningUtils.resolveScreeningLinkStatus('rejected')).toBe('rejected');
    expect(hireScreeningUtils.resolveScreeningLinkStatus('not_interested')).toBe('withdrawn');
    expect(hireScreeningUtils.resolveScreeningLinkStatus('not_reachable')).toBe('screening');
    expect(hireScreeningUtils.resolveScreeningLinkStatus('on_hold_requirement')).toBe('on_hold');
  });

  it('validates score and parses optional confirmed fields', () => {
    const payload = hireScreeningUtils.screeningInputSchema.parse({
      score: '4',
      outcome: 'shortlisted',
      confirmedCtcMonthlyInr: '85000',
      confirmedAvailabilityDate: '2026-08-01',
      confirmedAvailabilityEndDate: '2026-08-05'
    });

    expect(payload.score).toBe(4);
    expect(payload.confirmedCtcMonthlyInr).toBe(85000);
    expect(payload.confirmedAvailabilityDate).toBeInstanceOf(Date);
    expect(payload.confirmedAvailabilityEndDate).toBeInstanceOf(Date);
    expect(payload.reasonId).toBeNull();
  });

  it('rejects an availability range ending before it starts', () => {
    expect(() =>
      hireScreeningUtils.screeningInputSchema.parse({
        score: 4,
        outcome: 'shortlisted',
        confirmedAvailabilityDate: '2026-08-05',
        confirmedAvailabilityEndDate: '2026-08-01'
      })
    ).toThrow('Available to date cannot be earlier than available from date');
  });

  it('rejects out-of-range screening score', () => {
    expect(() =>
      hireScreeningUtils.screeningInputSchema.parse({
        score: 6,
        outcome: 'shortlisted'
      })
    ).toThrow();
  });
});
