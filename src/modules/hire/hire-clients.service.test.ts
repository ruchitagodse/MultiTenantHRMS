import { describe, expect, it } from 'vitest';
import { hireClientsUtils } from '@/modules/hire';

describe('hireClientsUtils', () => {
  it('normalizes client codes and defaults status', () => {
    const payload = hireClientsUtils.clientInputSchema.parse({
      name: 'Acme Technologies',
      code: 'acme',
      gstin: ''
    });

    expect(payload.code).toBe('ACME');
    expect(payload.status).toBe('active');
    expect(payload.isInternalOrg).toBe(false);
  });

  it('parses billing config defaults and numeric values', () => {
    const payload = hireClientsUtils.billingConfigInputSchema.parse({
      defaultCommercialModel: 'contract_margin',
      defaultRateValue: '120000',
      overheadPercent: '8.5'
    });

    expect(payload.paymentTermsDays).toBe(30);
    expect(payload.replacementGuaranteeDays).toBe(90);
    expect(payload.defaultRateValue).toBe(120000);
    expect(payload.overheadPercent).toBe(8.5);
  });

  it('validates ordered round config entries', () => {
    const payload = hireClientsUtils.roundConfigInputSchema.parse({
      orderedRounds: [
        {
          roundTypeId: 'round_type_1',
          conductor: 'internal'
        },
        {
          roundTypeId: 'round_type_2',
          conductor: 'client',
          isCustom: true,
          customLabel: 'Client bar raiser'
        }
      ]
    });

    expect(payload.status).toBe('active');
    expect(payload.orderedRounds[0]).toMatchObject({
      roundTypeId: 'round_type_1',
      conductor: 'internal',
      isCustom: false
    });
  });
});
