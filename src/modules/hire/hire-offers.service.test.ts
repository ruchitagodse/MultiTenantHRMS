import { describe, expect, it } from 'vitest';
import { hireOfferUtils } from '@/modules/hire/hire-offers.service';

describe('hireOfferUtils', () => {
  it('parses offer payload amounts and dates', () => {
    const payload = hireOfferUtils.offerInputSchema.parse({
      candidateCompMonthlyInr: '95000',
      candidateAnnualCtcInr: '1140000',
      clientBillingRateMonthlyInr: '125000',
      joiningDate: '2026-08-01',
      expiryAt: '2026-07-20'
    });

    expect(payload.candidateCompMonthlyInr).toBe(95000);
    expect(payload.candidateAnnualCtcInr).toBe(1140000);
    expect(payload.clientBillingRateMonthlyInr).toBe(125000);
    expect(payload.joiningDate).toBeInstanceOf(Date);
    expect(payload.expiryAt).toBeInstanceOf(Date);
  });

  it('derives annual CTC from monthly compensation when annual is omitted', () => {
    const payload = hireOfferUtils.offerInputSchema.parse({
      candidateCompMonthlyInr: '90000',
      clientBillingRateMonthlyInr: '125000'
    });

    expect(hireOfferUtils.resolveOfferAnnualCtc(payload)).toBe(1080000);
  });

  it('requires a valid accepted or declined response', () => {
    expect(hireOfferUtils.offerResponseSchema.parse({ response: 'accepted' }).response).toBe('accepted');
    expect(() => hireOfferUtils.offerResponseSchema.parse({ response: 'rejected' })).toThrow();
  });

  it('marks final offer states as terminal', () => {
    expect(hireOfferUtils.terminalOfferStatuses.has('accepted')).toBe(true);
    expect(hireOfferUtils.terminalOfferStatuses.has('declined')).toBe(true);
    expect(hireOfferUtils.terminalOfferStatuses.has('expired')).toBe(true);
    expect(hireOfferUtils.terminalOfferStatuses.has('superseded')).toBe(true);
  });
});
