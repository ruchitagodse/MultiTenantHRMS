import { describe, expect, it } from 'vitest';
import { hireSelectionUtils } from '@/modules/hire/hire-selections.service';

describe('hireSelectionUtils', () => {
  it('allows selection only when the final configured round is cleared', () => {
    expect(
      hireSelectionUtils.isSelectionEligible({
        configuredRounds: [{ sequence: 1 }, { sequence: 2 }],
        interviewRounds: [
          { sequence: 1, status: 'cleared' },
          { sequence: 2, status: 'cleared' }
        ]
      })
    ).toBe(true);

    expect(
      hireSelectionUtils.isSelectionEligible({
        configuredRounds: [{ sequence: 1 }, { sequence: 2 }],
        interviewRounds: [{ sequence: 1, status: 'cleared' }]
      })
    ).toBe(false);

    expect(
      hireSelectionUtils.isSelectionEligible({
        configuredRounds: [{ sequence: 1 }, { sequence: 2 }],
        interviewRounds: [
          { sequence: 1, status: 'cleared' },
          { sequence: 2, status: 'hold' }
        ]
      })
    ).toBe(false);
  });

  it('parses a basic selection payload', () => {
    const payload = hireSelectionUtils.selectionInputSchema.parse({
      decision: 'recommended',
      recommendedCompMonthlyInr: '85000',
      clientConfirmationStatus: 'pending'
    });

    expect(payload.decision).toBe('recommended');
    expect(payload.recommendedCompMonthlyInr).toBe(85000);
    expect(payload.clientConfirmationStatus).toBe('pending');
  });
});
