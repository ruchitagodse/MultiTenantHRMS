import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError } from '@/shared/errors';

const mocks = vi.hoisted(() => {
  const tx = {
    hireConversionEvent: {
      update: vi.fn(),
      create: vi.fn()
    },
    hireContractTerm: {
      updateMany: vi.fn(),
      create: vi.fn()
    },
    hireContract: {
      update: vi.fn()
    },
    hirePlacement: {
      update: vi.fn()
    },
    employee: {
      update: vi.fn()
    }
  };

  return {
    tx,
    prisma: {
      hireContract: {
        findFirst: vi.fn(),
        update: vi.fn()
      },
      hireConversionEvent: {
        findFirst: vi.fn(),
        update: vi.fn(),
        create: vi.fn()
      },
      hireActivityEvent: {
        findMany: vi.fn()
      },
      hireContractTerm: {
        updateMany: vi.fn(),
        create: vi.fn()
      },
      $transaction: vi.fn()
    },
    resolveHireCapabilities: vi.fn(),
    assertHireCapability: vi.fn(),
    ensureHireTenantScope: vi.fn(),
    raiseConversionFeeAndInvoice: vi.fn(),
    recordHireActivity: vi.fn(),
    writeHireAudit: vi.fn()
  };
});

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/hire/hire-authorization.service', () => ({
  resolveHireCapabilities: mocks.resolveHireCapabilities,
  assertHireCapability: mocks.assertHireCapability
}));

vi.mock('@/modules/hire/hire-foundation.service', () => ({
  ensureHireTenantScope: mocks.ensureHireTenantScope,
  recordHireActivity: mocks.recordHireActivity,
  writeHireAudit: mocks.writeHireAudit
}));

vi.mock('@/modules/hire/hire-finance.service', () => ({
  raiseConversionFeeAndInvoice: mocks.raiseConversionFeeAndInvoice
}));

const {
  assessHireConversionFee,
  extendHireContract,
  generateHireConversionLetter,
  holdHireContract,
  hireContractsUtils,
  initiateHireConversion,
  recordHireConversionTransition,
  resumeHireContract,
  terminateHireContract
} = await import('@/modules/hire/hire-contracts.service');

const tenantContext: TenantScopedSession = {
  scope: 'tenant',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'employee',
  userId: 'user_1',
  email: 'hr@example.com',
  displayName: 'HR Karuyaki',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: true
};

const buildContract = (overrides: Record<string, unknown> = {}) => ({
  id: 'contract_1',
  tenantId: 'tenant_1',
  status: 'active',
  conversionEligible: false,
  windowBasis: null,
  windowDays: null,
  feeBasis: null,
  feeValue: null,
  billingCycleDay: 10,
  lastWorkingDay: null,
  clientBillingRateMonthlyInr: '120000',
  candidateCostMonthlyInr: '90000',
  overheadPercent: '8',
  createdAt: new Date('2026-07-13T00:00:00.000Z'),
  updatedAt: new Date('2026-07-13T00:00:00.000Z'),
  employee: {
    id: 'employee_1',
    displayName: 'Rahul Mehta',
    email: 'rahul@example.com',
    employeeCode: 'EMP001'
  },
  client: {
    id: 'client_1',
    name: 'Flow Contract Margin Client',
    code: 'FLOW-CM'
  },
  currentTerm: {
    id: 'term_1',
    version: 1,
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    clientBillingRateMonthlyInr: '120000',
    candidateCostMonthlyInr: '90000',
    isCurrent: true
  },
  terms: [
    {
      id: 'term_1',
      version: 1,
      startDate: new Date('2026-07-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T00:00:00.000Z'),
      clientBillingRateMonthlyInr: '120000',
      candidateCostMonthlyInr: '90000',
      isCurrent: true
    }
  ],
  placement: {
    id: 'placement_1',
    status: 'active',
    placementType: 'contract_margin',
    payrollRelationship: 'agency_payroll_at_client',
    placementDate: new Date('2026-07-01T00:00:00.000Z'),
    replacementGuaranteeStartDate: null,
    replacementGuaranteeDays: null,
    offer: {
      id: 'offer_1',
      candidateAnnualCtcInr: '1080000',
      candidateCompMonthlyInr: '90000',
      clientBillingRateMonthlyInr: '120000',
      respondedAt: new Date('2026-06-28T00:00:00.000Z')
    },
    onboardingCase: {
      id: 'case_1',
      overallStatus: 'joined'
    },
    candidateRequisition: {
      id: 'candidate_req_1',
      candidate: {
        id: 'candidate_1',
        fullName: 'Rahul Mehta',
        email: 'rahul@example.com',
        phone: '9000000000'
      },
      requisition: {
        id: 'req_1',
        requisitionCode: 'REQ-001',
        positionTitle: 'Backend Developer Contractor',
        commercialModel: 'contract_margin',
        payrollRelationship: 'agency_payroll_at_client',
        client: {
          id: 'client_1',
          name: 'Flow Contract Margin Client',
          code: 'FLOW-CM'
        }
      }
    }
  },
  conversionEvents: [],
  ...overrides
});

describe('hireContractsUtils', () => {
  it('requires contracts only for contractor commercial models', () => {
    expect(hireContractsUtils.requiresContractForPlacementType('contract_margin')).toBe(true);
    expect(hireContractsUtils.requiresContractForPlacementType('contract_plus_conversion')).toBe(true);
    expect(hireContractsUtils.requiresContractForPlacementType('commission_placement')).toBe(false);
    expect(hireContractsUtils.requiresContractForPlacementType('management_fee')).toBe(false);
    expect(hireContractsUtils.requiresContractForPlacementType('none')).toBe(false);
  });

  it('computes fixed-day conversion window remaining', () => {
    const result = hireContractsUtils.computeConversionWindowRemaining(
      {
        id: 'contract_1',
        conversionEligible: true,
        windowBasis: 'fixed_days',
        windowDays: 90,
        currentTerm: {
          startDate: new Date('2026-07-01T00:00:00.000Z'),
          endDate: new Date('2026-12-31T00:00:00.000Z')
        }
      },
      new Date('2026-08-30T00:00:00.000Z')
    );

    expect(result.daysRemaining).toBe(30);
    expect(result.shouldAlertD30).toBe(true);
    expect(result.isExpired).toBe(false);
  });

  it('uses contract-term end date when window basis is contract term', () => {
    const result = hireContractsUtils.computeConversionWindowRemaining(
      {
        id: 'contract_1',
        conversionEligible: true,
        windowBasis: 'contract_term',
        windowDays: null,
        currentTerm: {
          startDate: new Date('2026-07-01T00:00:00.000Z'),
          endDate: new Date('2026-09-15T00:00:00.000Z')
        }
      },
      new Date('2026-09-20T00:00:00.000Z')
    );

    expect(result.daysRemaining).toBe(-5);
    expect(result.isExpired).toBe(true);
  });

  it('uses placement joining date when window basis is joining date', () => {
    const result = hireContractsUtils.computeConversionWindowRemaining(
      {
        id: 'contract_1',
        conversionEligible: true,
        windowBasis: 'joining_date',
        windowDays: 90,
        placement: {
          placementDate: new Date('2026-07-25T00:00:00.000Z')
        },
        currentTerm: {
          startDate: new Date('2026-07-25T00:00:00.000Z'),
          endDate: null
        }
      },
      new Date('2026-08-15T00:00:00.000Z')
    );

    expect(result.windowEndDate?.toISOString()).toBe('2026-10-23T00:00:00.000Z');
    expect(result.daysRemaining).toBe(69);
    expect(result.isExpired).toBe(false);
  });

  it('uses offer acceptance date when window basis is offer acceptance', () => {
    const result = hireContractsUtils.computeConversionWindowRemaining(
      {
        id: 'contract_1',
        conversionEligible: true,
        windowBasis: 'offer_acceptance',
        windowDays: 60,
        placement: {
          placementDate: new Date('2026-07-25T00:00:00.000Z'),
          offer: {
            respondedAt: new Date('2026-07-13T00:00:00.000Z')
          }
        },
        currentTerm: {
          startDate: new Date('2026-07-25T00:00:00.000Z'),
          endDate: null
        }
      },
      new Date('2026-08-15T00:00:00.000Z')
    );

    expect(result.windowEndDate?.toISOString()).toBe('2026-09-11T00:00:00.000Z');
    expect(result.daysRemaining).toBe(27);
    expect(result.isExpired).toBe(false);
  });
});

describe('hireContractsService actions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireContracts: true,
      roles: []
    });
    mocks.prisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.tx) => unknown) =>
      callback(mocks.tx)
    );
    mocks.prisma.hireActivityEvent.findMany.mockResolvedValue([]);
  });

  it('holds an active contract', async () => {
    mocks.prisma.hireContract.findFirst
      .mockResolvedValueOnce(buildContract())
      .mockResolvedValueOnce(buildContract({ status: 'on_hold' }));
    mocks.prisma.hireContract.update.mockResolvedValue({ id: 'contract_1', status: 'on_hold' });

    const result = await holdHireContract(
      'tenant_1',
      'contract_1',
      { reason: 'Client budget freeze' },
      tenantContext
    );

    expect(mocks.prisma.hireContract.update).toHaveBeenCalledWith({
      where: { id: 'contract_1' },
      data: { status: 'on_hold' }
    });
    expect(mocks.recordHireActivity).toHaveBeenCalled();
    expect(result.contract.status).toBe('on_hold');
  });

  it('extends a running contract by creating a new current term', async () => {
    mocks.prisma.hireContract.findFirst
      .mockResolvedValueOnce(buildContract())
      .mockResolvedValueOnce(
        buildContract({
          status: 'extended',
          currentTerm: {
            id: 'term_2',
            version: 2,
            startDate: new Date('2027-01-01T00:00:00.000Z'),
            endDate: new Date('2027-03-31T00:00:00.000Z'),
            clientBillingRateMonthlyInr: '130000',
            candidateCostMonthlyInr: '95000',
            isCurrent: true
          },
          terms: [
            {
              id: 'term_2',
              version: 2,
              startDate: new Date('2027-01-01T00:00:00.000Z'),
              endDate: new Date('2027-03-31T00:00:00.000Z'),
              clientBillingRateMonthlyInr: '130000',
              candidateCostMonthlyInr: '95000',
              isCurrent: true
            },
            {
              id: 'term_1',
              version: 1,
              startDate: new Date('2026-07-01T00:00:00.000Z'),
              endDate: new Date('2026-12-31T00:00:00.000Z'),
              clientBillingRateMonthlyInr: '120000',
              candidateCostMonthlyInr: '90000',
              isCurrent: false
            }
          ]
        })
      );
    mocks.tx.hireContractTerm.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.hireContractTerm.create.mockResolvedValue({ id: 'term_2' });
    mocks.tx.hireContract.update.mockResolvedValue({ id: 'contract_1', status: 'extended' });

    const result = await extendHireContract(
      'tenant_1',
      'contract_1',
      {
        startDate: '2027-01-01',
        endDate: '2027-03-31',
        clientBillingRateMonthlyInr: 130000,
        candidateCostMonthlyInr: 95000,
        remarks: 'Quarter extension'
      },
      tenantContext
    );

    expect(mocks.tx.hireContractTerm.create).toHaveBeenCalled();
    expect(mocks.tx.hireContract.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'extended'
        })
      })
    );
    expect(result.contract.currentTerm?.version).toBe(2);
  });

  it('resumes an on-hold contract', async () => {
    mocks.prisma.hireContract.findFirst
      .mockResolvedValueOnce(buildContract({ status: 'on_hold' }))
      .mockResolvedValueOnce(buildContract({ status: 'active' }));
    mocks.prisma.hireContract.update.mockResolvedValue({ id: 'contract_1', status: 'active' });

    const result = await resumeHireContract(
      'tenant_1',
      'contract_1',
      { reason: 'Client approved resume' },
      tenantContext
    );

    expect(mocks.prisma.hireContract.update).toHaveBeenCalledWith({
      where: { id: 'contract_1' },
      data: { status: 'active' }
    });
    expect(result.contract.status).toBe('active');
  });

  it('terminates the contract and offboards the placement', async () => {
    mocks.prisma.hireContract.findFirst
      .mockResolvedValueOnce(buildContract())
      .mockResolvedValueOnce(
        buildContract({
          status: 'terminated',
          lastWorkingDay: new Date('2026-11-30T00:00:00.000Z'),
          placement: {
            ...buildContract().placement,
            status: 'offboarded'
          }
        })
      );
    mocks.tx.hireContract.update.mockResolvedValue({ id: 'contract_1', status: 'terminated' });
    mocks.tx.hirePlacement.update.mockResolvedValue({ id: 'placement_1', status: 'offboarded' });

    const result = await terminateHireContract(
      'tenant_1',
      'contract_1',
      { terminationDate: '2026-11-30', remarks: 'Client project closed' },
      tenantContext
    );

    expect(mocks.tx.hirePlacement.update).toHaveBeenCalledWith({
      where: { id: 'placement_1' },
      data: { status: 'offboarded' }
    });
    expect(result.contract.status).toBe('terminated');
  });

  it('does not allow holding a terminated contract', async () => {
    mocks.prisma.hireContract.findFirst.mockResolvedValue(buildContract({ status: 'terminated' }));

    await expect(
      holdHireContract('tenant_1', 'contract_1', { reason: 'Pause' }, tenantContext)
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('initiates a conversion flow for an eligible contract', async () => {
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireContracts: true,
      roles: ['account_manager']
    });
    mocks.raiseConversionFeeAndInvoice.mockResolvedValue({
      feeEvent: { id: 'fee_event_1' },
      invoice: { id: 'invoice_1' }
    });
    mocks.prisma.hireContract.findFirst
      .mockResolvedValueOnce(
        buildContract({
          conversionEligible: true,
          windowBasis: 'fixed_days',
          windowDays: 90
        })
      )
      .mockResolvedValueOnce(
        buildContract({
          status: 'conversion_in_progress',
          conversionEligible: true,
          windowBasis: 'fixed_days',
          windowDays: 90,
          conversionEvents: [
            {
              id: 'conversion_1',
              notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
              windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
              withinWindow: true,
              feeEventId: null,
              feeBasis: null,
              feeValueComputedInr: null,
              transitionDate: null,
              newPayrollRelationship: 'client_payroll',
              conversionLetterRef: null,
              status: 'notified',
              createdAt: new Date('2026-08-01T00:00:00.000Z'),
              updatedAt: new Date('2026-08-01T00:00:00.000Z')
            }
          ]
        })
      );
    mocks.prisma.hireConversionEvent.findFirst.mockResolvedValue(null);
    mocks.tx.hireConversionEvent.create.mockResolvedValue({ id: 'conversion_1' });
    mocks.tx.hireContract.update.mockResolvedValue({
      id: 'contract_1',
      status: 'conversion_in_progress'
    });

    const result = await initiateHireConversion(
      'tenant_1',
      'contract_1',
      {
        notifiedDate: '2026-08-01',
        newPayrollRelationship: 'client_payroll',
        remarks: 'Client wants to absorb contractor'
      },
      tenantContext
    );

    expect(mocks.tx.hireConversionEvent.create).toHaveBeenCalled();
    expect(mocks.tx.hireContract.update).toHaveBeenCalledWith({
      where: { id: 'contract_1' },
      data: { status: 'conversion_in_progress' }
    });
    expect(result.contract.status).toBe('conversion_in_progress');
  });

  it('assesses conversion fee when the case is inside the window', async () => {
    const contract = buildContract({
      conversionEligible: true,
      feeBasis: 'percent_annual_ctc',
      feeValue: '8'
    });
    mocks.prisma.hireConversionEvent.findFirst
      .mockResolvedValueOnce({
        id: 'conversion_1',
        tenantId: 'tenant_1',
        contractId: 'contract_1',
        notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
        windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
        withinWindow: true,
        feeEventId: null,
        feeBasis: null,
        feeValueComputedInr: null,
        transitionDate: null,
        newPayrollRelationship: 'client_payroll',
        conversionLetterRef: null,
        status: 'notified',
        createdAt: new Date('2026-08-01T00:00:00.000Z'),
        updatedAt: new Date('2026-08-01T00:00:00.000Z'),
        contract
      });
    mocks.prisma.hireContract.findFirst.mockResolvedValueOnce(
      buildContract({
        status: 'conversion_in_progress',
        conversionEvents: [
          {
            id: 'conversion_1',
            notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
            windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
            withinWindow: true,
            feeEventId: 'conversion-fee:conversion_1',
            feeBasis: 'percent_annual_ctc',
            feeValueComputedInr: '86400',
            transitionDate: null,
            newPayrollRelationship: 'client_payroll',
            conversionLetterRef: null,
            status: 'fee_assessed_within_window',
            createdAt: new Date('2026-08-01T00:00:00.000Z'),
            updatedAt: new Date('2026-08-02T00:00:00.000Z')
          }
        ]
      })
    );
    mocks.prisma.hireConversionEvent.update.mockResolvedValue({ id: 'conversion_1' });

    const result = await assessHireConversionFee(
      'tenant_1',
      'conversion_1',
      { remarks: 'Within conversion clause' },
      tenantContext
    );

    expect(mocks.prisma.hireConversionEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'conversion_1' },
        data: expect.objectContaining({
          status: 'fee_assessed_within_window',
          feeBasis: 'percent_annual_ctc'
        })
      })
    );
    expect((result.contract as { conversionEvents?: Array<{ status: string }> }).conversionEvents?.[0]?.status).toBe(
      'fee_assessed_within_window'
    );
  });

  it('transitions a converted contract and updates employee employment type', async () => {
    const contract = buildContract({
      conversionEligible: true,
      status: 'conversion_in_progress'
    });
    mocks.prisma.hireConversionEvent.findFirst
      .mockResolvedValueOnce({
        id: 'conversion_1',
        tenantId: 'tenant_1',
        contractId: 'contract_1',
        notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
        windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
        withinWindow: true,
        feeEventId: 'conversion-fee:conversion_1',
        feeBasis: 'percent_annual_ctc',
        feeValueComputedInr: '86400',
        transitionDate: null,
        newPayrollRelationship: 'client_payroll',
        conversionLetterRef: null,
        status: 'fee_assessed_within_window',
        createdAt: new Date('2026-08-01T00:00:00.000Z'),
        updatedAt: new Date('2026-08-02T00:00:00.000Z'),
        contract
      });
    mocks.prisma.hireContract.findFirst.mockResolvedValueOnce(
      buildContract({
        status: 'completed',
        lastWorkingDay: new Date('2026-09-01T00:00:00.000Z'),
        placement: {
          ...buildContract().placement,
          status: 'converted',
          payrollRelationship: 'client_payroll'
        },
        conversionEvents: [
          {
            id: 'conversion_1',
            notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
            windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
            withinWindow: true,
            feeEventId: 'conversion-fee:conversion_1',
            feeBasis: 'percent_annual_ctc',
            feeValueComputedInr: '86400',
            transitionDate: new Date('2026-09-01T00:00:00.000Z'),
            newPayrollRelationship: 'client_payroll',
            conversionLetterRef: null,
            status: 'transitioned',
            createdAt: new Date('2026-08-01T00:00:00.000Z'),
            updatedAt: new Date('2026-09-01T00:00:00.000Z')
          }
        ]
      })
    );
    mocks.tx.hireConversionEvent.update.mockResolvedValue({ id: 'conversion_1' });
    mocks.tx.hireContract.update.mockResolvedValue({ id: 'contract_1', status: 'completed' });
    mocks.tx.hirePlacement.update.mockResolvedValue({ id: 'placement_1', status: 'converted' });
    mocks.tx.employee.update.mockResolvedValue({ id: 'employee_1', employmentType: 'full_time' });

    const result = await recordHireConversionTransition(
      'tenant_1',
      'conversion_1',
      { transitionDate: '2026-09-01', remarks: 'Moved to client payroll' },
      tenantContext
    );

    expect(mocks.tx.hirePlacement.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'converted',
          payrollRelationship: 'client_payroll'
        })
      })
    );
    expect(mocks.tx.employee.update).toHaveBeenCalled();
    expect(result.contract.status).toBe('completed');
  });

  it('generates a conversion letter reference after transition', async () => {
    const contract = buildContract({
      status: 'completed',
      conversionEvents: [
        {
          id: 'conversion_1',
          notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
          windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
          withinWindow: true,
          feeEventId: 'conversion-fee:conversion_1',
          feeBasis: 'percent_annual_ctc',
          feeValueComputedInr: '86400',
          transitionDate: new Date('2026-09-01T00:00:00.000Z'),
          newPayrollRelationship: 'client_payroll',
          conversionLetterRef:
            'tenants/tenant_1/hire/conversions/conversion_1/conversion-confirmation-letter.pdf',
          status: 'closed',
          createdAt: new Date('2026-08-01T00:00:00.000Z'),
          updatedAt: new Date('2026-09-01T00:00:00.000Z')
        }
      ]
    });
    mocks.prisma.hireConversionEvent.findFirst
      .mockResolvedValueOnce({
        id: 'conversion_1',
        tenantId: 'tenant_1',
        contractId: 'contract_1',
        notifiedDate: new Date('2026-08-01T00:00:00.000Z'),
        windowEndDate: new Date('2026-09-29T00:00:00.000Z'),
        withinWindow: true,
        feeEventId: 'conversion-fee:conversion_1',
        feeBasis: 'percent_annual_ctc',
        feeValueComputedInr: '86400',
        transitionDate: new Date('2026-09-01T00:00:00.000Z'),
        newPayrollRelationship: 'client_payroll',
        conversionLetterRef: null,
        status: 'transitioned',
        createdAt: new Date('2026-08-01T00:00:00.000Z'),
        updatedAt: new Date('2026-09-01T00:00:00.000Z'),
        contract
      });
    mocks.prisma.hireContract.findFirst.mockResolvedValueOnce(contract);
    mocks.prisma.hireConversionEvent.update.mockResolvedValue({ id: 'conversion_1' });

    const result = await generateHireConversionLetter('tenant_1', 'conversion_1', tenantContext);

    expect(mocks.prisma.hireConversionEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'conversion_1' },
        data: expect.objectContaining({
          status: 'closed'
        })
      })
    );
    expect(
      (result.contract as { conversionEvents?: Array<{ conversionLetterRef: string | null }> })
        .conversionEvents?.[0]?.conversionLetterRef
    ).toContain('conversion-confirmation-letter.pdf');
  });
});
