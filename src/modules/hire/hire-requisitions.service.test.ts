import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hireRequisitionUtils } from '@/modules/hire';
import { ValidationError } from '@/shared/errors';

vi.mock('@/shared/db/prisma', () => ({
  prisma: {
    hireClientRoundConfig: {
      findMany: vi.fn()
    }
  }
}));

const { prisma } = await import('@/shared/db/prisma');

describe('hireRequisitionUtils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('derives employee category from payroll and commercial axes', () => {
    expect(hireRequisitionUtils.resolveEmployeeCategory('internal', 'none')).toBe(
      'internal_on_roll'
    );
    expect(
      hireRequisitionUtils.resolveEmployeeCategory('client_payroll', 'commission_placement')
    ).toBe('commission_placement');
    expect(
      hireRequisitionUtils.resolveEmployeeCategory(
        'agency_payroll_at_client',
        'contract_margin'
      )
    ).toBe('contractor');
    expect(
      hireRequisitionUtils.resolveEmployeeCategory(
        'agency_payroll_at_client',
        'contract_plus_conversion'
      )
    ).toBe('contractor');
  });

  it('rejects invalid payroll and commercial combinations', () => {
    expect(() =>
      hireRequisitionUtils.resolveEmployeeCategory('client_payroll', 'contract_margin')
    ).toThrow(ValidationError);
  });

  it('parses a first-slice external requisition payload', () => {
    const payload = hireRequisitionUtils.requisitionInputSchema.parse({
      hiringStream: 'external',
      clientId: 'client_1',
      positionTitle: 'React Developer',
      payrollRelationship: 'client_payroll',
      commercialModel: 'commission_placement'
    });

    expect(payload.numberOfPositions).toBe(1);
    expect(payload.skillIds).toEqual([]);
    expect(payload.roundPlan).toEqual([]);
    expect(payload.spocContactIds).toEqual([]);
  });

  it('prefers role-specific client round config over all-role defaults', async () => {
    vi.mocked(prisma.hireClientRoundConfig.findMany).mockResolvedValue([
      {
        id: 'specific',
        tenantId: 'tenant_1',
        clientId: 'client_1',
        roleFamilyId: 'role_1',
        orderedRounds: [
          {
            roundTypeId: 'round_specific',
            conductor: 'client',
            isCustom: false,
            customLabel: null
          }
        ],
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 'default',
        tenantId: 'tenant_1',
        clientId: 'client_1',
        roleFamilyId: null,
        orderedRounds: [
          {
            roundTypeId: 'round_default',
            conductor: 'internal',
            isCustom: false,
            customLabel: null
          }
        ],
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);

    await expect(
      hireRequisitionUtils.resolveClientDefaultRoundPlan('tenant_1', 'client_1', 'role_1')
    ).resolves.toEqual([
      {
        roundTypeId: 'round_specific',
        conductor: 'client',
        isCustom: false,
        customLabel: null
      }
    ]);
  });
});
